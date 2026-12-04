from concurrent.futures import ThreadPoolExecutor
from threading import Event

import pytest
from httpx import ASGITransport, AsyncClient

import app.ai.reasoning_service as reasoning_module
from app.ai.facts import Evidence, Fact, Rule, fact
from app.ai.inference_engine import forward_chain
from app.ai.knowledge_base import RULES
from app.ai.reasoning_service import ReasoningService
from app.ai.scenario_facts import observed_facts
from app.ai.working_memory import WorkingMemory
from app.main import create_app
from app.models.city import Point
from app.models.reasoning import ReasonRequest
from app.models.scenario import ScenarioConfig, VictimPlacement
from app.services.scenario import ScenarioError, ScenarioStore


def academic_rule(rule_id: str, antecedents: tuple[Fact, ...], conclusion: Fact) -> Rule:
    return Rule(id=rule_id, name=rule_id, category="Example", antecedents=antecedents,
                consequent=conclusion, explanation="A matching antecedent supports the conclusion.")


def expected(snapshot):
    return ReasonRequest(scenario_id=snapshot.scenario.id, revision=snapshot.revision)


def test_memory_deduplicates_and_matches_bound_and_repeated_variables():
    pair = fact("pair", "left", "right")
    memory = WorkingMemory([pair, pair])
    assert len(memory.observed) == 1
    assert not memory.observe(pair)
    echo = fact("pair", "right", "right")
    assert memory.observe(echo)
    assert list(memory.match(fact("pair", "?x", "?x"), {})) == [(echo, {"?x": "right"})]
    assert list(memory.match(fact("pair", "?x", "right"), {"?x": "left"})) == [(pair, {"?x": "left"})]
    assert not list(memory.match(fact("pair", "?x"), {}))


def test_three_pass_forward_chaining_join_cycle_and_provenance():
    base = [fact("parent", "a", "b"), fact("parent", "b", "c"), fact("trusted", "a")]
    rules = (
        academic_rule("R02", (fact("ancestor", "?x", "?y"), fact("parent", "?y", "?z")),
                      fact("ancestor", "?x", "?z")),
        academic_rule("R01", (fact("parent", "?x", "?y"),), fact("ancestor", "?x", "?y")),
        academic_rule("R03", (fact("ancestor", "?x", "c"), fact("trusted", "?x")), fact("candidate", "?x")),
        academic_rule("R04", (fact("candidate", "?x"),), fact("trusted", "?x")),
    )
    memory, reversed_memory = WorkingMemory(base), WorkingMemory(reversed(base))
    run = forward_chain(memory, rules)
    assert run == forward_chain(reversed_memory, tuple(reversed(rules)))
    assert run.fixed_point
    assert run.passes == 4  # Pass four records the cycle firing without adding a fact.
    assert len(run.trace) == len({(item.rule_id, item.supporting_facts) for item in run.trace})
    assert fact("candidate", "b") not in memory
    candidate = fact("candidate", "a")
    assert memory.inferred[candidate] == [
        Evidence(pass_number=3, rule_id="R03", supporting_facts=(fact("ancestor", "a", "c"), fact("trusted", "a")))
    ]
    assert memory.rules_supporting([candidate]) == ["R01", "R02", "R03"]
    assert fact("trusted", "a") in memory.observed and fact("trusted", "a") not in memory.inferred
    assert run.trace[-1].rule_id == "R04" and not run.trace[-1].is_new
    limited = WorkingMemory(base)
    assert not forward_chain(limited, rules, max_passes=1).fixed_point
    assert candidate not in limited


@pytest.mark.parametrize("severity,exposed,priority", [
    ("critical", True, "P1"), ("critical", False, "P1"),
    ("moderate", True, "P2"), ("moderate", False, "P3"),
    ("minor", True, "P2"), ("minor", False, "P4"),
])
def test_priority_uses_rules_and_keeps_medical_urgency_when_isolated(severity, exposed, priority):
    store = ScenarioStore()
    scenario = store.generate(ScenarioConfig(disaster="fire", seed=981, victim_count=1)).scenario
    victim = scenario.victims[0].model_copy(update={"severity": severity})
    scenario = scenario.model_copy(update={"victims": (victim,)})
    facts = [
        fact("severity", victim.id, severity), fact("status", victim.id, "waiting"),
        fact("located_at", victim.id, victim.road_node), fact("node_region", victim.road_node, "island"),
        fact("isolated_region", "island"),
    ]
    if exposed:
        facts.extend((fact("inside_zone", victim.id, "Z01"), fact("zone_type", "Z01", "fire")))
    memory = WorkingMemory(facts)
    assert forward_chain(memory, RULES).fixed_point
    [entry] = reasoning_module.prioritize(memory, scenario)
    assert entry.priority == priority and entry.environmental_danger == exposed
    assert entry.accessibility_warning and "R19" in entry.rule_ids
    if exposed and severity == "critical":
        assert "P2" in entry.explanation and {"R07", "R10"} <= set(entry.rule_ids)


@pytest.mark.parametrize("disaster,seed", [("earthquake", 712), ("flood", 654), ("fire", 981)])
def test_real_maximum_scenarios_keep_authoritative_facts_and_operational_constraints(disaster, seed):
    store = ScenarioStore()
    snapshot = store.generate(ScenarioConfig(disaster=disaster, intensity="high", seed=seed,
                                              victim_count=30, blocked_road_count=20, vehicle_count=2,
                                              hospital_capacity={"H01": 0}))
    service = ReasoningService(store)
    result = service.run(expected(snapshot))
    assert result.status == "complete" and result.passes >= 2 and result.duration_ms > 0
    assert len(result.victims) == 30
    assert len(result.network.edges) > len(snapshot.scenario.victims)
    assert len({(item.source, item.relation, item.target) for item in result.network.edges}) == len(result.network.edges)
    assert [entry.priority for entry in result.victims] == sorted(entry.priority for entry in result.victims)
    assert next(item for item in result.hospitals if item.id == "H01").eligibility == "ineligible"
    states = {item.hospital_id: item for item in snapshot.hospitals}
    for item in result.hospitals:
        site = states[item.id]
        assert item.available_capacity == site.available_capacity
        assert (item.eligibility == "ineligible") == (not site.accepts_rescues)
        if site.status == "closed":
            assert item.eligibility == "ineligible" and "R12" in item.rule_ids
        if site.status == "limited" and site.available_capacity:
            assert item.eligibility == "eligible_limited" and "R16" in item.rule_ids
    for entry in result.vehicles:
        assert entry.dispatch_eligible == (entry.id in snapshot.scenario.available_vehicle_ids)
        assert entry.rule_ids == (("R17",) if entry.dispatch_eligible else ("R18",))
    observed = set(result.observed)
    for entry in result.victims:
        has_geometric_evidence = any(item.arguments[0] == entry.id and (
            item.predicate == "on_flooded_road" if disaster == "flood" else item.predicate == "inside_zone"
        ) for item in observed)
        assert not entry.environmental_danger or has_geometric_evidence
    assert result.warnings
    assert {event.category for event in store.read().events} == {"AI Reasoning", "Environment"}
    assert service.run(expected(snapshot)) == result
    assert store.read().revision == snapshot.revision
    assert len([event for event in store.read().events if event.category == "AI Reasoning"]) == 3


def test_exposure_is_recomputed_from_geometry_and_not_incident_membership():
    store = ScenarioStore()
    scenario = store.generate(ScenarioConfig(disaster="fire", intensity="high", seed=981, victim_count=1)).scenario
    victim = scenario.victims[0].model_copy(update={"location": Point(x=0, y=0), "zone_id": scenario.zones[0].id})
    moved = scenario.model_copy(update={"victims": (victim,)})
    facts = observed_facts(store.city, moved)
    assert not any(item.predicate == "inside_zone" and item.arguments[0] == victim.id for item in facts)
    memory = WorkingMemory(facts)
    forward_chain(memory, RULES)
    assert fact("environmental_danger", victim.id) not in memory


def test_reduced_capacity_remains_eligible_and_a_zero_bed_override_excludes_it():
    store = ScenarioStore()
    service = ReasoningService(store)
    base = ScenarioConfig(disaster="earthquake", intensity="medium", seed=712)
    first = store.generate(base)
    limited = next(item for item in service.run(expected(first)).hospitals if item.id == "H01")
    assert (limited.eligibility, limited.available_capacity, limited.damage) == ("eligible_limited", 27, "low")
    assert "R16" in limited.rule_ids
    second = store.generate(base.model_copy(update={"hospital_capacity": {"H01": 0}}))
    excluded = next(item for item in service.run(expected(second)).hospitals if item.id == "H01")
    assert excluded.status == "limited" and excluded.eligibility == "ineligible"
    assert "R13" in excluded.rule_ids


def test_simultaneous_runs_reuse_one_result_and_one_set_of_events():
    store = ScenarioStore()
    snapshot = store.generate(ScenarioConfig(seed=17))
    service = ReasoningService(store)
    with ThreadPoolExecutor(max_workers=3) as executor:
        a, b, c = executor.map(service.run, [expected(snapshot)] * 3)
    assert a is b is c
    assert sum(event.category == "AI Reasoning" for event in store.read().events) == 3


def test_limit_state_keeps_evidence_but_withholds_final_queue():
    store = ScenarioStore()
    snapshot = store.generate(ScenarioConfig(seed=17))
    result = ReasoningService(store, max_passes=1).run(expected(snapshot))
    assert result.status == "limit_reached" and result.passes == 1
    assert result.trace and result.inferred and not result.victims and not result.hospitals
    assert "pass limit" in store.read().events[0].message


def test_pass_limit_can_be_configured_for_the_application(monkeypatch):
    monkeypatch.setenv("RESCUEAI_REASONING_MAX_PASSES", "1")
    application = create_app()
    snapshot = application.state.scenarios.generate(ScenarioConfig(seed=17))
    assert application.state.reasoning.run(expected(snapshot)).status == "limit_reached"


def test_result_is_rejected_if_scenario_mutates_during_execution(monkeypatch):
    store = ScenarioStore()
    snapshot = store.generate(ScenarioConfig(seed=712, blocked_road_count=0))
    service = ReasoningService(store)
    entered, resume = Event(), Event()
    engine = reasoning_module.forward_chain

    def delayed(*args):
        entered.set()
        assert resume.wait(5)
        return engine(*args)

    monkeypatch.setattr(reasoning_module, "forward_chain", delayed)
    with ThreadPoolExecutor() as executor:
        task = executor.submit(service.run, expected(snapshot))
        try:
            assert entered.wait(5)
            store.change_road("R001", True)
        finally:
            resume.set()
        with pytest.raises(ScenarioError, match="changed during inference"):
            task.result(5)

    assert service.current().status == "required"
    assert all(event.category != "AI Reasoning" for event in store.read().events)


@pytest.mark.anyio
async def test_reasoning_api_revision_reset_and_permanent_knowledge():
    async with AsyncClient(transport=ASGITransport(app=create_app()), base_url="http://testserver") as client:
        assert (await client.get("/api/ai/reasoning")).json()["status"] == "no_scenario"
        rules = (await client.get("/api/ai/rules")).json()
        assert len(rules) == len({item["id"] for item in rules}) == 20
        assert (await client.post("/api/ai/reason", json={"scenario_id": "missing", "revision": 0})).status_code == 409
        assert (await client.post("/api/ai/reason", json={"scenario_id": "bad", "revision": -1})).status_code == 422
        gen = (await client.post("/api/scenario/generate", json={"seed": 981, "blocked_road_count": 0})).json()
        request = {"scenario_id": gen["scenario"]["id"], "revision": gen["revision"]}
        assert (await client.get("/api/ai/reasoning")).json()["status"] == "required"
        first = (await client.post("/api/ai/reason", json=request)).json()
        assert first["status"] == "complete"
        assert (await client.get("/api/ai/reasoning")).json()["result"] == first
        assert (await client.get("/api/ai/facts")).json()["inferred"] == first["inferred"]
        assert (await client.get("/api/ai/semantic-network")).json()["network"] == first["network"]
        assert (await client.post("/api/ai/reason", json=request)).json() == first
        changed = (await client.patch("/api/scenario/roads/R001", json={"blocked": True})).json()
        assert changed["revision"] == gen["revision"] + 1
        assert (await client.get("/api/ai/reasoning")).json()["result"] is None
        current_facts = (await client.get("/api/ai/facts")).json()
        assert current_facts["inferred"] == []
        assert {"predicate": "road_status", "arguments": ["R001", "blocked"]} in current_facts["observed"]
        assert (await client.post("/api/ai/reason", json=request)).status_code == 409
        replacement = (await client.post("/api/scenario/generate", json={"seed": 981})).json()
        assert replacement["scenario"]["id"] != request["scenario_id"]
        assert (await client.get("/api/ai/reasoning")).json()["status"] == "required"
        reset = (await client.post("/api/scenario/reset")).json()
        assert reset["revision"] == replacement["revision"] + 1
        assert len([event for event in reset["events"] if event["category"] == "AI Reasoning"]) == 3
        assert (await client.get("/api/ai/reasoning")).json()["status"] == "no_scenario"
        assert (await client.get("/api/ai/rules")).json() == rules


def test_victim_mutations_invalidate_reasoning_and_new_memory_uses_current_victims():
    store = ScenarioStore()
    original = store.generate(ScenarioConfig(seed=981, victim_count=1))
    service = ReasoningService(store)
    service.run(expected(original))
    added = store.add_victim(VictimPlacement(location=Point(x=17, y=0), severity="critical"))
    assert service.current().status == "required"
    assert any(victim.id == "VIC-02" for victim in service.run(expected(added)).victims)
    removed = store.remove_victim("VIC-02")
    assert service.current().result is None
    assert all(victim.id != "VIC-02" for victim in service.run(expected(removed)).victims)
