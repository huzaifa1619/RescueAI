from collections import defaultdict
from contextlib import contextmanager
from datetime import UTC, datetime
from threading import Lock
from time import perf_counter
from uuid import uuid4

from app.algorithms.search.routing import SearchGraph, search
from app.models.routing import (
    Algorithm, Comparison, ComparisonRun, Metrics, Mission, PlanRequest, RoutePlan,
    RoutingRequest, RoutingState, SolveRequest, Stop,
)
from app.services.allocation import AllocationService
from app.services.scenario import ScenarioError, ScenarioStore

ALGORITHMS: tuple[Algorithm, ...] = ("bfs", "ucs", "astar")
CATEGORY = "Route Optimization"


def mission_stops(allocation):
    groups = defaultdict(list)
    for assignment in allocation.assignments:
        groups[assignment.ambulance_id].append(assignment)
    for ambulance_id, assignments in sorted(groups.items()):
        ordered = sorted(assignments, key=lambda item: (item.priority, item.victim_id))
        first = ordered[0]
        stops = (
            Stop(kind="origin", id=ambulance_id, node_id=first.ambulance_node),
            *(Stop(kind="pickup", id=item.victim_id, node_id=item.victim_node) for item in ordered),
            Stop(kind="hospital", id=first.hospital_id, node_id=first.hospital_node),
        )
        yield stops, tuple(item.priority for item in ordered)


def trace_mission(graph: SearchGraph, stops: tuple[Stop, ...], algorithm: Algorithm) -> Mission:
    legs, nodes, roads = [], [stops[0].node_id], []
    failure = None
    for start, goal in zip(stops, stops[1:]):
        leg = search(graph, start, goal, algorithm)
        legs.append(leg)
        if leg.cost is None:
            failure = f"No open-road route from {start.id} ({start.node_id}) to {goal.id} ({goal.node_id})."
            break
        nodes.extend(leg.node_ids[1:])
        roads.extend(leg.road_ids)
    return Mission(ambulance_id=stops[0].id, victim_ids=tuple(stop.id for stop in stops[1:-1]),
                   hospital_id=stops[-1].id, stops=stops, legs=tuple(legs),
                   node_ids=tuple(nodes), road_ids=tuple(roads), edge_count=len(roads),
                   cost=None if failure else sum(leg.cost for leg in legs), failure=failure)


def plan_mission(graph: SearchGraph, stops: tuple[Stop, ...], priorities, algorithm: Algorithm):
    preferred = trace_mission(graph, stops, algorithm)
    if len(priorities) == 1:
        return preferred, (preferred,)
    alternative = trace_mission(graph, (stops[0], stops[2], stops[1], stops[3]), algorithm)
    use_alternative = alternative.cost is not None and (
        preferred.cost is None or (priorities[0] == priorities[1] and alternative.cost < preferred.cost)
    )
    return (alternative if use_alternative else preferred), (preferred, alternative)


def summarize(missions, attempts, before) -> Metrics:
    successful = [mission for mission in missions if mission.failure is None]
    return Metrics(
        successful=len(successful), unsuccessful=len(missions) - len(successful),
        cost=sum(mission.cost for mission in successful), edge_count=sum(mission.edge_count for mission in successful),
        expanded=sum(len(leg.expanded) for mission in attempts for leg in mission.legs),
        duration_ms=(perf_counter() - before) * 1000,
    )


class RoutingService:
    def __init__(self, store: ScenarioStore, allocation: AllocationService):
        self.store = store
        self.allocation = allocation
        self.lock = Lock()
        self.operation = Lock()
        self.plan: RoutePlan | None = None
        self.latest_comparison: tuple[Comparison, str | None] | None = None

    @contextmanager
    def exclusive_operation(self):
        if not self.operation.acquire(blocking=False):
            raise ScenarioError("A routing operation is already running.", 409)
        try:
            yield
        finally:
            self.operation.release()

    def current(self) -> RoutingState:
        with self.lock:
            allocation = self.allocation.current()
            plan = self.plan
        accepted = allocation.plan if allocation.status == "accepted" else None
        current = plan if plan and accepted and plan.allocation_id == accepted.id else None
        status = "invalidated" if plan else "ready" if accepted else "no_accepted_allocation"
        if current:
            status = ("accepted" if current.accepted_at else "generated") if current.status == "complete" else current.status
        return RoutingState(scenario_id=allocation.scenario_id, revision=allocation.revision,
                            allocation_id=accepted.id if accepted else None, status=status, plan=current)

    def expected(self, spec: RoutingRequest):
        self.store.ensure_planning()
        snapshot = self.store.read()
        if snapshot.scenario is None or (snapshot.scenario.id, snapshot.revision) != (spec.scenario_id, spec.revision):
            raise ScenarioError("The scenario changed. Use the current scenario and accepted allocation.", 409)
        allocation = self.allocation.current()
        if allocation.status != "accepted":
            raise ScenarioError("Accept a current rescue allocation before planning routes.", 409)
        if allocation.plan.id != spec.allocation_id:
            raise ScenarioError("The accepted rescue allocation changed. Refresh routing before trying again.", 409)
        return snapshot.scenario, allocation.plan

    def problem(self, spec: RoutingRequest):
        scenario, allocation = self.expected(spec)
        accessible = set(scenario.operational_graph.accessible_road_ids).difference(scenario.blocked_road_ids)
        graph = SearchGraph(self.store.city.graph, accessible)
        grouped = tuple(mission_stops(allocation))
        for stops, _ in grouped:
            for stop in stops:
                if stop.node_id not in graph.points:
                    raise ScenarioError(f"{stop.id} has an invalid road-access node ({stop.node_id}).")
        return graph, grouped

    def publish(self, spec, plan, events):
        with self.lock:
            if not self.store.record_routing(spec.revision, spec.allocation_id, plan.id if plan else None, events):
                raise ScenarioError("The scenario or accepted allocation changed while planning routes.", 409)
            self.plan = plan

    def solve(self, spec: SolveRequest) -> RoutingState:
        with self.exclusive_operation():
            graph, grouped = self.problem(spec)
            started = datetime.now(UTC)
            before = perf_counter()
            missions, attempts = [], []
            for stops, priorities in grouped:
                mission, evaluated = plan_mission(graph, stops, priorities, spec.algorithm)
                missions.append(mission)
                attempts.extend(evaluated)
            metrics = summarize(missions, attempts, before)
            status = ("partial" if metrics.unsuccessful else "complete") if metrics.successful else "failed"
            plan = RoutePlan(
                id=str(uuid4()), scenario_id=spec.scenario_id, allocation_id=spec.allocation_id,
                revision=spec.revision, algorithm=spec.algorithm, created_at=datetime.now(UTC),
                status=status, missions=tuple(missions), metrics=metrics,
            )
            events = [self.store.event("Rescue route planning started.", category=CATEGORY, created_at=started)]
            if metrics.successful:
                events.append(self.store.event(f"Generated {metrics.successful} rescue routes.", "success", category=CATEGORY))
            if metrics.unsuccessful or not missions:
                detail = f"{metrics.unsuccessful} ambulance routes could not be completed." if missions else "No ambulances were assigned."
                events.append(self.store.event(f"Route unavailable. {detail}", "warning", category=CATEGORY))
            self.publish(spec, plan, tuple(events))
            return self.current()

    def compare(self, spec: RoutingRequest) -> Comparison:
        with self.exclusive_operation():
            graph, grouped = self.problem(spec)
            plan = self.current().plan
            stops = tuple(mission.stops for mission in plan.missions) if plan else tuple(group[0] for group in grouped)
            if not stops:
                raise ScenarioError("There are no assigned ambulances to compare.", 409)
            runs = []
            for algorithm in ALGORITHMS:
                before = perf_counter()
                missions = [trace_mission(graph, ordered, algorithm) for ordered in stops]
                runs.append(ComparisonRun(algorithm=algorithm, metrics=summarize(missions, missions, before)))
            self.expected(spec)
            result = Comparison(scenario_id=spec.scenario_id, revision=spec.revision,
                                allocation_id=spec.allocation_id, ordered_stops=stops, runs=tuple(runs))
            with self.lock, self.store.lock:
                if self.store.snapshot.revision != spec.revision or self.store.allocation_plan_id != spec.allocation_id:
                    raise ScenarioError("The scenario or accepted allocation changed while comparing routes.", 409)
                self.latest_comparison = (result, plan.id if plan else None)
            return result

    def update(self, spec: PlanRequest, *, accept: bool) -> RoutingState:
        with self.exclusive_operation():
            self.expected(spec)
            plan = self.current().plan
            if not plan or plan.id != spec.plan_id:
                raise ScenarioError("This route plan is missing or no longer current.", 409)
            if accept and plan.status != "complete":
                raise ScenarioError("Only a complete route plan can be accepted.", 409)
            if not accept or plan.accepted_at is None:
                message = "Rescue routes accepted for future execution." if accept else "Rescue routes cleared."
                updated = plan.model_copy(update={"accepted_at": datetime.now(UTC)}) if accept else None
                self.publish(spec, updated, (self.store.event(message, "success", category=CATEGORY),))
            return self.current()
