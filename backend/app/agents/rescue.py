from collections import deque
from dataclasses import dataclass, field
from math import atan2, degrees

from app.models.city import Point
from app.models.execution import AgentStatus, Transition
from app.models.routing import Leg, Mission


@dataclass
class AmbulanceAgent:
    mission: Mission
    capacity: int
    heading: float
    node: str
    legs: deque[Leg]
    state: AgentStatus = "dispatched"
    edge: int = 0
    progress: float = 0
    onboard: list[str] = field(default_factory=list)
    admitted: tuple[str, ...] = ()
    completed_nodes: list[str] = field(default_factory=list)
    completed_roads: list[str] = field(default_factory=list)
    transitions: deque[Transition] = field(default_factory=lambda: deque(maxlen=8))
    retry: tuple | None = None
    deferred_closure: str | None = None
    was_blocked: bool = False

    @property
    def id(self):
        return self.mission.ambulance_id

    @property
    def leg(self):
        return self.legs[0] if self.legs else None

    @property
    def road(self):
        leg = self.leg
        return leg.road_ids[self.edge] if leg and self.edge < len(leg.road_ids) else None

    def transition(self, state: AgentStatus, action: str, reason: str):
        self.state = state
        self.transitions.append(Transition(state=state, action=action, reason=reason))

    def move(self, budget, nodes, roads, blocked):
        while self.road and budget > 0:
            road = self.road
            if not self.progress and road in blocked:
                break
            next_node = self.leg.node_ids[self.edge + 1]
            source, destination = nodes[self.node], nodes[next_node]
            self.heading = degrees(atan2(destination.y - source.y, destination.x - source.x)) % 360
            length = roads[road].length
            distance = min(budget, length - self.progress)
            self.progress += distance
            budget -= distance
            if self.progress < length - 1e-8:
                break
            self.completed_roads.append(road)
            self.completed_nodes.append(next_node)
            self.node = next_node
            self.edge += 1
            self.progress = 0

    def position(self, nodes, roads):
        source = nodes[self.node]
        if not self.road:
            return source, None, 0
        goal = nodes[self.leg.node_ids[self.edge + 1]]
        length = roads[self.road].length
        fraction = self.progress / length
        return Point(x=source.x + (goal.x - source.x) * fraction,
                     y=source.y + (goal.y - source.y) * fraction), goal, length - self.progress

    def remaining_path(self):
        nodes = [self.node]
        roads = []
        for index, leg in enumerate(self.legs):
            first = self.edge if index == 0 else 0
            roads.extend(leg.road_ids[first:])
            nodes.extend(leg.node_ids[first + 1:])
        return tuple(nodes), tuple(roads)

    def advance_leg(self):
        self.legs.popleft()
        self.edge = 0
        self.progress = 0
