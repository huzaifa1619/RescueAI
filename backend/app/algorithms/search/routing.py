from collections import deque
from dataclasses import dataclass
from heapq import heappop, heappush
from math import hypot
from time import perf_counter

from app.models.city import Point, RoadGraph
from app.models.routing import Algorithm, Leg, SearchStep, Stop


@dataclass(frozen=True)
class Arc:
    node_id: str
    road_id: str
    cost: float


class SearchGraph:
    def __init__(self, graph: RoadGraph, accessible: set[str]):
        self.points = {node.id: node.location for node in graph.nodes}
        self.adjacency: dict[str, list[Arc]] = {key: [] for key in self.points}
        scales = []
        for road in graph.roads:
            if road.blocked or road.id not in accessible:
                continue
            self.adjacency[road.source].append(Arc(road.destination, road.id, road.travel_cost))
            self.adjacency[road.destination].append(Arc(road.source, road.id, road.travel_cost))
            length = self.distance(self.points[road.source], self.points[road.destination])
            if length > 0:
                scales.append(road.travel_cost / length)

        for arcs in self.adjacency.values():
            arcs.sort(key=lambda arc: (arc.node_id, arc.road_id))
        self.scale = min(scales, default=0.0)

    @staticmethod
    def distance(a: Point, b: Point) -> float:
        return hypot(a.x - b.x, a.y - b.y)

    def heuristic(self, start: str, goal: str) -> float:
        return self.scale * self.distance(self.points[start], self.points[goal])


def breadth_first(graph: SearchGraph, start: str, goal: str):
    frontier = deque([start])
    parents = {start: None}
    expanded = []
    while frontier:
        current = frontier.popleft()
        expanded.append(current)
        if current == goal:
            break
        for arc in graph.adjacency[current]:
            if arc.node_id not in parents:
                parents[arc.node_id] = (current, arc)
                frontier.append(arc.node_id)
    return parents, expanded, ()


def weighted_search(graph: SearchGraph, start: str, goal: str, algorithm: Algorithm):
    def estimate(node: str) -> float:
        return graph.heuristic(node, goal) if algorithm == "astar" else 0.0

    frontier = [(estimate(start), 0.0, start)]
    best = {start: 0.0}
    parents = {start: None}
    expanded = []
    steps = []
    while frontier:
        _, cost, current = heappop(frontier)
        if cost != best[current]:
            continue
        expanded.append(current)
        if len(steps) < 12:
            h = estimate(current)
            steps.append(SearchStep(node_id=current, g=cost, h=h, f=cost + h))
        if current == goal:
            break
        for arc in graph.adjacency[current]:
            candidate = cost + arc.cost
            if candidate < best.get(arc.node_id, float("inf")):
                best[arc.node_id] = candidate
                parents[arc.node_id] = (current, arc)
                heappush(frontier, (candidate + estimate(arc.node_id), candidate, arc.node_id))
    return parents, expanded, tuple(steps)


def search(graph: SearchGraph, start: Stop, goal: Stop, algorithm: Algorithm) -> Leg:
    source, target = start.node_id, goal.node_id
    for stop in (start, goal):
        if stop.node_id not in graph.points:
            raise ValueError(f"{stop.id} has an invalid road-access node ({stop.node_id}).")
    before = perf_counter()
    parents, expanded, steps = (
        breadth_first(graph, source, target) if algorithm == "bfs"
        else weighted_search(graph, source, target, algorithm)
    )
    nodes, arcs = [], []
    if expanded[-1] == target:
        current = target
        nodes.append(current)
        while parents[current] is not None:
            current, arc = parents[current]
            nodes.append(current)
            arcs.append(arc)

    return Leg(start=start, goal=goal, node_ids=tuple(reversed(nodes)),
               road_ids=tuple(arc.road_id for arc in reversed(arcs)), expanded=tuple(expanded), steps=steps,
               edge_count=len(arcs), cost=sum(arc.cost for arc in reversed(arcs)) if nodes else None,
               duration_ms=(perf_counter() - before) * 1000)
