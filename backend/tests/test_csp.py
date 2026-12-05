from itertools import product
from random import Random

import pytest

from app.ai.reasoning_service import ReasoningService
from app.algorithms.csp.rescue import Candidate, WaveCapacity, build_problem, solve, validate_solution
from app.algorithms.csp.solver import Variable, solve as backtrack
from app.models.city import Point
from app.models.reasoning import ReasonRequest
from app.models.scenario import ScenarioConfig, VictimPlacement
from app.services.scenario import ScenarioStore


def inferred(store):
    snapshot = store.read()
    result = ReasoningService(store).run(ReasonRequest(
        scenario_id=snapshot.scenario.id, revision=snapshot.revision,
    ))
    return snapshot.scenario, result


def test_backtracking_improves_a_feasible_incumbent_and_restores_state():
    first = Candidate("V1", "H1")
    improved = Candidate("V1", "H2")
    reserved = Candidate("V2", "H1")
    variables = (Variable("A", 0, (first, improved)), Variable("B", 0, (reserved,)))
    state = WaveCapacity({"V1": 1, "V2": 1}, {"H1": 1, "H2": 1})
    baseline = state.state()

    result = backtrack(variables, state, "standard", priority_count=1)
    assert result.assignments == {"A": improved, "B": reserved}
    assert result.objective == (2,) and not result.limited
    best = [event for event in result.trace if event["action"] == "best"]
    assert [event["objective"] for event in best] == [(1,), (2,)]
    assert best[0]["provisional"] == [{"victim_id": "A", "ambulance_id": "V1", "hospital_id": "H1"}]
    restored = next(event for event in result.trace if event["action"] == "backtrack")
    assert restored["provisional"] == []
    assert restored["remaining_ambulances"] == baseline["remaining_ambulances"]
    assert restored["remaining_hospitals"] == baseline["remaining_hospitals"]
    assert any(event["action"] == "backtrack" and best[0]["step"] < event["step"] < best[1]["step"]
               for event in result.trace)
    assert state.state() == baseline and state.destination == {}

    mrv = backtrack(variables, state, "mrv", priority_count=1)
    first_selection = next(event for event in mrv.trace if event["action"] == "select")
    assert first_selection["victim_id"] == "B"
    assert first_selection["domain_sizes"] == {"A": 2, "B": 1}
    assert mrv.objective == result.objective


def test_degree_breaks_an_mrv_tie_using_actual_shared_capacity():
    variables = (
        Variable("A", 0, (Candidate("V1", "H1"),)),
        Variable("B", 0, (Candidate("V2", "H2"),)),
        Variable("C", 0, (Candidate("V2", "H3"),)),
        Variable("D", 0, (Candidate("V2", "H4"),)),
    )
    state = WaveCapacity({"V1": 1, "V2": 2}, {f"H{i}": 1 for i in range(1, 5)})
    basic = backtrack(variables, state, "mrv", priority_count=1)
    enhanced = backtrack(variables, state, "mrv_degree", priority_count=1)
    assert next(event for event in basic.trace if event["action"] == "select")["victim_id"] == "A"
    selection = next(event for event in enhanced.trace if event["action"] == "select")
    assert selection["victim_id"] == "B"
    assert selection["degrees"] == {"A": 0, "B": 2, "C": 2, "D": 2}
    assert selection["domain_sizes"] == {"A": 1, "B": 1, "C": 1, "D": 1}
    assert basic.objective == enhanced.objective == (2,)


def test_medical_priority_wins_even_when_mrv_selects_a_lower_priority_victim_first():
    variables = (
        Variable("high", 0, (Candidate("V1", "H1"), Candidate("V2", "H1"))),
        Variable("low", 1, (Candidate("V1", "H1"),)),
    )
    result = backtrack(variables, WaveCapacity({"V1": 1, "V2": 1}, {"H1": 1}), "mrv", priority_count=2)
    first = next(event for event in result.trace if event["action"] == "select")
    assert first["victim_id"] == "low"
    assert [event["objective"] for event in result.trace if event["action"] == "best"] == [(0, 1), (1, 0)]
    assert result.objective == (1, 0) and tuple(result.assignments) == ("high",)


def test_global_capacity_and_shared_destination_checks_restore_incrementally():
    state = WaveCapacity({"V1": 2}, {"H1": 1, "H2": 4})
    first, second = Candidate("V1", "H1"), Candidate("V1", "H2")
    state.apply("A", first)
    assert {item.id for item in state.check("B", first) if not item.ok} == {"C05"}
    assert {item.id for item in state.check("B", second) if not item.ok} == {"C10"}
    state.undo("A", first)
    state.apply("A", second)
    state.apply("B", second)
    assert {item.id for item in state.check("C", second) if not item.ok} == {"C03"}
    state.undo("B", second)
    assert state.destination == {"V1": "H2"}
    state.undo("A", second)
    assert state.destination == {}
    assert state.state() == {"remaining_ambulances": {"V1": 2}, "remaining_hospitals": {"H1": 1, "H2": 4}}


def oracle(variables, seat_limits, bed_limits):
    """Enumerate assignments and check capacity without the search or its state adapter."""
    best = (0, 0, 0, 0)
    for values in product(*(variable.domain + (None,) for variable in variables)):
        picked = tuple((variable, value) for variable, value in zip(variables, values, strict=True) if value)
        if any(sum(value.ambulance_id == key for _, value in picked) > capacity or
               len({value.hospital_id for _, value in picked if value.ambulance_id == key}) > 1
               for key, capacity in seat_limits.items()):
            continue
        if any(sum(value.hospital_id == key for _, value in picked) > capacity
               for key, capacity in bed_limits.items()):
            continue
        best = max(best, tuple(sum(variable.priority == level for variable, _ in picked) for level in range(4)))
    return best


@pytest.mark.parametrize("seed", range(10))
def test_all_modes_agree_with_an_independent_exhaustive_oracle(seed):
    generator = Random(seed)
    seats = {"V1": generator.randrange(3), "V2": generator.randrange(3)}
    beds = {"H1": generator.randrange(3), "H2": generator.randrange(3)}
    pairs = tuple(Candidate(vehicle, site) for vehicle in seats for site in beds)
    variables = tuple(Variable(str(index), generator.randrange(4), tuple(
        pair for pair in pairs if generator.choice((True, False))
    )) for index in range(4))
    expected = oracle(variables, seats, beds)
    for mode in ("standard", "mrv", "mrv_degree"):
        result = backtrack(variables, WaveCapacity(seats, beds), mode)
        again = backtrack(variables, WaveCapacity(seats, beds), mode, trace_limit=0)
        assert not result.limited and result.objective == expected
        assert result.assignments == again.assignments
        assert result.trace and again.trace_truncated and not again.trace


def test_limit_returns_a_valid_partial_incumbent_and_trace_truncates_independently():
    variables = tuple(Variable(key, 0, (Candidate("V1", "H1"),)) for key in ("A", "B", "C"))
    state = WaveCapacity({"V1": 3}, {"H1": 3})
    limited = backtrack(variables, state, node_limit=2, trace_limit=3)
    assert limited.limited and limited.objective == (1, 0, 0, 0)
    assert limited.metrics["nodes_visited"] == 2
    assert limited.trace_truncated and len(limited.trace) == 3
    assert state.state() == {"remaining_ambulances": {"V1": 3}, "remaining_hospitals": {"H1": 3}}


def test_live_domain_filters_unavailable_ambulances_and_closed_or_empty_hospitals():
    store = ScenarioStore()
    store.generate(ScenarioConfig(disaster="fire", intensity="high", seed=981, victim_count=6,
                                  blocked_road_count=0, vehicle_count=2, hospital_capacity={"H01": 0}))
    scenario, reasoning = inferred(store)
    problem = build_problem(store.city, scenario, reasoning)
    assert len(problem.variables) == len(scenario.victims) == 6
    assert all(row["initial_size"] == 15 for row in problem.domains)
    closed = {site.hospital_id for site in scenario.hospitals if site.status == "closed"}
    assert closed
    for domain in problem.domains:
        assert domain["filtered_size"] + len(domain["rejected"]) == 15
        for candidate in domain["candidates"]:
            assert candidate["ambulance_id"] in scenario.available_vehicle_ids
            assert candidate["hospital_id"] not in closed | {"H01"}
        for pair in (entry for entry in domain["rejected"] if entry["hospital_id"] in closed):
            assert {"C04", "C05"} <= {failure["id"] for failure in pair["reasons"]}

    before = store.read()
    result = solve(problem, "mrv_degree")
    assert result["status"] == "optimal"
    assert len(result["assignments"]) == 4 and len(result["unassigned"]) == 2
    checks = validate_solution(problem, result["assignments"])
    assert [check["id"] for check in checks] == [f"C{index:02}" for index in range(1, 11)]
    assert all(check["ok"] for check in checks)
    assert store.read() == before

    damaged = [*result["assignments"], result["assignments"][0].copy()]
    assert {"C01", "C03"} <= {check["id"] for check in validate_solution(problem, damaged) if not check["ok"]}
    with pytest.raises(ValueError, match="current scenario"):
        build_problem(store.city, scenario, reasoning.model_copy(update={"scenario_id": "invalid"}))


def test_no_eligible_hospitals_produces_a_valid_empty_plan():
    store = ScenarioStore()
    store.generate(ScenarioConfig(seed=712, hospital_capacity={site.id: 0 for site in store.city.hospitals}))
    scenario, reasoning = inferred(store)
    problem = build_problem(store.city, scenario, reasoning)
    result = solve(problem, "mrv_degree")
    assert result["status"] == "no_assignable" and result["objective"] == (0, 0, 0, 0)
    assert not result["assignments"]
    assert all("No eligible hospital" in row["reason"] for row in result["unassigned"])
    assert all(check["ok"] for check in validate_solution(problem, []))


def test_zero_available_ambulances_produces_a_valid_empty_plan():
    store = ScenarioStore()
    store.generate(ScenarioConfig(seed=712))
    scenario, reasoning = inferred(store)
    scenario = scenario.model_copy(update={"available_vehicle_ids": ()})
    vehicles = tuple(item.model_copy(update={"available": False, "dispatch_eligible": False}) for item in reasoning.vehicles)
    reasoning = reasoning.model_copy(update={"vehicles": vehicles})
    problem = build_problem(store.city, scenario, reasoning)
    result = solve(problem, "standard")
    assert result["status"] == "no_assignable" and not result["assignments"]
    assert all(row["reason"] == "No available ambulance." for row in result["unassigned"])


def test_disconnected_region_can_use_its_own_resources_and_rejects_pairs_across_closures():
    store = ScenarioStore()
    store.generate(ScenarioConfig(disaster="earthquake", intensity="medium", seed=712,
                                  victim_count=1, blocked_road_count=0))
    corner = {node.id for node in store.city.graph.nodes if node.location.x <= 173 and node.location.y >= 217}
    for road in store.city.graph.roads:
        if (road.source in corner) != (road.destination in corner):
            store.change_road(road.id, True)
    store.add_victim(VictimPlacement(location=Point(x=37, y=255), severity="critical"))
    scenario, reasoning = inferred(store)
    victim = scenario.victims[-1]
    assert victim.road_node in corner
    assert any(warning.id == victim.id for warning in reasoning.warnings)
    problem = build_problem(store.city, scenario, reasoning)
    domain = next(row for row in problem.domains if row["victim_id"] == victim.id)
    assert {"ambulance_id": "V05", "hospital_id": "H03"} in domain["candidates"]
    assert any("C06" in {check["id"] for check in entry["reasons"]} for entry in domain["rejected"])
    assert any("C07" in {check["id"] for check in entry["reasons"]} for entry in domain["rejected"])
    result = solve(problem, "mrv_degree")
    selected = next(row for row in result["assignments"] if row["victim_id"] == victim.id)
    assert selected["hospital_id"] == "H03"
    assert all(check["ok"] for check in validate_solution(problem, result["assignments"]))


@pytest.mark.parametrize("disaster,seed,expected", [
    ("earthquake", 712, (8, 0, 0, 0)), ("flood", 654, (10, 0, 0, 0)), ("fire", 981, (8, 0, 0, 0)),
])
def test_maximum_scenarios_complete_with_the_same_objective_in_all_modes(disaster, seed, expected):
    store = ScenarioStore()
    store.generate(ScenarioConfig(disaster=disaster, intensity="high", seed=seed,
                                  victim_count=30, blocked_road_count=20))
    scenario, reasoning = inferred(store)
    problem = build_problem(store.city, scenario, reasoning)
    before = store.read()
    for mode in ("standard", "mrv", "mrv_degree"):
        result = solve(problem, mode, node_limit=3000, trace_limit=10)
        assert result["status"] == "optimal" and result["objective"] == expected
        assert len(result["assignments"]) + len(result["unassigned"]) == 30
        assert result["metrics"]["nodes_visited"] < 3000
        assert all(check["ok"] for check in validate_solution(problem, result["assignments"]))
    assert store.read() == before
