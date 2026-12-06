from concurrent.futures import ThreadPoolExecutor
from threading import Event

import pytest
from httpx import ASGITransport, AsyncClient

from app.main import create_app
from app.models.allocation import SearchRequest, SolveRequest
from app.models.scenario import ScenarioConfig
from app.services import allocation
from app.services.scenario import ScenarioError


@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.mark.anyio
@pytest.mark.parametrize("disaster,seed", [("earthquake", 712), ("flood", 654), ("fire", 981)])
async def test_allocation_at_max_load_preserves_the_authoritative_simulation(disaster, seed):
    async with AsyncClient(transport=ASGITransport(app=create_app()), base_url="http://testserver") as client:
        original = (await client.post("/api/scenario/generate", json={
            "disaster": disaster, "intensity": "high", "seed": seed, "victim_count": 30, "blocked_road_count": 20,
        })).json()
        spec = {"scenario_id": original["scenario"]["id"], "revision": original["revision"]}
        assert (await client.get("/api/ai/reasoning")).json()["status"] == "required"
        response = await client.post("/api/ai/allocation/solve", json={**spec, "mode": "mrv_degree"})
        assert response.status_code == 200, response.text
        state = response.json()
        plan = state["plan"]
        assert state["status"] == "proposed"
        assert plan["status"] == "optimal"
        assert plan["revision"] == plan["reasoning_revision"] == spec["revision"]
        assert plan["utilization"]["planned_seats"] == plan["utilization"]["planned_beds"] == len(plan["assignments"])
        assert len(plan["assignments"]) + len(plan["unassigned"]) == 30
        assert sum(plan["objective"]) == len(plan["assignments"])
        assert all(check["ok"] for check in plan["validation"])
        assert all(row["victim_node"] and row["ambulance_node"] and row["hospital_node"] for row in plan["assignments"])

        definitions = (await client.get("/api/ai/allocation/constraints")).json()
        assert [item["id"] for item in definitions] == [f"C{number:02d}" for number in range(1, 11)]
        trace = (await client.get("/api/ai/allocation/trace")).json()
        assert trace["plan_id"] == plan["id"] and trace["trace"] == plan["trace"]
        assert (await client.get("/api/ai/reasoning")).json()["status"] == "complete"
        accepted = (await client.post("/api/ai/allocation/accept", json={**spec, "plan_id": plan["id"]})).json()
        assert accepted["status"] == "accepted" and accepted["plan"]["accepted_at"]
        assert (await client.post("/api/ai/allocation/accept", json={**spec, "plan_id": plan["id"]})).json() == accepted
        snapshot = (await client.get("/api/scenario")).json()
        assert snapshot["scenario"] == original["scenario"]
        assert snapshot["hospitals"] == original["hospitals"]
        assert snapshot["revision"] == original["revision"]
        assert all(victim["status"] == "waiting" for victim in snapshot["scenario"]["victims"])
        assert sum(event["message"] == "Rescue plan accepted for future routing." for event in snapshot["events"]) == 1
        events = [item for item in snapshot["events"] if item["category"] == "CSP Allocation"]
        assert len(events) == 4

        comparison = (await client.post("/api/ai/allocation/compare", json=spec)).json()
        assert [row["mode"] for row in comparison["runs"]] == ["standard", "mrv", "mrv_degree"]
        assert all(row["status"] == "optimal" and row["objective"] == plan["objective"] for row in comparison["runs"])
        assert (await client.get("/api/ai/allocation")).json() == accepted
        assert (await client.get("/api/scenario")).json() == snapshot

        cancelled = await client.post("/api/ai/allocation/clear", json={**spec, "plan_id": plan["id"]})
        assert cancelled.json()["status"] == "required"
        assert (await client.get("/api/ai/allocation/trace")).status_code == 404


@pytest.mark.anyio
async def test_plan_invalidates_on_real_road_edit_and_reset_and_cannot_be_accepted():
    async with AsyncClient(transport=ASGITransport(app=create_app()), base_url="http://testserver") as client:
        assert (await client.get("/api/ai/allocation")).json()["status"] == "no_scenario"
        assert (await client.post("/api/ai/allocation/solve", json={"scenario_id": "missing", "revision": 0})).status_code == 409
        original = (await client.post("/api/scenario/generate", json={"seed": 12, "blocked_road_count": 0})).json()
        spec = {"scenario_id": original["scenario"]["id"], "revision": original["revision"]}
        assert (await client.post("/api/ai/allocation/solve", json={**spec, "mode": "unknown"})).status_code == 422
        first = (await client.post("/api/ai/allocation/solve", json={**spec, "node_limit": 1, "trace_limit": 1})).json()["plan"]
        assert first["status"] == "limit_reached" and first["trace_truncated"]
        assert (await client.patch("/api/scenario/roads/R001", json={"blocked": False})).json()["revision"] == spec["revision"]
        assert (await client.get("/api/ai/allocation")).json()["plan"]["id"] == first["id"]
        changed = (await client.patch("/api/scenario/roads/R001", json={"blocked": True})).json()
        assert changed["revision"] == original["revision"] + 1
        assert len([event for event in changed["events"] if event["message"].startswith("Rescue plan invalidated")]) == 1
        current = (await client.get("/api/ai/allocation")).json()
        assert current["status"] == "invalidated" and current["plan"] is None
        assert (await client.post("/api/ai/allocation/accept", json={**spec, "plan_id": first["id"]})).status_code == 409
        current_spec = {**spec, "revision": changed["revision"]}
        assert (await client.post("/api/ai/allocation/clear", json={**current_spec, "plan_id": first["id"]})).status_code == 409
        assert (await client.post("/api/ai/allocation/solve", json=current_spec)).json()["plan"]
        await client.post("/api/scenario/reset")
        assert (await client.get("/api/ai/allocation")).json()["status"] == "no_scenario"


def test_edit_during_search_discards_the_result_and_keeps_the_api_responsive(monkeypatch):
    state = create_app().state
    original = state.scenarios.generate(ScenarioConfig(seed=47, blocked_road_count=0))
    spec = SolveRequest(scenario_id=original.scenario.id, revision=original.revision)
    entered, resume = Event(), Event()
    search = allocation.solve

    def delayed(*args, **kwargs):
        entered.set()
        assert resume.wait(5)
        return search(*args, **kwargs)

    monkeypatch.setattr(allocation, "solve", delayed)
    with ThreadPoolExecutor() as executor:
        future = executor.submit(state.allocation.solve, spec)
        try:
            assert entered.wait(5)
            assert state.allocation.current().plan is None
            with pytest.raises(ScenarioError, match="already running"):
                state.allocation.compare(SearchRequest(scenario_id=spec.scenario_id, revision=spec.revision))
            state.scenarios.change_road("R001", True)
        finally:
            resume.set()
        with pytest.raises(ScenarioError, match="obsolete result was discarded"):
            future.result(5)
    assert state.allocation.current().plan is None
    assert not [event for event in state.scenarios.read().events if event.category == "CSP Allocation"]


def test_partial_reasoning_cannot_supply_an_allocation(monkeypatch):
    monkeypatch.setenv("RESCUEAI_REASONING_MAX_PASSES", "1")
    state = create_app().state
    scenario = state.scenarios.generate(ScenarioConfig(seed=7))
    with pytest.raises(ScenarioError, match="Complete reasoning"):
        state.allocation.solve(SolveRequest(scenario_id=scenario.scenario.id, revision=scenario.revision))
    assert state.allocation.current().plan is None


@pytest.mark.anyio
async def test_empty_allocation_cannot_be_accepted_or_routed():
    async with AsyncClient(transport=ASGITransport(app=create_app()), base_url="http://testserver") as client:
        snapshot = (await client.post("/api/scenario/generate", json={
            "seed": 981, "hospital_capacity": {"H01": 0, "H02": 0, "H03": 0},
        })).json()
        expected = {"scenario_id": snapshot["scenario"]["id"], "revision": snapshot["revision"]}
        proposal = (await client.post("/api/ai/allocation/solve", json=expected)).json()["plan"]
        assert proposal["status"] == "no_assignable"
        response = await client.post("/api/ai/allocation/accept", json={**expected, "plan_id": proposal["id"]})
        assert response.status_code == 409 and "No feasible assignments" in response.json()["detail"]
        assert (await client.get("/api/ai/allocation")).json()["status"] == "proposed"
        assert (await client.get("/api/ai/routing")).json()["status"] == "no_accepted_allocation"
