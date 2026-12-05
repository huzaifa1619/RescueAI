from concurrent.futures import ThreadPoolExecutor
from threading import Event

import pytest
from httpx import ASGITransport, AsyncClient

from app.algorithms.search.routing import SearchGraph, search
from app.main import create_app
from app.models.allocation import PlanRequest as AllocationPlanRequest
from app.models.allocation import SolveRequest as AllocationSolveRequest
from app.models.city import Intersection, Point, Road, RoadGraph
from app.models.routing import SolveRequest, Stop
from app.models.scenario import ScenarioConfig
from app.services import routing
from app.services.scenario import ScenarioError


def make_graph(points, edges, blocked=()):
    graph = RoadGraph(
        nodes=tuple(Intersection(id=key, location=Point(x=x, y=y), kind="junction", roads=())
                    for key, (x, y) in points.items()),
        roads=tuple(Road(id=source + target, source=source, destination=target, travel_cost=cost,
                         length=1, width=1, kind="main")
                    for source, target, cost in edges),
    )
    return SearchGraph(graph, {road.id for road in graph.roads} - set(blocked))


def origin(node="A"):
    return Stop(kind="origin", id="A01", node_id=node)


def pickup(victim_id, node):
    return Stop(kind="pickup", id=victim_id, node_id=node)


def hospital(node="D"):
    return Stop(kind="hospital", id="H01", node_id=node)


def weighted_graph(blocked=()):
    return make_graph(
        {"A": (0, 0), "B": (1, 0), "C": (2, 0), "D": (3, 0), "E": (1, 1)},
        (("A", "D", 12), ("A", "B", 2), ("B", "C", 2), ("C", "D", 2),
         ("A", "E", 1), ("E", "B", 0.5)),
        blocked,
    )


def test_bfs_minimizes_edges_and_reports_actual_weight():
    result = search(weighted_graph(), origin(), hospital(), "bfs")
    assert result.node_ids == ("A", "D")
    assert result.road_ids == ("AD",)
    assert result.cost == 12
    assert result.edge_count == 1
    assert result.expanded == ("A", "B", "D")
    assert result.duration_ms >= 0


def test_ucs_improves_a_previously_queued_cost_and_skips_the_stale_entry():
    result = search(weighted_graph(), origin(), hospital(), "ucs")
    assert result.node_ids == ("A", "E", "B", "C", "D")
    assert result.cost == 5.5
    assert result.expanded == result.node_ids


def test_astar_matches_ucs_and_records_actual_admissible_scores():
    graph = weighted_graph()
    result = search(graph, origin(), hospital(), "astar")
    assert result.cost == search(graph, origin(), hospital(), "ucs").cost
    assert result.steps[0].g == 0
    assert result.steps[0].h == pytest.approx(1.5)
    assert result.steps[-1].h == 0
    for step in result.steps:
        assert step.f == pytest.approx(step.g + step.h)
        for arc in graph.adjacency[step.node_id]:
            assert step.h <= arc.cost + graph.heuristic(arc.node_id, "D") + 1e-12
    free_edge = make_graph({"A": (0, 0), "D": (1, 0)}, (("A", "D", 0),))
    assert free_edge.heuristic("A", "D") == 0
    assert search(free_edge, origin(), hospital(), "astar").cost == search(free_edge, origin(), hospital(), "ucs").cost == 0


def test_algorithms_skip_closed_roads_and_report_unreachable_destinations():
    for algorithm in routing.ALGORITHMS:
        detour = search(weighted_graph(("AD",)), origin(), hospital(), algorithm)
        assert "AD" not in detour.road_ids and detour.node_ids[-1] == "D"
        unavailable = search(weighted_graph(("AD", "CD")), origin(), hospital(), algorithm)
        assert unavailable.cost is None and unavailable.road_ids == unavailable.node_ids == ()
        assert "D" not in unavailable.expanded
        same_node = search(weighted_graph(), origin(), hospital("A"), algorithm)
        assert same_node.node_ids == ("A",) and same_node.cost == 0 and same_node.edge_count == 0
    with pytest.raises(ValueError, match="invalid road-access node"):
        search(weighted_graph(), origin(), hospital("unknown"), "bfs")


def test_single_victim_mission_stores_complete_connected_legs():
    stops = (origin(), pickup("V01", "C"), hospital())
    mission, attempts = routing.plan_mission(weighted_graph(), stops, ("P1",), "ucs")
    assert attempts == (mission,)
    assert mission.stops == stops and mission.victim_ids == ("V01",)
    assert mission.node_ids == ("A", "E", "B", "C", "D")
    assert mission.road_ids == ("AE", "EB", "BC", "CD")
    assert [leg.goal.id for leg in mission.legs] == ["V01", "H01"]
    assert mission.cost == 5.5


def test_two_pickups_evaluate_both_orders_and_preserve_medical_priority():
    graph = make_graph({"A": (0, 0), "B": (2, 0), "C": (1, 0), "D": (3, 0)},
                       (("A", "C", 1), ("C", "B", 2), ("B", "D", 1)))
    stops = (origin(), pickup("V01", "B"), pickup("V02", "C"), hospital())
    same, attempts = routing.plan_mission(graph, stops, ("P2", "P2"), "astar")
    assert len(attempts) == 2
    assert same.victim_ids == ("V02", "V01") and same.cost == 4
    priority, _ = routing.plan_mission(graph, stops, ("P1", "P2"), "astar")
    assert priority.victim_ids == ("V01", "V02") and priority.cost == 8


@pytest.fixture
def anyio_backend():
    return "asyncio"


async def scenario_and_proposal(client):
    original = (await client.post("/api/scenario/generate", json={"seed": 712, "blocked_road_count": 0})).json()
    spec = {"scenario_id": original["scenario"]["id"], "revision": original["revision"]}
    proposal = (await client.post("/api/ai/allocation/solve", json=spec)).json()["plan"]
    return original, {**spec, "allocation_id": proposal["id"]}


async def accept_allocation(client, spec):
    return (await client.post("/api/ai/allocation/accept", json={**spec, "plan_id": spec["allocation_id"]})).json()


@pytest.mark.anyio
async def test_route_api_requires_a_current_accepted_allocation_and_valid_algorithm():
    async with AsyncClient(transport=ASGITransport(app=create_app()), base_url="http://testserver") as client:
        assert (await client.get("/api/ai/routing")).json()["status"] == "no_accepted_allocation"
        _, spec = await scenario_and_proposal(client)
        rejected = await client.post("/api/ai/routing/solve", json=spec)
        assert rejected.status_code == 409 and "Accept a current rescue allocation" in rejected.json()["detail"]
        assert (await accept_allocation(client, spec))["status"] == "accepted"
        assert (await client.get("/api/ai/routing")).json()["status"] == "ready"
        assert (await client.post("/api/ai/routing/solve", json={**spec, "algorithm": "dfs"})).status_code == 422
        assert (await client.post("/api/ai/routing/solve", json={**spec, "allocation_id": "stale"})).status_code == 409
        assert (await client.post("/api/ai/routing/accept", json={**spec, "plan_id": "missing"})).status_code == 409


@pytest.mark.anyio
async def test_route_comparison_and_acceptance_preserve_allocation_and_operational_state():
    async with AsyncClient(transport=ASGITransport(app=create_app()), base_url="http://testserver") as client:
        original, spec = await scenario_and_proposal(client)
        accepted = await accept_allocation(client, spec)
        response = await client.post("/api/ai/routing/solve", json=spec)
        assert response.status_code == 200, response.text
        generated = response.json()
        assert generated["status"] == "generated"
        plan = generated["plan"]
        city = (await client.get("/api/city")).json()
        roads = {road["id"]: road for road in city["graph"]["roads"]}
        for mission in plan["missions"]:
            assert mission["failure"] is None and mission["cost"] > 0
            assignments = [item for item in accepted["plan"]["assignments"] if item["ambulance_id"] == mission["ambulance_id"]]
            assert set(mission["victim_ids"]) == {item["victim_id"] for item in assignments}
            assert mission["hospital_id"] == assignments[0]["hospital_id"]
            assert mission["cost"] == pytest.approx(sum(roads[key]["travel_cost"] for key in mission["road_ids"]))
            for (source, target), key in zip(zip(mission["node_ids"], mission["node_ids"][1:]), mission["road_ids"], strict=True):
                assert {source, target} == {roads[key]["source"], roads[key]["destination"]}
        result = (await client.post("/api/ai/routing/compare", json=spec)).json()
        assert result["ordered_stops"] == [mission["stops"] for mission in plan["missions"]]
        bfs, ucs, astar = [run["metrics"] for run in result["runs"]]
        assert bfs["edge_count"] <= ucs["edge_count"]
        assert ucs["cost"] == pytest.approx(astar["cost"])
        assert (await client.get("/api/ai/routing")).json() == generated
        route = {**spec, "plan_id": plan["id"]}
        assert (await client.post("/api/ai/routing/accept", json=route)).json()["status"] == "accepted"
        assert (await client.get("/api/ai/allocation")).json() == accepted
        snapshot = (await client.get("/api/scenario")).json()
        for key in ("scenario", "hospitals", "revision"):
            assert snapshot[key] == original[key]
        assert {event["message"] for event in snapshot["events"] if event["category"] == "Route Optimization"} == {
            "Rescue route planning started.", f'Generated {len(plan["missions"])} rescue routes.',
            "Rescue routes accepted for future execution.",
        }
        assert (await client.post("/api/ai/routing/clear", json=route)).json()["status"] == "ready"


@pytest.mark.anyio
async def test_road_and_allocation_changes_invalidate_routes_and_reject_stale_accepts():
    async with AsyncClient(transport=ASGITransport(app=create_app()), base_url="http://testserver") as client:
        _, spec = await scenario_and_proposal(client)
        await accept_allocation(client, spec)
        solved = (await client.post("/api/ai/routing/solve", json=spec)).json()
        plan = solved["plan"]
        changed = (await client.patch("/api/scenario/roads/R001", json={"blocked": True})).json()
        assert any("routes invalidated by a scenario change" in item["message"] for item in changed["events"])
        assert (await client.get("/api/ai/routing")).json()["status"] == "invalidated"
        assert (await client.post("/api/ai/routing/accept", json={**spec, "plan_id": plan["id"]})).status_code == 409
        _, spec = await scenario_and_proposal(client)
        await accept_allocation(client, spec)
        solved = (await client.post("/api/ai/routing/solve", json=spec)).json()
        assert solved["status"] == "generated"
        await client.post("/api/ai/allocation/clear", json={**spec, "plan_id": spec["allocation_id"]})
        current = (await client.get("/api/ai/routing")).json()
        assert current["status"] == "invalidated" and current["plan"] is None
        snapshot = (await client.get("/api/scenario")).json()
        assert any("routes invalidated by a rescue allocation change" in item["message"] for item in snapshot["events"])


def test_road_change_during_search_discards_obsolete_result(monkeypatch):
    services = create_app().state
    snapshot = services.scenarios.generate(ScenarioConfig(seed=712, blocked_road_count=0))
    spec = {"scenario_id": snapshot.scenario.id, "revision": snapshot.revision}
    plan = services.allocation.solve(AllocationSolveRequest(**spec)).plan
    services.allocation.accept(AllocationPlanRequest(**spec, plan_id=plan.id))
    entered, resume = Event(), Event()
    search_mission = routing.plan_mission

    def delayed(*args):
        entered.set()
        assert resume.wait(5)
        return search_mission(*args)

    monkeypatch.setattr(routing, "plan_mission", delayed)
    with ThreadPoolExecutor() as executor:
        future = executor.submit(services.routing.solve, SolveRequest(**spec, allocation_id=plan.id))
        try:
            assert entered.wait(5)
            services.scenarios.change_road("R001", True)
        finally:
            resume.set()
        with pytest.raises(ScenarioError, match="changed while planning"):
            future.result(5)
    assert services.routing.current().plan is None
    assert not [event for event in services.scenarios.read().events if event.category == "Route Optimization"]
