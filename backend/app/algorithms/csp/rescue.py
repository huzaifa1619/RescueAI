"""Turn authoritative rescue snapshots into a constraint satisfaction problem."""

from collections import Counter, defaultdict
from dataclasses import asdict, dataclass

from app.algorithms.csp.solver import Check, Mode, Variable, solve as backtrack
from app.models.city import City
from app.models.reasoning import ReasoningResult
from app.models.scenario import Scenario

PRIORITIES = ("P1", "P2", "P3", "P4")
CONSTRAINTS = [
    {"id": "C01", "name": "Victim uniqueness", "kind": "Structural",
     "description": "A variable has at most one value in a rescue plan.",
     "example": "VIC-01 appears in one assignment or is UNASSIGNED."},
    {"id": "C02", "name": "Ambulance availability", "kind": "Unary",
     "description": "An assigned ambulance must be available and dispatch-eligible in the snapshot.",
     "example": "An unavailable V02 is filtered from every victim domain."},
    {"id": "C03", "name": "Ambulance capacity", "kind": "Global",
     "description": "All planned victims in one ambulance fit its carrying capacity.",
     "example": "An ambulance with two seats cannot take a third victim."},
    {"id": "C04", "name": "Hospital eligibility", "kind": "Unary",
     "description": "An eligible hospital must accept rescues and be operational or limited.",
     "example": "A closed hospital cannot accept any planned arrivals."},
    {"id": "C05", "name": "Hospital capacity", "kind": "Global",
     "description": "Planned arrivals share a hospital's effective available beds.",
     "example": "With one effective bed, only one arrival can be planned."},
    {"id": "C06", "name": "Ambulance-to-victim connectivity", "kind": "Unary",
     "description": "The ambulance's access node and the victim must share an open-road component.",
     "example": "A blocked bridge can separate an ambulance from a victim."},
    {"id": "C07", "name": "Victim-to-hospital connectivity", "kind": "Unary",
     "description": "The victim and receiving hospital must share an open-road component.",
     "example": "An isolated region is usable when its hospital is in the same component."},
    {"id": "C08", "name": "Waiting status", "kind": "Unary",
     "description": "Only waiting victims become variables.",
     "example": "A victim already transported would be excluded."},
    {"id": "C09", "name": "Scenario consistency", "kind": "Structural",
     "description": "Every plan entity must exist in the current reasoning and scenario revision.",
     "example": "Replacing the incident invalidates the previous plan."},
    {"id": "C10", "name": "Single dispatch-wave destination", "kind": "Binary",
     "description": "If two assignments use one ambulance, both must use the same hospital.",
     "example": "V01 can carry two planned victims together to H01."},
]


@dataclass(frozen=True)
class Candidate:
    ambulance_id: str
    hospital_id: str


@dataclass(frozen=True)
class RescueProblem:
    city: City
    scenario: Scenario
    reasoning: ReasoningResult
    variables: tuple[Variable[Candidate], ...]
    domains: tuple[dict, ...]
    vehicle_capacity: dict[str, int]
    hospital_capacity: dict[str, int]
    regions: dict[str, int]


def build_problem(city: City, scenario: Scenario, reasoning: ReasoningResult) -> RescueProblem:
    if reasoning.status != "complete" or reasoning.scenario_id != scenario.id:
        raise ValueError("Allocation requires complete reasoning for the current scenario.")

    vehicles = {item.id: item.model_copy(update={"road_node": scenario.vehicle_road_nodes[item.id]})
                if item.id in scenario.vehicle_road_nodes else item for item in city.rescue_vehicles}
    hospitals = {item.id: item for item in city.hospitals}
    inferences = {item.id: item for item in reasoning.victims}
    vehicle_results = {item.id: item for item in reasoning.vehicles}
    hospital_results = {item.id: item for item in reasoning.hospitals}
    hospital_states = {item.hospital_id: item for item in scenario.hospitals}
    waiting = {item.id: item for item in scenario.victims if item.status == "waiting"}
    accessible = set(scenario.available_vehicle_ids)

    if (len(waiting) != sum(item.status == "waiting" for item in scenario.victims)
            or inferences.keys() != waiting.keys() or vehicle_results.keys() != vehicles.keys()
            or hospital_results.keys() != hospitals.keys() or hospital_states.keys() != hospitals.keys()
            or not accessible <= vehicles.keys()):
        raise ValueError("Scenario and reasoning reference inconsistent rescue entities.")

    regions = {node: index for index, component in enumerate(scenario.operational_graph.components)
               for node in component}
    road_nodes = {item.id for item in city.graph.nodes}
    entity_nodes = {item.road_node for item in (*waiting.values(), *vehicles.values(), *hospitals.values())}
    if regions.keys() != road_nodes or not entity_nodes <= regions.keys():
        raise ValueError("The operational graph does not describe the scenario's access nodes.")

    vehicle_capacity = {
        vehicle_id: item.capacity if vehicle_id in accessible and vehicle_results[vehicle_id].available
        and vehicle_results[vehicle_id].dispatch_eligible else 0
        for vehicle_id, item in sorted(vehicles.items())
    }
    hospital_capacity = {}
    eligible_hospitals = set()
    for hospital_id in sorted(hospitals):
        site = hospital_states[hospital_id]
        result = hospital_results[hospital_id]
        if (result.status != site.status or result.available_capacity != site.available_capacity
                or result.configured_capacity != site.configured_capacity):
            raise ValueError("Hospital reasoning does not match current hospital capacity and status.")
        if site.status in ("operational", "limited") and site.accepts_rescues and result.eligibility in (
            "eligible", "eligible_limited"
        ):
            eligible_hospitals.add(hospital_id)
        hospital_capacity[hospital_id] = site.available_capacity if hospital_id in eligible_hospitals else 0
    if any(vehicle_results[key].capacity != item.capacity for key, item in vehicles.items()):
        raise ValueError("Vehicle reasoning does not match vehicle carrying capacity.")

    variables, domains = [], []
    for victim_id, item in sorted(waiting.items(), key=lambda pair: (inferences[pair[0]].priority, pair[0])):
        inferred = inferences[victim_id]
        if inferred.severity != item.severity:
            raise ValueError("Victim reasoning does not match current injury severity.")
        region = regions[item.road_node]
        candidates, rejected = [], []
        for ambulance_id in vehicle_capacity:
            for hospital_id in hospital_capacity:
                candidate = Candidate(ambulance_id, hospital_id)
                reasons = []
                if not vehicle_capacity[ambulance_id]:
                    reasons.append(Check("C02", False, "The ambulance is unavailable for planning."))
                if hospital_id not in eligible_hospitals:
                    reasons.append(Check("C04", False, "The hospital is ineligible to receive victims."))
                if not hospital_states[hospital_id].available_capacity:
                    reasons.append(Check("C05", False, "The hospital has zero effective beds."))
                if regions[vehicles[ambulance_id].road_node] != region:
                    reasons.append(Check("C06", False, "The ambulance and victim are in different road components."))
                if regions[hospitals[hospital_id].road_node] != region:
                    reasons.append(Check("C07", False, "The victim and hospital are in different road components."))
                if reasons:
                    rejected.append({**asdict(candidate), "reasons": [asdict(check) for check in reasons]})
                else:
                    candidates.append(candidate)
        reason = None
        if not candidates:
            if not any(vehicle_capacity.values()):
                reason = "No available ambulance."
            elif not any(hospital_capacity.values()):
                reason = "No eligible hospital has an effective bed."
            elif not any(capacity and regions[vehicles[key].road_node] == region
                         for key, capacity in vehicle_capacity.items()):
                reason = "No available ambulance can access this victim's road component."
            else:
                reason = "No eligible hospital with an effective bed is accessible from this victim."

        variables.append(Variable(victim_id, PRIORITIES.index(inferred.priority), tuple(candidates)))
        domains.append({
            "victim_id": victim_id, "severity": item.severity, "priority": inferred.priority,
            "initial_size": len(vehicles) * len(hospitals), "filtered_size": len(candidates),
            "candidates": [asdict(candidate) for candidate in candidates], "rejected": rejected,
            "unassigned_reason": reason,
        })
    return RescueProblem(city, scenario, reasoning, tuple(variables), tuple(domains),
                         vehicle_capacity, hospital_capacity, regions)


class WaveCapacity:
    def __init__(self, vehicle_capacity: dict[str, int], hospital_capacity: dict[str, int]):
        self.vehicle_capacity = vehicle_capacity
        self.ambulances = vehicle_capacity.copy()
        self.hospitals = hospital_capacity.copy()
        self.destination: dict[str, str] = {}

    def check(self, _victim_id: str, value: Candidate) -> tuple[Check, ...]:
        ambulance, hospital = value.ambulance_id, value.hospital_id
        seats = self.ambulances[ambulance]
        beds = self.hospitals[hospital]
        destination = self.destination.get(ambulance)
        return (
            Check("C03", seats > 0, f"{ambulance} has {seats} planned seats remaining."),
            Check("C05", beds > 0, f"{hospital} has {beds} planned beds remaining."),
            Check("C10", destination in (None, hospital),
                  f"{ambulance} has no planned destination." if destination is None
                  else f"{ambulance} already plans to go to {destination}."),
        )

    def apply(self, _victim_id: str, value: Candidate) -> None:
        self.ambulances[value.ambulance_id] -= 1
        self.hospitals[value.hospital_id] -= 1
        self.destination[value.ambulance_id] = value.hospital_id

    def undo(self, _victim_id: str, value: Candidate) -> None:
        ambulance = value.ambulance_id
        self.ambulances[ambulance] += 1
        self.hospitals[value.hospital_id] += 1
        if self.ambulances[ambulance] == self.vehicle_capacity[ambulance]:
            del self.destination[ambulance]

    def resources(self, value: Candidate) -> frozenset[str]:
        return frozenset((f"ambulance:{value.ambulance_id}", f"hospital:{value.hospital_id}"))

    def upper_slots(self, candidates: tuple[Candidate, ...]) -> int:
        # Relax the one-hospital-per-ambulance restriction for this optimistic bound.
        vehicles = {candidate.ambulance_id for candidate in candidates}
        hospitals = {candidate.hospital_id for candidate in candidates}
        return min(sum(self.ambulances[key] for key in vehicles),
                   sum(self.hospitals[key] for key in hospitals))

    def state(self) -> dict:
        return {"remaining_ambulances": self.ambulances.copy(), "remaining_hospitals": self.hospitals.copy()}

    def describe(self, value: Candidate) -> dict:
        return asdict(value)


def solve(problem: RescueProblem, mode: Mode, node_limit: int = 2500, trace_limit: int = 250) -> dict:
    search = backtrack(problem.variables, WaveCapacity(problem.vehicle_capacity, problem.hospital_capacity), mode,
                       node_limit=node_limit, trace_limit=trace_limit)
    if search.limited:
        status = "limit_reached"
        fallback = "Not selected in the best feasible plan found before the search limit."
    elif search.assignments:
        status = "optimal"
        fallback = "Not selected in the optimal first-wave plan under shared resource constraints."
    else:
        status = "no_assignable"
        fallback = "The completed search found no feasible rescue pair."

    assignments, unassigned = [], []
    for domain in problem.domains:
        victim_id = domain["victim_id"]
        victim = {key: domain[key] for key in ("victim_id", "priority", "severity")}
        if candidate := search.assignments.get(victim_id):
            assignments.append({**victim, **asdict(candidate)})
        else:
            unassigned.append({**victim, "reason": domain["unassigned_reason"] or fallback})
    return {
        "status": status, "objective": search.objective, "assignments": assignments, "unassigned": unassigned,
        "domains": list(problem.domains), "metrics": search.metrics, "trace": list(search.trace),
        "trace_truncated": search.trace_truncated,
    }


def validate_solution(problem: RescueProblem, assignments: list[dict]) -> list[dict]:
    """Recheck a finished plan independently of the backtracking state."""
    victims = {item.id: item for item in problem.scenario.victims}
    vehicles = {item.id: item for item in problem.city.rescue_vehicles}
    hospitals = {item.id: item for item in problem.city.hospitals}
    hospital_states = {item.hospital_id: item for item in problem.scenario.hospitals}
    hospital_reason = {item.id: item for item in problem.reasoning.hospitals}
    victim_ids = [row["victim_id"] for row in assignments]
    ambulance_counts = Counter(row["ambulance_id"] for row in assignments)
    hospital_counts = Counter(row["hospital_id"] for row in assignments)
    destinations = defaultdict(set)
    for row in assignments:
        destinations[row["ambulance_id"]].add(row["hospital_id"])

    def component(entities, key):
        entity = entities.get(key)
        if not entity:
            return None
        node = problem.scenario.vehicle_road_nodes.get(key, entity.road_node) if entities is vehicles else entity.road_node
        return problem.regions[node]

    def connected(first, first_key, second, second_key):
        region = component(first, first_key)
        return region is not None and region == component(second, second_key)

    results = (
        len(victim_ids) == len(set(victim_ids)),
        all(problem.vehicle_capacity.get(key, 0) > 0 for key in ambulance_counts),
        all(key in vehicles and count <= vehicles[key].capacity for key, count in ambulance_counts.items()),
        all(key in hospital_states and hospital_states[key].status in ("operational", "limited")
            and hospital_states[key].accepts_rescues and hospital_reason[key].eligibility in (
                "eligible", "eligible_limited"
            ) for key in hospital_counts),
        all(key in hospital_states and count <= hospital_states[key].available_capacity
            for key, count in hospital_counts.items()),
        all(connected(vehicles, row["ambulance_id"], victims, row["victim_id"]) for row in assignments),
        all(connected(victims, row["victim_id"], hospitals, row["hospital_id"]) for row in assignments),
        all(key in victims and victims[key].status == "waiting" for key in victim_ids),
        set(victim_ids) <= victims.keys() and ambulance_counts.keys() <= vehicles.keys()
        and hospital_counts.keys() <= hospitals.keys(),
        all(len(value) == 1 for value in destinations.values()),
    )
    return [
        asdict(Check(spec["id"], passed, spec["description"] if not passed else f'{spec["name"]} passed.'))
        for spec, passed in zip(CONSTRAINTS, results, strict=True)
    ]
