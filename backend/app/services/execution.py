from collections import Counter, deque
from threading import Lock

from app.agents.rescue import AmbulanceAgent
from app.algorithms.search.routing import SearchGraph
from app.models.allocation import SolveRequest
from app.models.execution import AdmissionPoint, AgentView, ExecutionState, Speed, StartRequest, WaveSummary
from app.models.routing import Stop
from app.services.allocation import AllocationService
from app.services.routing import RoutingService, trace_mission
from app.services.scenario import ScenarioError, ScenarioStore

CATEGORY = "Rescue Execution"
MOVEMENT_RATE = 40
TICK_SECONDS = 0.1
STEP_SECONDS = 0.5
QUARTERS_PER_TICK = 4
ACTIVE = ("running", "paused", "blocked")


class ExecutionService:
    def __init__(self, store: ScenarioStore, allocation: AllocationService, routing: RoutingService):
        self.store = store
        self.allocation = allocation
        self.routing = routing
        self.vehicles = {vehicle.id: vehicle for vehicle in store.city.rescue_vehicles}
        self.operator = Lock()
        self.speed: Speed = 1
        self.analytics_reset_revision = 0
        self.clear()

    def clear(self):
        self.baseline = None
        self.baseline_next_victim = 0
        self.agents: dict[str, AmbulanceAgent] = {}
        self.wave = 0
        self.cumulative_completed = 0
        self.elapsed_ticks = 0
        self.pending_quarters = 0
        self.wave_start_tick = 0
        self.wave_history: list[WaveSummary] = []
        self.admission_timeline: list[AdmissionPoint] = []
        self.status = "idle"
        self.plan_id = None
        self.algorithm = "astar"
        self.message = None

    def sync_incident(self):
        scenario = self.store.snapshot.scenario
        if self.baseline and (not scenario or scenario.id != self.baseline.id):
            self.clear()

    def event(self, message, severity="info"):
        return self.store.event(message, severity, category=CATEGORY)

    def log(self, message, severity="info"):
        self.store.append_events((self.event(message, severity),))

    def current(self):
        with self.store.lock:
            self.sync_incident()
            return self.view()

    def view(self):
        snapshot = self.store.snapshot
        scenario = snapshot.scenario
        victims = scenario.victims if scenario else ()
        counts = Counter(victim.status for victim in victims)
        breakdown = Counter(victim.hospital_id for victim in victims if victim.status == "rescued" and victim.hospital_id)
        agents = tuple(self.agent_view(vehicle, scenario) for vehicle in self.vehicles.values())
        return ExecutionState(
            scenario_id=scenario.id if scenario else None, revision=snapshot.revision,
            event_id=snapshot.events[0].id if snapshot.events else None,
            status=self.status, speed=self.speed, wave=self.wave, route_plan_id=self.plan_id,
            total=len(victims), waiting=counts["waiting"], onboard=counts["onboard"] + counts["transporting"],
            rescued=counts["rescued"], active=sum(agent.state not in ("completed", "blocked") for agent in self.agents.values()),
            completed=sum(agent.state == "completed" for agent in self.agents.values()),
            cumulative_completed=self.cumulative_completed,
            blocked=sum(agent.state == "blocked" for agent in self.agents.values()), admissions=dict(breakdown),
            agents=agents, message=self.message,
        )

    def agent_view(self, vehicle, scenario):
        agent = self.agents.get(vehicle.id)
        if agent is None:
            node = scenario.vehicle_road_nodes.get(vehicle.id) if scenario else None
            return AgentView(id=vehicle.id, capacity=vehicle.capacity, node_id=node or vehicle.road_node,
                             position=self.store.nodes[node] if node else vehicle.location, heading=vehicle.heading)
        position, destination, remaining = agent.position(self.store.nodes, self.store.roads)
        available = agent.road not in scenario.blocked_road_ids if agent.road else None
        remaining_ms = (remaining / (MOVEMENT_RATE * self.speed) * 1000
                        if self.status == "running" and agent.progress and agent.state != "blocked" else 0)
        nodes, roads = agent.remaining_path()
        return AgentView(
            id=agent.id, state=agent.state, capacity=agent.capacity, node_id=agent.node, position=position,
            heading=agent.heading, hospital_id=agent.mission.hospital_id, target=agent.leg.goal if agent.leg else None,
            onboard=tuple(agent.onboard), admitted=agent.admitted, stops_total=len(agent.mission.legs),
            stops_done=len(agent.mission.legs) - len(agent.legs), road_id=agent.road, road_open=available,
            destination=destination, remaining_ms=remaining_ms,
            completed_road_ids=tuple(agent.completed_roads), completed_node_ids=tuple(agent.completed_nodes),
            remaining_road_ids=roads, remaining_node_ids=nodes, remaining_stops=tuple(leg.goal for leg in agent.legs),
            transitions=tuple(agent.transitions),
        )

    def start(self, spec: StartRequest):
        with self.operator:
            routing = self.routing.current()
            allocation = self.allocation.current()
            with self.store.lock:
                self.sync_incident()
                if self.store.execution_active:
                    raise ScenarioError("A rescue wave is already active. Resume it from the simulation controls.", 409)
                scenario = self.store.active()
                if not any(victim.status == "waiting" for victim in scenario.victims):
                    raise ScenarioError("No waiting victims remain to start another rescue wave.", 409)
                plan = routing.plan
                if ((scenario.id, self.store.snapshot.revision) != (spec.scenario_id, spec.revision)
                        or routing.status != "accepted" or allocation.status != "accepted"
                        or plan.id != spec.route_plan_id or self.store.routing_plan_id != plan.id
                        or self.store.allocation_plan_id != plan.allocation_id or allocation.plan.id != plan.allocation_id):
                    raise ScenarioError("Start requires a current accepted allocation and accepted route plan.", 409)
                self.dispatch(scenario, plan)
                return self.view()

    def dispatch(self, scenario, plan):
        waiting = {victim.id for victim in scenario.victims if victim.status == "waiting"}
        assigned = [key for mission in plan.missions for key in mission.victim_ids]
        if not assigned or len(set(assigned)) != len(assigned) or not set(assigned) <= waiting:
            raise ScenarioError("The route plan does not reference distinct waiting victims.", 409)
        agents = {}
        for mission in plan.missions:
            vehicle = self.vehicles[mission.ambulance_id]
            node = scenario.vehicle_road_nodes.get(vehicle.id, vehicle.road_node)
            if (vehicle.id not in scenario.available_vehicle_ids or node != mission.stops[0].node_id
                    or len(mission.victim_ids) > vehicle.capacity):
                raise ScenarioError(f"{vehicle.id} is unavailable at the planned origin or exceeds capacity.", 409)
            previous = self.agents.get(vehicle.id)
            heading = previous.heading if previous else vehicle.heading
            agent = AmbulanceAgent(mission, vehicle.capacity, heading, node, deque(mission.legs), completed_nodes=[node])
            agent.transition("dispatched", "Dispatch", "Accepted mission and available ambulance at its planned road access.")
            agents[vehicle.id] = agent
        if self.baseline is None:
            self.baseline = scenario
            self.baseline_next_victim = self.store.next_victim
            self.admission_timeline.append(AdmissionPoint(simulation_seconds=0, admitted=0))
        self.agents = agents
        self.wave += 1
        self.wave_start_tick = self.elapsed_ticks
        self.pending_quarters = 0
        self.status = "running"
        self.message = None
        self.plan_id = plan.id
        self.algorithm = plan.algorithm
        self.store.execution_active = True
        updated = scenario.model_copy(update={
            "available_vehicle_ids": tuple(key for key in scenario.available_vehicle_ids if key not in agents),
        })
        self.store.publish(updated, self.event(f"Rescue execution started for wave {self.wave}."),
                           *(self.event(f"{key} dispatched.") for key in agents), dispatch=True)

    def pause(self):
        with self.store.lock:
            if self.status not in ACTIVE:
                raise ScenarioError("There is no active rescue wave to pause.", 409)
            if self.status != "paused":
                self.status = "paused"
                self.log("Rescue execution paused.")
            return self.view()

    def resume(self):
        with self.store.lock:
            if self.status not in ACTIVE:
                raise ScenarioError("There is no active rescue wave to resume.", 409)
            if self.status != "running":
                self.status = "running"
                self.log("Rescue execution resumed.")
            return self.view()

    def set_speed(self, speed: Speed):
        with self.store.lock:
            self.sync_incident()
            self.speed = speed
            return self.view()

    def step(self):
        with self.store.lock:
            if self.status != "paused":
                raise ScenarioError("Pause rescue execution before stepping.", 409)
            self.advance(STEP_SECONDS)
            return self.view()

    def tick(self):
        with self.store.lock:
            if self.status not in ("running", "blocked"):
                return
            # Playback controls how often a fixed simulation tick runs, including at fractional speeds.
            credit = self.pending_quarters + int(self.speed * QUARTERS_PER_TICK)
            ticks, self.pending_quarters = divmod(credit, QUARTERS_PER_TICK)
            for _ in range(ticks):
                self.advance(TICK_SECONDS)
                if self.status not in ("running", "blocked"):
                    break

    def reset(self, *, confirmed):
        if not confirmed:
            raise ScenarioError("Confirm that you want to restore the pre-execution scenario.", 409)
        with self.operator, self.store.lock:
            self.sync_incident()
            if self.baseline:
                original = self.baseline
                self.store.next_victim = self.baseline_next_victim
                self.store.execution_active = False
                self.clear()
                snapshot = self.store.publish(original, self.event("Rescue execution reset. Pre-execution resources restored.", "success"))
                self.analytics_reset_revision = snapshot.revision
            return self.view()

    def next_wave(self):
        with self.operator:
            with self.store.lock:
                self.sync_incident()
                if self.status not in ("completed", "exhausted"):
                    raise ScenarioError("Complete the current rescue wave before generating the next wave.", 409)
                snapshot = self.store.snapshot
                if not any(victim.status == "waiting" for victim in snapshot.scenario.victims):
                    self.status = "exhausted"
                    self.message = "All victims have been admitted."
                    return self.view()
                spec = SolveRequest(scenario_id=snapshot.scenario.id, revision=snapshot.revision)
            result = self.allocation.solve(spec)
            with self.store.lock:
                self.sync_incident()
                if (self.store.snapshot.revision != spec.revision or not result.plan
                        or self.store.allocation_plan_id != result.plan.id):
                    raise ScenarioError("The scenario or proposal changed while preparing the next wave.", 409)
                if result.plan.assignments:
                    self.status = "next_wave"
                    self.message = "Next-wave allocation proposed. Review it, then accept the allocation and routes."
                else:
                    self.status = "exhausted"
                    self.message = "The remaining waiting victims cannot currently be reached or accommodated."
                self.log(self.message)
                return self.view()

    def advance(self, seconds):
        if self.status != "blocked":
            self.elapsed_ticks += round(seconds / TICK_SECONDS)
        for agent in self.agents.values():
            if agent.state != "completed":
                self.advance_agent(agent, seconds * MOVEMENT_RATE)
        if all(agent.state == "completed" for agent in self.agents.values()):
            self.wave_history.append(WaveSummary(
                number=self.wave, dispatched=len(self.agents),
                assigned=sum(len(agent.mission.victim_ids) for agent in self.agents.values()),
                admitted=sum(len(agent.admitted) for agent in self.agents.values()),
                completed=sum(agent.state == "completed" for agent in self.agents.values()),
                blocked=sum(agent.was_blocked for agent in self.agents.values()),
                duration_seconds=(self.elapsed_ticks - self.wave_start_tick) / 10,
            ))
            self.status = "completed"
            self.store.execution_active = False
            self.log(f"Rescue wave {self.wave} completed.", "success")
        elif self.status != "paused":
            self.status = "blocked" if all(agent.state in ("blocked", "completed") for agent in self.agents.values()) else "running"

    def transition_to_leg(self, agent):
        if agent.leg.goal.kind == "pickup":
            agent.transition("moving_to_victim", "Move to victim", f"{agent.leg.goal.id} is the next assigned pickup.")
            return
        agent.transition("transporting", "Transport victims", f"All assigned pickups are complete. Continue to {agent.mission.hospital_id}.")
        scenario = self.store.active()
        victims = tuple(victim.model_copy(update={"status": "transporting"})
                        if victim.id in agent.onboard else victim for victim in scenario.victims)
        self.store.publish(scenario.model_copy(update={"victims": victims}),
                           self.event(f"{agent.id} transporting {len(agent.onboard)} victims to {agent.mission.hospital_id}."))

    def advance_agent(self, agent, budget):
        scenario = self.store.active()
        blocked = set(scenario.blocked_road_ids)
        hospital = next(site for site in scenario.hospitals if site.hospital_id == agent.mission.hospital_id)
        needed = len(agent.mission.victim_ids)
        hospital_ready = hospital.accepts_rescues and hospital.status != "closed" and hospital.available_capacity >= needed
        signature = (scenario.blocked_road_ids, hospital_ready)
        affected_road = next((key for key in agent.remaining_path()[1] if key in blocked), None)
        if agent.progress and (affected_road or not hospital_ready):
            if affected_road and agent.deferred_closure != affected_road:
                agent.deferred_closure = affected_road
                self.log(f"{agent.id} route blocked by {affected_road}. Clearing its occupied segment before replanning.", "warning")
            length = self.store.roads[agent.road].length
            agent.move(min(budget, length - agent.progress), self.store.nodes, self.store.roads, blocked)
            return
        if not hospital_ready:
            self.block(agent, signature, f"{hospital.hospital_id} cannot accept all assigned victims.")
            return
        if affected_road or agent.deferred_closure or agent.state == "blocked":
            if agent.state == "blocked" and agent.retry == signature:
                return
            closure = affected_road or agent.deferred_closure
            problem = f"Road {closure} closed." if closure else "Road access or hospital availability changed."
            agent.deferred_closure = None
            self.replan(agent, blocked, signature, problem)
            return
        if agent.state == "dispatched" or (agent.state == "picking_up" and agent.leg.goal.kind == "hospital"):
            self.transition_to_leg(agent)
        elif agent.state == "picking_up":
            self.pickup(agent, signature)
        elif agent.state == "admitting":
            self.admit(agent, signature)
        else:
            agent.move(budget, self.store.nodes, self.store.roads, blocked)
            if not agent.road:
                target = agent.leg.goal
                if target.kind == "hospital":
                    agent.transition("admitting", "Verify admission", f"Reached {target.id} with {len(agent.onboard)} onboard.")
                    self.log(f"{agent.id} reached hospital {target.id}.")
                else:
                    agent.transition("picking_up", "Verify pickup", f"Reached {target.id} with {agent.capacity - len(agent.onboard)} seats free.")

    def block(self, agent, signature, reason):
        agent.was_blocked = True
        if agent.state != "blocked" or agent.retry != signature:
            agent.transition("blocked", "Wait safely", reason)
            self.log(f"{agent.id} blocked at {agent.node}. {reason}", "warning")
        agent.retry = signature

    def replan(self, agent, blocked, signature, reason):
        if agent.state != "blocked":
            self.log(f"{agent.id} route blocked. {reason}", "warning")
        graph = SearchGraph(self.store.city.graph, set(self.store.roads) - blocked)
        origin = Stop(kind="origin", id=agent.id, node_id=agent.node)
        candidate = trace_mission(graph, (origin, *(leg.goal for leg in agent.legs)), self.algorithm)
        if candidate.failure:
            self.block(agent, signature, f"Replanning failed. {candidate.failure}")
            return
        agent.legs = deque(candidate.legs)
        agent.edge = 0
        agent.retry = None
        state = "moving_to_victim"
        if agent.leg.goal.kind == "hospital":
            self.transition_to_leg(agent)
            state = "transporting"
        agent.transition(state, "Replan remaining route", f"Open-road replacement from {agent.node}. {reason}")
        self.log(f"{agent.id} replanning succeeded from {agent.node}.", "success")

    def pickup(self, agent, signature):
        scenario = self.store.active()
        target = agent.leg.goal.id
        victim = next((item for item in scenario.victims if item.id == target), None)
        if not victim or victim.status != "waiting" or target not in agent.mission.victim_ids or len(agent.onboard) >= agent.capacity:
            self.block(agent, signature, f"Cannot pick up {target}. Victim or seat unavailable.")
            return
        agent.onboard.append(target)
        agent.advance_leg()
        victims = tuple(item.model_copy(update={"status": "onboard", "ambulance_id": agent.id})
                        if item.id == target else item for item in scenario.victims)
        self.store.publish(scenario.model_copy(update={"victims": victims}),
                           self.event(f"{agent.id} picked up victim {target}.", "success"))
        if agent.leg.goal.kind == "hospital":
            agent.transition("picking_up", "Pick up victim", f"{target} is onboard. Hospital transport is next.")
        else:
            agent.transition("moving_to_victim", "Pick up victim", f"{target} is onboard. Continue to {agent.leg.goal.id}.")

    def admit(self, agent, signature):
        scenario = self.store.active()
        target = agent.mission.hospital_id
        hospital = next(site for site in scenario.hospitals if site.hospital_id == target)
        count = len(agent.onboard)
        passengers = {victim.id for victim in scenario.victims if victim.ambulance_id == agent.id
                      and victim.status in ("onboard", "transporting")}
        if not count or passengers != set(agent.onboard) or not hospital.accepts_rescues or hospital.status == "closed" or hospital.available_capacity < count:
            self.block(agent, signature, f"{target} admission failed. Passengers remain onboard.")
            return
        beds = hospital.available_capacity - count
        hospitals = tuple(site.model_copy(update={"available_capacity": beds, "accepts_rescues": beds > 0})
                          if site.hospital_id == target else site for site in scenario.hospitals)
        victims = tuple(item.model_copy(update={"status": "rescued", "hospital_id": target})
                        if item.id in passengers else item for item in scenario.victims)
        agent.admitted = tuple(agent.onboard)
        agent.onboard.clear()
        agent.advance_leg()
        agent.transition("completed", "Admit victims", f"{count} victims admitted at {target}. Ambulance available here for the next wave.")
        self.cumulative_completed += 1
        point = AdmissionPoint(simulation_seconds=self.elapsed_ticks / 10,
                               admitted=sum(victim.status == "rescued" for victim in victims))
        if self.admission_timeline[-1].simulation_seconds == point.simulation_seconds:
            self.admission_timeline[-1] = point
        else:
            self.admission_timeline.append(point)
        self.store.publish(scenario.model_copy(update={
            "victims": victims, "hospitals": hospitals,
            "available_vehicle_ids": tuple(sorted((*scenario.available_vehicle_ids, agent.id))),
            "vehicle_road_nodes": {**scenario.vehicle_road_nodes, agent.id: agent.node},
        }), *(self.event(f"Victim {key} admitted at {target}.", "success") for key in agent.admitted),
            self.event(f"{agent.id} mission completed.", "success"))
