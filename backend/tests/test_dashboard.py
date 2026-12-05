import pytest
from httpx import ASGITransport, AsyncClient

from app.main import create_app
from app.models.allocation import SolveRequest
from app.models.routing import RoutingRequest
from test_execution import accept_plan, propose, until


@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.mark.anyio
async def test_dashboard_snapshot_is_read_only_and_exposes_base_resources(monkeypatch):
    app = create_app()
    before = app.state.scenarios.read()
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://testserver") as client:
        response = await client.get("/api/dashboard")
    assert response.status_code == 200
    data = response.json()
    assert data["scenario_id"] is None and data["incident"] is None
    assert data["rescue"]["total"] == data["rescue"]["success_percent"] == 0
    assert data["fleet"]["total"] == data["fleet"]["available"] == 5
    assert data["beds_remaining"] == 116 and data["rules"] == 20
    assert data["priority_status"] == "no_scenario"
    assert data["timeline"] == data["waves"] == []
    assert all(data[key] is None for key in ("inference", "allocation", "routing", "comparison"))
    assert app.state.scenarios.read() == before

    services = app.state
    propose(services, victims=2, vehicles=1)
    spec, _ = accept_plan(services)
    services.execution.start(spec)
    before = services.scenarios.read()
    active = services.execution.current()

    def unexpected(*args, **kwargs):
        pytest.fail("A dashboard read attempted to run an AI or execution operation")

    for service, name in ((services.reasoning, "run"), (services.allocation, "solve"), (services.routing, "solve"),
                          (services.routing, "compare"), (services.execution, "advance")):
        monkeypatch.setattr(service, name, unexpected)
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://testserver") as client:
        current = (await client.get("/api/dashboard")).json()
    assert current["rescue"]["status"] == "running" and current["priority_status"] == "outdated"
    assert current["priority_counts"] is None
    assert services.scenarios.read() == before and services.execution.current() == active


def test_actual_victim_counts_percentage_and_admission_timeline_exclude_pause():
    app = create_app().state
    propose(app, victims=3, vehicles=1)
    spec, _ = accept_plan(app)
    planned = app.dashboard.current()
    assert (planned.rescue.total, planned.rescue.waiting, planned.rescue.onboard, planned.rescue.rescued) == (3, 3, 0, 0)
    assert planned.priority_counts and sum(planned.priority_counts.values()) == 3
    app.execution.start(spec)
    until(app, lambda state: state.onboard > 0)
    app.execution.pause()
    ticks = app.execution.elapsed_ticks
    paused = app.dashboard.current()
    for _ in range(12):
        app.execution.tick()
    assert app.dashboard.current() == paused and app.execution.elapsed_ticks == ticks
    assert paused.rescue.rescued == paused.rescue.success_percent == 0
    assert paused.rescue.waiting + paused.rescue.onboard == 3
    app.execution.step()
    assert app.execution.elapsed_ticks == ticks + 5
    app.execution.resume()
    until(app, lambda state: state.status == "completed")
    completed = app.dashboard.current()
    assert completed.rescue.success_percent == 66.7
    assert [(point.simulation_seconds, point.admitted) for point in completed.timeline] == [
        (0.0, 0), (completed.waves[0].duration_seconds, 2),
    ]


def test_effective_hospital_capacity_distinguishes_damage_from_admissions():
    app = create_app().state
    propose(app, victims=2, vehicles=1)
    before = app.dashboard.current()
    spec, routes = accept_plan(app)
    site_id = routes.missions[0].hospital_id
    site_before = next(site for site in before.hospitals if site.id == site_id)
    assert site_before.unavailable == site_before.configured - site_before.effective > 0
    assert site_before.remaining == site_before.effective and site_before.admitted == 0
    app.execution.start(spec)
    until(app, lambda state: state.status == "completed")
    after = app.dashboard.current()
    site = next(site for site in after.hospitals if site.id == site_id)
    assert (site.effective, site.unavailable, site.admitted) == (site_before.effective, site_before.unavailable, 2)
    assert site.remaining == site_before.remaining - 2 and after.beds_remaining == before.beds_remaining - 2
    assert all(site.configured == site.unavailable + site.admitted + site.remaining for site in after.hospitals)


def test_fleet_metrics_track_onboard_seats_instead_of_planned_assignments():
    app = create_app().state
    propose(app, victims=2, vehicles=1)
    spec, _ = accept_plan(app)
    planned = app.dashboard.current()
    assert planned.allocation.assigned == 2 and planned.fleet.occupied == 0
    assert (planned.fleet.available, planned.fleet.active, planned.fleet.capacity) == (1, 0, 10)
    app.execution.start(spec)
    started = app.dashboard.current()
    assert (started.fleet.available, started.fleet.active, started.fleet.occupied) == (0, 1, 0)
    until(app, lambda state: state.onboard == 1)
    loaded = app.dashboard.current()
    assert loaded.fleet.occupied == sum(item.onboard for item in loaded.fleet.vehicles) == loaded.rescue.onboard == 1
    assert any(vehicle.onboard == 1 and vehicle.destination for vehicle in loaded.fleet.vehicles)


def test_completed_waves_remain_recorded_with_cumulative_mission_and_admission_counts():
    app = create_app().state
    propose(app)
    spec, _ = accept_plan(app)
    app.execution.start(spec)
    until(app, lambda state: state.status == "completed")
    first = app.dashboard.current()
    assert (first.rescue.completed_waves, first.rescue.cumulative_completed, first.rescue.rescued) == (1, 5, 10)
    app.execution.next_wave()
    spec, _ = accept_plan(app)
    assert app.dashboard.current().waves == first.waves
    app.execution.start(spec)
    until(app, lambda state: state.status == "completed")
    done = app.dashboard.current()
    assert (done.rescue.completed_waves, done.rescue.completed_this_wave, done.rescue.cumulative_completed) == (2, 1, 6)
    assert done.waves[0] == first.waves[0]
    assert [(wave.assigned, wave.admitted, wave.completed) for wave in done.waves] == [(10, 10, 5), (2, 2, 1)]
    assert all(wave.duration_seconds > 0 for wave in done.waves)
    assert done.timeline[-1].admitted == done.rescue.rescued == 12 and done.rescue.success_percent == 100


def test_dashboard_marks_stale_measurements_and_clears_history_on_reset_or_replacement():
    app = create_app().state
    original = propose(app)
    assert app.dashboard.current().priority_status == "required"
    spec, plan = accept_plan(app)
    compare = RoutingRequest(scenario_id=spec.scenario_id, revision=spec.revision, allocation_id=plan.allocation_id)
    comparison = app.routing.compare(compare)
    fresh = app.dashboard.current()
    assert (fresh.allocation.phase, fresh.routing.phase, fresh.comparison.freshness) == ("accepted", "accepted", "current")
    assert fresh.comparison.runs == comparison.runs
    app.scenarios.change_road("R001", True)
    assert app.reasoning.current().status == "required"
    stale = app.dashboard.current()
    assert (stale.priority_status, stale.priority_counts, stale.inference.freshness) == ("outdated", None, "historical")
    assert (stale.allocation.freshness, stale.routing.freshness, stale.comparison.freshness) == (
        "invalidated", "invalidated", "historical",
    )
    spec, _ = accept_plan(app)
    app.execution.start(spec)
    assert app.dashboard.current().routing.phase == "used"
    until(app, lambda state: state.status == "completed")
    app.execution.reset(confirmed=True)
    reset = app.dashboard.current()
    assert reset.scenario_id == original.scenario.id and reset.rescue.waiting == 12
    assert reset.timeline == reset.waves == () and reset.inference is reset.allocation is reset.routing is reset.comparison is None
    propose(app, victims=2, vehicles=1)
    spec, _ = accept_plan(app)
    app.execution.start(spec)
    until(app, lambda state: state.status == "completed")
    propose(app, victims=4)
    replacement = app.dashboard.current()
    assert replacement.rescue.waiting == 4 and replacement.rescue.wave == 0
    assert replacement.timeline == replacement.waves == ()
    unavailable = propose(app, beds={"H01": 0, "H02": 0, "H03": 0})
    app.allocation.solve(SolveRequest(scenario_id=unavailable.scenario.id, revision=unavailable.revision))
    no_assignments = app.dashboard.current()
    assert no_assignments.allocation.status == "no_assignable"
    assert no_assignments.allocation.assigned == no_assignments.beds_remaining == 0
