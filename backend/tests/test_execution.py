import pytest
from httpx import ASGITransport, AsyncClient

from app.main import create_app
from app.models.allocation import PlanRequest as AllocationPlanRequest
from app.models.allocation import SolveRequest as AllocationSolveRequest
from app.models.execution import StartRequest
from app.models.routing import PlanRequest as RoutingPlanRequest
from app.models.routing import SolveRequest as RoutingSolveRequest
from app.models.scenario import ScenarioConfig
from app.services.scenario import ScenarioError


def propose(app, *, victims=12, vehicles=5, beds=None):
    scenario = app.scenarios.generate(ScenarioConfig(seed=712, blocked_road_count=0, victim_count=victims,
                                                      vehicle_count=vehicles, hospital_capacity=beds or {}))
    return scenario


def accept_plan(app):
    snapshot = app.scenarios.read()
    incident = {"scenario_id": snapshot.scenario.id, "revision": snapshot.revision}
    proposal = app.allocation.current().plan
    if proposal is None:
        proposal = app.allocation.solve(AllocationSolveRequest(**incident)).plan
    app.allocation.accept(AllocationPlanRequest(**incident, plan_id=proposal.id))
    routing = dict(**incident, allocation_id=proposal.id)
    routes = app.routing.solve(RoutingSolveRequest(**routing)).plan
    app.routing.update(RoutingPlanRequest(**routing, plan_id=routes.id), accept=True)
    return StartRequest(**incident, route_plan_id=routes.id), routes


def until(app, condition):
    for _ in range(1300):
        frame = app.execution.current()
        if condition(frame):
            return frame
        app.execution.tick()
    pytest.fail(f"Wave did not reach expected state: {app.execution.current().status}")


@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.mark.anyio
async def test_execution_api_requires_a_current_accepted_route_and_allocation():
    server = create_app()
    app = server.state
    world = propose(app)
    async with AsyncClient(transport=ASGITransport(app=server), base_url="http://testserver") as client:
        spec = dict(scenario_id=world.scenario.id, revision=world.revision, route_plan_id="missing")
        assert (await client.post("/api/ai/execution/start", json=spec)).status_code == 409
        accepted, _ = accept_plan(app)
        assert (await client.post("/api/ai/execution/start", json=accepted.model_dump())).json()["status"] == "running"
        assert (await client.post("/api/ai/execution/start", json=accepted.model_dump())).status_code == 409
        assert (await client.post("/api/ai/execution/speed", json={"speed": 3})).status_code == 422
        assert (await client.post("/api/scenario/reset")).status_code == 409
        assert (await client.post("/api/scenario/generate", json={})).status_code == 409
        assert (await client.delete("/api/scenario/victims/" + world.scenario.victims[0].id)).status_code == 409
        assert (await client.get("/api/ai/execution")).json()["active"] == 5
        for phase in ("running", "paused"):
            if phase == "paused":
                assert (await client.post("/api/ai/execution/pause")).json()["status"] == phase
            for speed in (0.25, 0.5):
                response = await client.post("/api/ai/execution/speed", json={"speed": speed})
                assert response.status_code == 200
                assert (response.json()["status"], response.json()["speed"]) == (phase, speed)
            current = app.scenarios.read()
            planning = dict(scenario_id=current.scenario.id, revision=current.revision, allocation_id="consumed")
            for path in ("allocation/solve", "routing/solve"):
                rejected = await client.post(f"/api/ai/{path}", json=planning)
                assert rejected.status_code == 409 and "active rescue wave" in rejected.json()["detail"]
        assert any("handed off to the active rescue wave" in event.message for event in app.scenarios.read().events)


def test_pickups_and_admissions_are_unique_and_only_admission_consumes_beds():
    app = create_app().state
    original = propose(app, victims=2, vehicles=1)
    spec, routes = accept_plan(app)
    app.execution.start(spec)
    onboard = until(app, lambda state: state.onboard > 0)
    assert onboard.rescued == 0
    assert app.scenarios.read().hospitals == original.hospitals
    completed = until(app, lambda state: state.status == "completed")
    assert completed.rescued == 2 and completed.onboard == 0 and completed.completed == 1
    mission = routes.missions[0]
    assert completed.agents[0].admitted == mission.victim_ids
    world = app.scenarios.read()
    assert all(victim.status == "rescued" and victim.hospital_id == mission.hospital_id for victim in world.scenario.victims)
    assert sum(site.available_capacity for site in original.hospitals) - sum(site.available_capacity for site in world.hospitals) == 2
    events = [event.message for event in world.events if event.category == "Rescue Execution"]
    assert sum("picked up victim" in event for event in events) == sum("admitted at" in event for event in events) == 2
    for _ in range(10):
        app.execution.tick()
    assert app.scenarios.read() == world
    with pytest.raises(ScenarioError, match="No waiting victims"):
        app.execution.start(spec)


def test_admissions_respect_actual_capacity_and_preserve_onboard_victims_if_hospital_closes():
    app = create_app().state
    propose(app, victims=2, vehicles=1, beds={"H01": 0, "H02": 1, "H03": 0})
    spec, routes = accept_plan(app)
    assert len(routes.missions[0].victim_ids) == 1
    app.execution.start(spec)
    until(app, lambda state: state.onboard == 1)
    with app.scenarios.lock:
        world = app.scenarios.snapshot.scenario
        hospitals = tuple(site.model_copy(update={"status": "closed", "available_capacity": 0, "accepts_rescues": False})
                          if site.hospital_id == "H02" else site for site in world.hospitals)
        app.scenarios.publish(world.model_copy(update={"hospitals": hospitals}))
    blocked = until(app, lambda state: state.status == "blocked")
    assert blocked.onboard == 1 and blocked.rescued == 0 and blocked.blocked == 1 and blocked.waiting == 1
    assert "cannot accept" in blocked.agents[0].transitions[-1].reason
    assert next(site.available_capacity for site in app.scenarios.read().hospitals if site.hospital_id == "H02") == 0


def test_pause_step_resume_and_speed_change_control_authoritative_positions():
    app = create_app().state
    propose(app, victims=2, vehicles=1)
    spec, _ = accept_plan(app)
    app.execution.start(spec)
    paused = app.execution.pause()
    for _ in range(8):
        app.execution.tick()
    assert app.execution.current() == paused
    assert app.execution.step().status == "paused"
    stepped = app.execution.step()
    assert stepped.agents[0].position != paused.agents[0].position
    assert app.execution.set_speed(4).speed == 4
    assert app.execution.resume().status == "running"
    app.execution.tick()
    assert app.execution.current().agents[0].position != stepped.agents[0].position


def test_fractional_playback_carries_time_across_speed_changes_and_steps_once_while_paused():
    app = create_app().state
    propose(app, victims=2, vehicles=1)
    spec, _ = accept_plan(app)
    assert app.execution.start(spec).speed == 1

    app.execution.set_speed(0.25)
    app.execution.tick()
    app.execution.set_speed(0.5)
    app.execution.tick()
    assert app.execution.elapsed_ticks == 0

    app.execution.pause()
    app.execution.tick()
    assert app.execution.elapsed_ticks == 0
    assert app.execution.step().status == "paused"
    assert app.execution.elapsed_ticks == 5
    app.execution.set_speed(0.25)
    app.execution.resume()
    app.execution.tick()
    assert app.execution.elapsed_ticks == 6
    app.execution.set_speed(4)
    app.execution.tick()
    assert app.execution.elapsed_ticks == 10

    assert app.execution.reset(confirmed=True).status == "idle"
    assert app.execution.elapsed_ticks == app.execution.pending_quarters == 0


def test_rescue_outcomes_and_replanning_match_at_every_playback_speed():
    def run(speed):
        app = create_app().state
        propose(app, victims=2, vehicles=1)
        spec, _ = accept_plan(app)
        app.execution.set_speed(speed)
        app.execution.start(spec)
        moving = until(app, lambda _: app.execution.elapsed_ticks >= 4).agents[0]
        assert app.execution.elapsed_ticks == 4 and moving.road_id and moving.remaining_ms > 0
        app.scenarios.change_road(moving.road_id, True)
        finished = until(app, lambda frame: frame.status == "completed")
        assert finished.rescued == 2 and finished.agents[0].completed_road_ids.count(moving.road_id) == 1
        assert any("replanning succeeded" in event.message for event in app.scenarios.read().events)
        scenario = app.scenarios.read().scenario
        victims = tuple(victim.model_dump(exclude={"created_at"}) for victim in scenario.victims)
        return (victims, scenario.hospitals, finished.agents,
                app.execution.admission_timeline, app.execution.wave_history)

    baseline = run(1)
    for speed in (0.25, 0.5, 2, 4):
        assert run(speed) == baseline


def test_road_closure_mid_segment_clears_one_edge_then_replans():
    app = create_app().state
    propose(app, victims=2, vehicles=1)
    spec, _ = accept_plan(app)
    app.execution.start(spec)
    moving = until(app, lambda frame: frame.agents[0].remaining_ms > 0)
    entered = moving.agents[0].road_id
    endpoint = moving.agents[0].destination
    app.scenarios.change_road(entered, True)
    cleared = until(app, lambda frame: entered in frame.agents[0].completed_road_ids)
    assert cleared.agents[0].position == endpoint
    finished = until(app, lambda frame: frame.status == "completed")
    assert finished.rescued == 2 and finished.agents[0].completed_road_ids.count(entered) == 1
    assert any("replanning succeeded" in event.message for event in app.scenarios.read().events)


def test_isolated_agent_waits_then_recovers_when_road_reopens():
    app = create_app().state
    propose(app, victims=2, vehicles=1)
    spec, routes = accept_plan(app)
    mission = routes.missions[0]
    app.execution.start(spec)
    origin = mission.stops[0].node_id
    roads = [road.id for road in app.scenarios.roads.values() if origin in (road.source, road.destination)]
    for road in roads:
        app.scenarios.change_road(road, True)
    blocked = until(app, lambda frame: frame.status == "blocked")
    assert blocked.agents[0].node_id == origin and not blocked.agents[0].completed_road_ids
    assert "Replanning failed" in blocked.agents[0].transitions[-1].reason
    app.scenarios.change_road(mission.road_ids[0], False)
    assert until(app, lambda frame: frame.status == "completed").rescued == 2


def test_next_wave_uses_waiting_victims_remaining_beds_and_actual_ambulance_locations():
    app = create_app().state
    original = propose(app)
    spec, _ = accept_plan(app)
    app.execution.start(spec)
    first = until(app, lambda frame: frame.status == "completed")
    assert first.rescued == 10 and first.waiting == 2
    assert app.execution.next_wave().status == "next_wave"
    proposal = app.allocation.current().plan
    scenario = app.scenarios.read().scenario
    assert proposal.assigned_count == 2
    waiting = {item.id for item in scenario.victims if item.status == "waiting"}
    assert {assignment.victim_id for assignment in proposal.assignments} == waiting
    for assignment in proposal.assignments:
        assert assignment.ambulance_node == scenario.vehicle_road_nodes[assignment.ambulance_id]
    for hospital in proposal.hospitals:
        assert hospital.available_capacity == next(site.available_capacity for site in scenario.hospitals
                                                   if site.hospital_id == hospital.id)
    spec, _ = accept_plan(app)
    app.execution.start(spec)
    done = until(app, lambda frame: frame.status == "completed")
    assert (done.wave, done.rescued, done.waiting) == (2, 12, 0)
    assert done.completed == 1 and done.cumulative_completed == first.completed + done.completed == 6
    assert sum(site.available_capacity for site in original.hospitals) - sum(
        site.available_capacity for site in app.scenarios.read().hospitals) == 12


def test_confirmed_execution_reset_restores_the_pre_execution_scenario_and_retains_history():
    app = create_app().state
    original = propose(app, victims=2, vehicles=1)
    spec, _ = accept_plan(app)
    app.execution.start(spec)
    until(app, lambda frame: frame.onboard == 1)
    with pytest.raises(ScenarioError, match="Confirm"):
        app.execution.reset(confirmed=False)
    assert app.execution.reset(confirmed=True).status == "idle"
    restored = app.scenarios.read()
    assert restored.scenario == original.scenario and restored.hospitals == original.hospitals
    assert restored.revision > original.revision
    assert any("picked up" in event.message for event in restored.events)
    assert app.allocation.current().status == app.routing.current().status == "invalidated"
