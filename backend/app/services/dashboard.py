from collections import Counter

from app.ai.knowledge_base import RULES
from app.models.dashboard import (
    AllocationSummary, ComparisonSummary, Dashboard, FleetSummary, FleetVehicle, HospitalSummary,
    IncidentSummary, InferenceSummary, RescueSummary, RoutingSummary,
)

PRIORITIES = ("P1", "P2", "P3", "P4")


class DashboardService:
    def __init__(self, store, reasoning, allocation, routing, execution):
        self.store = store
        self.reasoning = reasoning
        self.allocation = allocation
        self.routing = routing
        self.execution = execution
        self.hospital_names = {hospital.id: hospital.name for hospital in store.city.hospitals}

    def current(self) -> Dashboard:
        # Capture immutable references in the same lock order as planning services.
        with self.routing.lock, self.allocation.lock, self.reasoning.lock, self.store.lock:
            world = self.store.snapshot
            scenario = world.scenario
            scenario_id = scenario.id if scenario else None
            active_history = bool(scenario and self.execution.baseline and self.execution.baseline.id == scenario_id)
            execution = self.execution.view() if active_history else None
            waves = tuple(self.execution.wave_history) if active_history else ()
            timeline = tuple(self.execution.admission_timeline) if active_history else ()
            allocation_id = self.store.allocation_plan_id
            routing_id = self.store.routing_plan_id
            reset_revision = self.execution.analytics_reset_revision
            inference = self.reasoning.result
            allocation = self.allocation.plan
            routing = self.routing.plan
            comparison = self.routing.latest_comparison

        def same_incident(result):
            return result is not None and scenario_id is not None and result.scenario_id == scenario_id and (
                reset_revision <= result.revision <= world.revision
            )

        inference = inference if same_incident(inference) else None
        allocation = allocation if same_incident(allocation) else None
        routing = routing if same_incident(routing) else None
        routing_used = bool(execution and routing and execution.route_plan_id == routing.id)
        allocation_used = bool(routing_used and allocation and allocation.id == routing.allocation_id)
        comparison_summary = None
        if comparison and same_incident(comparison[0]):
            result, source_plan = comparison
            is_current = (result.revision == world.revision and result.allocation_id == allocation_id
                          and source_plan == routing_id)
            comparison_summary = ComparisonSummary(freshness="current" if is_current else "historical",
                                                   revision=result.revision, missions=len(result.ordered_stops),
                                                   runs=result.runs)

        victims = scenario.victims if scenario else ()
        counts = Counter(victim.status for victim in victims)
        total, rescued = len(victims), counts["rescued"]
        reported = (Counter(item.priority for item in inference.victims) if inference
                    and inference.revision == world.revision and inference.status == "complete" else None)
        priority_status = ("current" if reported is not None else "no_scenario" if not scenario else
                           "required" if not inference else "outdated" if inference.revision != world.revision else "incomplete")

        available = set(scenario.available_vehicle_ids) if scenario else self.execution.vehicles.keys()
        agents = {agent.id: agent for agent in execution.agents} if execution else {}
        fleet = tuple(self.vehicle_summary(vehicle, vehicle.id in available, agents.get(vehicle.id))
                      for vehicle in self.execution.vehicles.values())
        admissions = execution.admissions if execution else {}
        hospitals = tuple(HospitalSummary(
            id=site.hospital_id, name=self.hospital_names[site.hospital_id], status=site.status,
            configured=site.configured_capacity, effective=site.available_capacity + admissions.get(site.hospital_id, 0),
            unavailable=site.configured_capacity - site.available_capacity - admissions.get(site.hospital_id, 0),
            admitted=admissions.get(site.hospital_id, 0), remaining=site.available_capacity,
        ) for site in world.hospitals)

        return Dashboard(
            scenario_id=scenario_id, revision=world.revision,
            incident=IncidentSummary(disaster=scenario.disaster, intensity=scenario.intensity, status=scenario.status,
                                     affected_buildings=len(scenario.affected_buildings), blocked_roads=len(scenario.blocked_road_ids),
                                     isolated_areas=max(0, len(scenario.operational_graph.components) - 1),
                                     operational_hospitals=sum(site.status == "operational" for site in hospitals),
                                     damaged_hospitals=sum(site.status != "operational" for site in hospitals)) if scenario else None,
            rescue=RescueSummary(
                total=total, waiting=counts["waiting"], onboard=counts["onboard"] + counts["transporting"], rescued=rescued,
                success_percent=round(100 * rescued / total, 1) if total else 0, status=execution.status if execution else "idle",
                wave=execution.wave if execution else 0, active=execution.active if execution else 0,
                blocked=execution.blocked if execution else 0, completed_this_wave=execution.completed if execution else 0,
                cumulative_completed=execution.cumulative_completed if execution else 0, completed_waves=len(waves),
                message=execution.message if execution else None,
            ),
            timeline=timeline, waves=waves, priority_status=priority_status,
            priority_counts={key: reported[key] for key in PRIORITIES} if reported is not None else None,
            fleet=FleetSummary(total=len(fleet), available=len(available), active=execution.active if execution else 0,
                               blocked=execution.blocked if execution else 0, capacity=sum(vehicle.capacity for vehicle in fleet),
                               occupied=sum(vehicle.onboard for vehicle in fleet), vehicles=fleet),
            hospitals=hospitals, beds_remaining=sum(site.remaining for site in hospitals), rules=len(RULES),
            inference=InferenceSummary(
                freshness="current" if inference.revision == world.revision else "historical",
                revision=inference.revision, duration_ms=inference.duration_ms, status=inference.status,
                fired=len(inference.trace), passes=inference.passes,
            ) if inference else None,
            allocation=AllocationSummary(
                freshness="historical" if allocation_used else "current" if allocation.id == allocation_id else "invalidated",
                revision=allocation.revision, duration_ms=allocation.duration_ms,
                phase="used" if allocation_used else "accepted" if allocation.accepted_at else "proposed",
                mode=allocation.mode, status=allocation.status, assigned=allocation.assigned_count,
                unassigned=allocation.unassigned_count, constraints_passed=sum(check.ok for check in allocation.validation),
                constraints_total=len(allocation.validation),
            ) if allocation else None,
            routing=RoutingSummary(
                freshness="historical" if routing_used else "current" if routing.id == routing_id else "invalidated",
                revision=routing.revision, duration_ms=routing.metrics.duration_ms, algorithm=routing.algorithm,
                phase="used" if routing_used else "accepted" if routing.accepted_at else
                      "generated" if routing.status == "complete" else routing.status,
                routes=routing.metrics.successful, cost=routing.metrics.cost, expanded=routing.metrics.expanded,
            ) if routing else None,
            comparison=comparison_summary,
        )

    @staticmethod
    def vehicle_summary(vehicle, available, agent):
        return FleetVehicle(id=vehicle.id, state=agent.state if agent else "standby", available=available,
                            capacity=vehicle.capacity, onboard=len(agent.onboard) if agent else 0,
                            destination=agent.hospital_id if agent else None,
                            stops_done=agent.stops_done if agent else 0, stops_total=agent.stops_total if agent else 0)
