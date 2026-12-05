from datetime import UTC, datetime
from threading import Lock
from time import perf_counter

from app.ai.facts import fact
from app.ai.inference_engine import forward_chain
from app.ai.knowledge_base import RULES
from app.ai.scenario_facts import observed_facts
from app.ai.semantic_network import semantic_network
from app.ai.working_memory import WorkingMemory
from app.models.reasoning import (
    AccessibilityWarning, HospitalEligibility, ReasoningResult, ReasoningState, ReasonRequest,
    VehicleEligibility, VictimPriority,
)
from app.models.scenario import EnvironmentEvent, Scenario
from app.services.scenario import ScenarioError, ScenarioStore

PRIORITY_LABELS = {"P1": "Immediate", "P2": "High", "P3": "Medium", "P4": "Low"}
INJURY_ORDER = {"critical": 0, "moderate": 1, "minor": 2}
ISOLATION_WARNING = "Access node is disconnected from the main road component."


def prioritize(memory: WorkingMemory, scenario: Scenario) -> tuple[VictimPriority, ...]:
    queue = []
    for victim in scenario.victims:
        if victim.status != "waiting":
            continue
        candidates = [value for value in PRIORITY_LABELS if fact("priority_candidate", victim.id, value) in memory]
        if not candidates:
            continue
        priority = candidates[0]
        danger = fact("environmental_danger", victim.id)
        warning = fact("accessibility_warning", victim.id)
        compound = fact("compounded_risk", victim.id)
        explanation = f"{priority} {PRIORITY_LABELS[priority]} is the highest applicable priority for {victim.severity} injuries"
        explanation += " with environmental danger." if danger in memory else "."
        if len(candidates) > 1:
            explanation += f" Other matching rules proposed {', '.join(candidates[1:])}."
        if warning in memory:
            explanation += " Isolation does not change medical urgency."
        queue.append(VictimPriority(
            id=victim.id, severity=victim.severity, priority=priority, environmental_danger=danger in memory,
            accessibility_warning=ISOLATION_WARNING if warning in memory else None,
            rule_ids=memory.rules_supporting([*(fact("priority_candidate", victim.id, value) for value in candidates),
                                              danger, warning, compound]),
            explanation=explanation,
        ))
    return tuple(sorted(queue, key=lambda entry: (
        entry.priority, not entry.environmental_danger, INJURY_ORDER[entry.severity], entry.id,
    )))


class ReasoningService:
    def __init__(self, store: ScenarioStore, max_passes: int = 32):
        self.store = store
        self.max_passes = max_passes
        self.lock = Lock()
        self.result: ReasoningResult | None = None

    def current(self, *, include_observed: bool = True) -> ReasoningState:
        with self.lock:
            snapshot = self.store.read()
            scenario_id = snapshot.scenario.id if snapshot.scenario else None
            result = self.result
            if result and (result.scenario_id, result.revision) != (scenario_id, snapshot.revision):
                self.result = result = None
            return ReasoningState(scenario_id=scenario_id, revision=snapshot.revision, result=result,
                                  status=result.status if result else "required" if scenario_id else "no_scenario",
                                  observed=observed_facts(self.store.city, snapshot.scenario)
                                  if include_observed and snapshot.scenario and result is None else ())

    def run(self, request: ReasonRequest) -> ReasoningResult:
        with self.lock:
            snapshot = self.store.read()
            scenario = snapshot.scenario
            if scenario is None:
                raise ScenarioError("Generate a disaster before running inference.", 409)
            if (scenario.id, snapshot.revision) != (request.scenario_id, request.revision):
                raise ScenarioError("The scenario changed. Refresh it before running inference.", 409)
            if self.result and self.result.revision == request.revision:
                return self.result

            start = perf_counter()
            started_at = datetime.now(UTC)
            memory = WorkingMemory(observed_facts(self.store.city, scenario))
            derivation = forward_chain(memory, RULES, self.max_passes)
            summaries = self.summaries(memory, scenario) if derivation.fixed_point else {}
            network = semantic_network(tuple(memory.observed))
            result = ReasoningResult(
                scenario_id=scenario.id, revision=snapshot.revision,
                status="complete" if derivation.fixed_point else "limit_reached",
                passes=derivation.passes, duration_ms=(perf_counter() - start) * 1000,
                observed=tuple(memory.observed), inferred=memory.inferred_facts(),
                trace=derivation.trace, network=network, **summaries,
            )
            first = self.store.event("AI reasoning started.", category="AI Reasoning", created_at=started_at)
            if derivation.fixed_point:
                summary = self.store.event(
                    f"Inference prioritized {len(result.victims)} waiting victims, "
                    f"including {sum(item.priority == 'P1' for item in result.victims)} immediate cases. "
                    f"{len(result.warnings)} accessibility warnings.", category="AI Reasoning",
                )
                events = (first, summary, self.store.event(
                    f"Forward chaining reached a fixed point after {result.passes} passes and "
                    f"{len(result.trace)} rule activations.", "success", category="AI Reasoning",
                ))
            else:
                events = (first, self.store.event(
                    f"Forward chaining stopped at the {self.max_passes}-pass limit. No final priorities were published.",
                    "warning", category="AI Reasoning",
                ))
            if not self.store.record_reasoning(snapshot.revision, events):
                raise ScenarioError("The scenario changed during inference. Run it again on the new revision.", 409)
            self.result = result
            return result

    def summaries(self, memory: WorkingMemory, scenario: Scenario):
        hospitals = []
        impacts = {impact.building_id: impact.level for impact in scenario.affected_buildings}
        city_hospitals = {hospital.id: hospital for hospital in self.store.city.hospitals}
        for site in scenario.hospitals:
            excluded = fact("hospital_ineligible", site.hospital_id)
            limited = fact("hospital_eligible_limited", site.hospital_id)
            eligible = fact("hospital_eligible", site.hospital_id)
            warning = fact("accessibility_warning", site.hospital_id)
            if excluded in memory:
                classification = "ineligible"
                reason = "Closed to rescues." if site.status == "closed" else (
                    "No effective beds are available." if not site.available_capacity else "The hospital declines rescues."
                )
            elif limited in memory:
                classification = "eligible_limited"
                reason = f"Accepts rescues within its reduced capacity of {site.available_capacity} beds."
            elif eligible in memory:
                classification = "eligible"
                reason = f"Accepts rescues with {site.available_capacity} effective beds."
            else:
                raise ScenarioError(f"Hospital {site.hospital_id} has inconsistent eligibility facts.")
            hospitals.append(HospitalEligibility(
                id=site.hospital_id, status=site.status, eligibility=classification,
                available_capacity=site.available_capacity, configured_capacity=site.configured_capacity,
                damage=impacts.get(city_hospitals[site.hospital_id].building_id),
                accessibility_warning=ISOLATION_WARNING if warning in memory else None,
                rule_ids=memory.rules_supporting((excluded, limited, eligible, warning)), explanation=reason,
            ))

        vehicles = []
        for vehicle in self.store.city.rescue_vehicles:
            candidate = fact("dispatch_candidate", vehicle.id)
            unavailable = fact("dispatch_unavailable", vehicle.id)
            vehicles.append(VehicleEligibility(
                id=vehicle.id, available=candidate in memory, capacity=vehicle.capacity,
                dispatch_eligible=candidate in memory,
                warning="Unavailable in the current scenario." if unavailable in memory else None,
                rule_ids=memory.rules_supporting((candidate, unavailable)),
            ))

        warnings = tuple(
            AccessibilityWarning(id=entry.arguments[0], explanation=ISOLATION_WARNING,
                                 rule_ids=memory.rules_supporting((entry,)))
            for entry in memory.inferred if entry.predicate == "accessibility_warning"
        )
        return dict(victims=prioritize(memory, scenario), hospitals=tuple(hospitals),
                    vehicles=tuple(vehicles), warnings=warnings)
