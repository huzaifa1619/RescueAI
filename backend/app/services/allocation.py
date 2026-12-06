from collections import defaultdict
from contextlib import contextmanager
from datetime import UTC, datetime
from threading import Lock
from uuid import uuid4

from app.ai.reasoning_service import ReasoningService
from app.algorithms.csp.rescue import build_problem, solve, validate_solution
from app.models.allocation import (
    AllocationState, Assignment, Comparison, HospitalAllocation, PlanRequest, PlanTrace,
    RescuePlan, SearchRequest, SearchSummary, SolveRequest, Utilization, VehicleAllocation,
)
from app.models.reasoning import ReasonRequest, ReasoningResult
from app.models.scenario import ScenarioSnapshot
from app.services.scenario import ScenarioError, ScenarioStore

MODES = ("standard", "mrv", "mrv_degree")
CATEGORY = "CSP Allocation"


class AllocationService:
    def __init__(self, store: ScenarioStore, reasoning: ReasoningService):
        self.store = store
        self.reasoning = reasoning
        self.lock = Lock()
        self.operation = Lock()
        self.plan: RescuePlan | None = None

    @contextmanager
    def exclusive_operation(self):
        if not self.operation.acquire(blocking=False):
            raise ScenarioError("An allocation operation is already running.", 409)
        try:
            yield
        finally:
            self.operation.release()

    def expected_snapshot(self, spec: ReasonRequest) -> ScenarioSnapshot:
        self.store.ensure_planning()
        snapshot = self.store.read()
        if snapshot.scenario is None:
            raise ScenarioError("Generate a disaster before planning rescue resources.", 409)
        if (snapshot.scenario.id, snapshot.revision) != (spec.scenario_id, spec.revision):
            raise ScenarioError("The scenario changed. Generate a plan for the current revision.", 409)
        return snapshot

    def current(self) -> AllocationState:
        with self.lock:
            snapshot = self.store.read()
            active = self.plan
        if snapshot.scenario is None:
            return AllocationState(scenario_id=None, revision=snapshot.revision, status="no_scenario",
                                   reasoning_ready=False)
        scenario_id = snapshot.scenario.id
        matching = active if active and active.scenario_id == scenario_id and active.revision == snapshot.revision else None
        reasoning = self.reasoning.current(include_observed=False)
        reasoning_ready = (reasoning.status == "complete" and reasoning.scenario_id == scenario_id
                           and reasoning.revision == snapshot.revision)
        if matching and not reasoning_ready:
            matching = None
        return AllocationState(
            scenario_id=scenario_id, revision=snapshot.revision, reasoning_ready=reasoning_ready,
            status=("accepted" if matching.accepted_at else "proposed") if matching else
                   "invalidated" if active else "required",
            plan=matching,
        )

    def problem(self, spec: ReasonRequest):
        snapshot = self.expected_snapshot(spec)
        reasoning = self.reasoning.run(ReasonRequest(scenario_id=spec.scenario_id, revision=spec.revision))
        if reasoning.status != "complete" or (reasoning.scenario_id, reasoning.revision) != (spec.scenario_id, spec.revision):
            raise ScenarioError("Complete reasoning for the current scenario is required before allocation.", 409)
        self.expected_snapshot(spec)
        try:
            return snapshot, reasoning, build_problem(self.store.city, snapshot.scenario, reasoning)
        except ValueError as error:
            raise ScenarioError(str(error), 409) from error

    @staticmethod
    def summary(mode, result) -> SearchSummary:
        return SearchSummary(mode=mode, status=result["status"], objective=result["objective"],
                             duration_ms=result["metrics"]["duration_ms"], metrics=result["metrics"],
                             assigned_count=len(result["assignments"]), unassigned_count=len(result["unassigned"]))

    def solve(self, spec: SolveRequest) -> AllocationState:
        with self.exclusive_operation():
            started_at = datetime.now(UTC)
            snapshot, reasoning, problem = self.problem(spec)
            result = solve(problem, spec.mode, node_limit=spec.node_limit, trace_limit=spec.trace_limit)
            validation = validate_solution(problem, result["assignments"])
            if not all(check["ok"] for check in validation):
                raise ScenarioError("The search result failed constraint validation and was discarded.", 409)
            summary = self.summary(spec.mode, result)
            plan = self.make_plan(snapshot, reasoning, summary, result, validation)
            events = (
                self.store.event("CSP allocation started.", category=CATEGORY, created_at=started_at),
                self.store.event(
                    f"Candidate domains constructed for {plan.assigned_count + plan.unassigned_count} waiting victims.",
                    category=CATEGORY,
                ),
                self.store.event(
                    f"Rescue plan proposed: {plan.assigned_count} assigned, {plan.unassigned_count} unassigned. "
                    f"{'Search limit reached.' if plan.status == 'limit_reached' else 'Search completed.'}",
                    "warning" if plan.status == "limit_reached" else "success", category=CATEGORY,
                ),
            )
            with self.lock:
                if not self.store.record_allocation(spec.revision, plan.id, events):
                    raise ScenarioError("The scenario changed before the search finished. The obsolete result was discarded.", 409)
                self.plan = plan
            return self.current()

    def compare(self, spec: SearchRequest) -> Comparison:
        with self.exclusive_operation():
            _, _, problem = self.problem(spec)
            runs = []
            for mode in MODES:
                self.expected_snapshot(spec)
                result = solve(problem, mode, node_limit=spec.node_limit, trace_limit=0)
                if not all(check["ok"] for check in validate_solution(problem, result["assignments"])):
                    raise ScenarioError("A comparison result failed constraint validation.", 409)
                runs.append(self.summary(mode, result))
            self.expected_snapshot(spec)
            return Comparison(scenario_id=spec.scenario_id, revision=spec.revision,
                              node_limit=spec.node_limit, runs=tuple(runs))

    def make_plan(self, snapshot: ScenarioSnapshot, reasoning: ReasoningResult, summary, result, validation):
        scenario = snapshot.scenario
        victims = {victim.id: victim for victim in scenario.victims}
        ambulances = {vehicle.id: vehicle for vehicle in self.store.city.rescue_vehicles}
        facilities = {hospital.id: hospital for hospital in self.store.city.hospitals}
        vehicle_usage = defaultdict(list)
        hospital_usage = defaultdict(list)
        assignments = []
        checks = tuple(check["id"] for check in validation)
        for row in result["assignments"]:
            victim = victims[row["victim_id"]]
            ambulance = ambulances[row["ambulance_id"]]
            hospital = facilities[row["hospital_id"]]
            assignment = Assignment(
                victim_id=victim.id, severity=victim.severity, priority=row["priority"],
                ambulance_id=ambulance.id, hospital_id=hospital.id, checks=checks,
                victim_node=victim.road_node, ambulance_node=scenario.vehicle_road_nodes.get(ambulance.id, ambulance.road_node),
                hospital_node=hospital.road_node,
                explanation=f"{ambulance.id} and {hospital.id} share an open-road component with {victim.id}. "
                            "This proposal fits the available seats, beds, and single-destination rule.",
            )
            assignments.append(assignment)
            vehicle_usage[ambulance.id].append(assignment)
            hospital_usage[hospital.id].append(assignment)
        vehicles = tuple(VehicleAllocation(
            id=item.id, available=item.dispatch_eligible, capacity=item.capacity,
            road_node=scenario.vehicle_road_nodes.get(item.id, ambulances[item.id].road_node),
            victim_ids=tuple(row.victim_id for row in vehicle_usage[item.id]),
            hospital_id=vehicle_usage[item.id][0].hospital_id if vehicle_usage[item.id] else None,
        ) for item in reasoning.vehicles)
        hospitals = tuple(HospitalAllocation(
            id=item.id, status=item.status, eligibility=item.eligibility,
            configured_capacity=item.configured_capacity, available_capacity=item.available_capacity,
            road_node=facilities[item.id].road_node, planned_arrivals=len(hospital_usage[item.id]),
            projected_remaining=item.available_capacity - len(hospital_usage[item.id]),
            ambulance_ids=tuple(sorted({row.ambulance_id for row in hospital_usage[item.id]})),
            victim_ids=tuple(row.victim_id for row in hospital_usage[item.id]),
        ) for item in reasoning.hospitals)
        utilization = Utilization(
            planned_seats=len(assignments), available_seats=sum(item.capacity for item in vehicles if item.available),
            planned_beds=len(assignments),
            effective_eligible_beds=sum(item.available_capacity for item in hospitals if item.eligibility != "ineligible"),
        )
        return RescuePlan(
            **summary.model_dump(), id=uuid4().hex, scenario_id=scenario.id, revision=snapshot.revision,
            reasoning_revision=reasoning.revision, created_at=datetime.now(UTC),
            assignments=tuple(assignments), unassigned=result["unassigned"], vehicles=vehicles, hospitals=hospitals,
            utilization=utilization, validation=validation, domains=result["domains"],
            trace=result["trace"], trace_truncated=result["trace_truncated"],
        )

    def trace(self) -> PlanTrace:
        plan = self.current().plan
        if plan is None:
            raise ScenarioError("No current rescue plan has a trace.", 404)
        return PlanTrace(plan_id=plan.id, scenario_id=plan.scenario_id, revision=plan.revision,
                         trace=plan.trace, trace_truncated=plan.trace_truncated)

    def accept(self, spec: PlanRequest) -> AllocationState:
        return self.update_plan(spec, accept=True)

    def clear(self, spec: PlanRequest) -> AllocationState:
        return self.update_plan(spec, accept=False)

    def update_plan(self, spec: PlanRequest, *, accept: bool) -> AllocationState:
        with self.exclusive_operation():
            self.expected_snapshot(spec)
            with self.lock:
                plan = self.plan
                if not plan or (plan.id, plan.scenario_id, plan.revision) != (spec.plan_id, spec.scenario_id, spec.revision):
                    raise ScenarioError("This rescue plan is missing or no longer current.", 409)
                if accept and not plan.assignments:
                    raise ScenarioError("No feasible assignments are available in this rescue plan.", 409)
                if not accept or plan.accepted_at is None:
                    message = "Rescue plan accepted for future routing." if accept else "Rescue plan cleared."
                    events = (self.store.event(message, "success", category=CATEGORY),)
                    if not self.store.record_allocation(spec.revision, plan.id if accept else None, events):
                        raise ScenarioError("The scenario changed. This rescue plan is no longer current.", 409)
                    self.plan = plan.model_copy(update={"accepted_at": datetime.now(UTC)}) if accept else None
            return self.current()
