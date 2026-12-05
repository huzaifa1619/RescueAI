from datetime import UTC, datetime
from math import hypot
from random import Random
from secrets import randbits
from threading import Lock
from uuid import uuid4

import networkx as nx

from app.models.city import City, Point, Road
from app.models.scenario import (
    BuildingImpact, DisasterZone, EnvironmentEvent, HospitalAvailability, OperationalGraph,
    Scenario, ScenarioConfig, ScenarioSnapshot, Victim, VictimPlacement,
)
from app.services.city import build_road_graph, get_city

LEVELS = ("low", "medium", "high")
SEVERITIES = ("critical", "moderate", "minor")


class ScenarioError(ValueError):
    def __init__(self, message: str, status: int = 422):
        super().__init__(message)
        self.status = status


def distance(a: Point, b: Point) -> float:
    return hypot(a.x - b.x, a.y - b.y)


def segment(location: Point, a: Point, b: Point) -> tuple[float, float]:
    dx, dy = b.x - a.x, b.y - a.y
    fraction = max(0, min(1, ((location.x - a.x) * dx + (location.y - a.y) * dy) / (dx * dx + dy * dy)))
    return hypot(location.x - a.x - fraction * dx, location.y - a.y - fraction * dy), fraction


class ScenarioStore:
    def __init__(self):
        self.city: City = get_city()
        self.nodes = {node.id: node.location for node in self.city.graph.nodes}
        self.roads = {road.id: road for road in self.city.graph.roads}
        self.base_graph = nx.freeze(build_road_graph())
        self.bounds = (
            min(point.x for point in self.nodes.values()), max(point.x for point in self.nodes.values()),
            min(point.y for point in self.nodes.values()), max(point.y for point in self.nodes.values()),
        )
        self.lock = Lock()
        self.base_hospitals = self.hospital_availability(ScenarioConfig())
        self.snapshot = ScenarioSnapshot(hospitals=self.base_hospitals)
        self.allocation_plan_id: str | None = None
        self.routing_plan_id: str | None = None
        self.execution_active = False
        self.next_victim = 1

    def ensure_editable(self):
        if self.execution_active:
            raise ScenarioError("Reset the rescue execution before replacing the scenario or editing victims.", 409)

    def ensure_planning(self):
        with self.lock:
            if self.execution_active:
                raise ScenarioError("Finish or reset the active rescue wave before changing plans.", 409)

    def append_events(self, events: tuple[EnvironmentEvent, ...]):
        self.snapshot = self.snapshot.model_copy(update={"events": (*reversed(events), *self.snapshot.events)})

    def read(self) -> ScenarioSnapshot:
        with self.lock:
            return self.snapshot

    def operational_graph(self, blocked: tuple[str, ...]) -> OperationalGraph:
        graph = self.base_graph.copy()
        graph.remove_edges_from((self.roads[key].source, self.roads[key].destination) for key in blocked)
        components = sorted((tuple(sorted(group)) for group in nx.connected_components(graph)),
                            key=lambda group: (-len(group), group))
        return OperationalGraph(
            accessible_road_ids=tuple(key for key in self.roads if key not in blocked),
            components=tuple(components),
        )

    def publish(self, scenario: Scenario | None, *events: EnvironmentEvent, dispatch: bool = False) -> ScenarioSnapshot:
        if dispatch:
            self.allocation_plan_id = None
            self.routing_plan_id = None
            events = (*events, self.event("Accepted plans handed off to the active rescue wave.", "success",
                                          category="Rescue Execution"))
        if self.allocation_plan_id is not None:
            events = (*events, self.event("Rescue plan invalidated by a scenario change.", "warning",
                                          category="CSP Allocation"))
            self.allocation_plan_id = None
        events = self.invalidate_routing(events, "a scenario change")
        self.snapshot = ScenarioSnapshot(
            revision=self.snapshot.revision + 1,
            scenario=scenario, events=(*reversed(events), *self.snapshot.events),
            hospitals=scenario.hospitals if scenario else self.base_hospitals,
        )
        return self.snapshot

    def record_reasoning(self, revision: int, events: tuple[EnvironmentEvent, ...]) -> bool:
        with self.lock:
            if self.snapshot.revision != revision or self.snapshot.scenario is None:
                return False
            self.snapshot = self.snapshot.model_copy(update={
                "events": (*reversed(events), *self.snapshot.events),
            })
            return True

    def record_allocation(self, revision: int, plan_id: str | None, events: tuple[EnvironmentEvent, ...]) -> bool:
        with self.lock:
            if self.execution_active or self.snapshot.revision != revision or self.snapshot.scenario is None:
                return False
            if self.allocation_plan_id != plan_id:
                events = self.invalidate_routing(events, "a rescue allocation change")
                self.allocation_plan_id = plan_id
            self.snapshot = self.snapshot.model_copy(update={
                "events": (*reversed(events), *self.snapshot.events),
            })
            return True

    def invalidate_routing(self, events: tuple[EnvironmentEvent, ...], reason: str) -> tuple[EnvironmentEvent, ...]:
        if self.routing_plan_id is None:
            return events
        self.routing_plan_id = None
        return (*events, self.event(f"Rescue routes invalidated by {reason}.", "warning", category="Route Optimization"))

    def record_routing(self, revision: int, allocation_id: str, plan_id: str | None,
                       events: tuple[EnvironmentEvent, ...]) -> bool:
        with self.lock:
            if self.execution_active or self.snapshot.revision != revision or self.allocation_plan_id != allocation_id:
                return False
            self.routing_plan_id = plan_id
            self.snapshot = self.snapshot.model_copy(update={"events": (*reversed(events), *self.snapshot.events)})
            return True

    def active(self) -> Scenario:
        if self.snapshot.scenario is None:
            raise ScenarioError("Generate a disaster before editing the environment.", 409)
        return self.snapshot.scenario

    def hospital_availability(
        self, config: ScenarioConfig, impacts: tuple[BuildingImpact, ...] = (),
    ) -> tuple[HospitalAvailability, ...]:
        sites = {site.id: site for site in self.city.hospitals}
        for site_id, count in config.hospital_capacity.items():
            if site_id not in sites:
                raise ScenarioError(f"Unknown hospital {site_id}.")
            if not 0 <= count <= sites[site_id].total_capacity:
                raise ScenarioError(f"Available beds for {site_id} must be between 0 and {sites[site_id].total_capacity}.")
        levels = {impact.building_id: impact.level for impact in impacts}
        availability = []
        for site in self.city.hospitals:
            configured = config.hospital_capacity.get(site.id, site.available_capacity)
            level = levels.get(site.building_id)
            if level and (config.disaster == "fire" or level == "high"):
                status, effective = "closed", 0
            elif level:
                status = "limited"
                effective = configured // 2 if level == "medium" else configured * 3 // 4
            else:
                status, effective = "operational", configured
            availability.append(HospitalAvailability(
                hospital_id=site.id, configured_capacity=configured, available_capacity=effective,
                status=status, accepts_rescues=effective > 0 and status != "closed",
            ))
        return tuple(availability)

    def road_distance(self, road: Road, location: Point) -> float:
        return segment(location, self.nodes[road.source], self.nodes[road.destination])[0]

    def contains_building(self, point: Point) -> bool:
        return any(
            abs(point.x - building.location.x) <= building.width / 2 and
            abs(point.y - building.location.y) <= building.depth / 2
            for building in self.city.buildings
        )

    def validate_placement(self, point: Point) -> str:
        left, right, top, bottom = self.bounds
        if not (left <= point.x <= right and top <= point.y <= bottom):
            raise ScenarioError("Place the victim inside the city boundary.")
        if self.contains_building(point):
            raise ScenarioError("Place the victim outdoors, clear of building footprints.")
        road = min(self.roads.values(), key=lambda edge: self.road_distance(edge, point))
        separation, fraction = segment(point, self.nodes[road.source], self.nodes[road.destination])
        if separation > road.width / 2 + 4:
            raise ScenarioError("Place the victim on a street or close to its sidewalk.")
        return road.source if fraction <= 0.5 else road.destination

    def victim_position(self, road: Road, fraction: float, offset: float) -> Point:
        a, b = self.nodes[road.source], self.nodes[road.destination]
        dx, dy = b.x - a.x, b.y - a.y
        x = a.x + dx * fraction - dy / road.length * offset
        y = a.y + dy * fraction + dx / road.length * offset
        left, right, top, bottom = self.bounds
        return Point(x=round(max(left + 1, min(right - 1, x)), 2),
                     y=round(max(top + 1, min(bottom - 1, y)), 2))

    def generate(self, config: ScenarioConfig) -> ScenarioSnapshot:
        seed = config.seed if config.seed is not None else randbits(32)
        random = Random(seed)
        level = LEVELS.index(config.intensity)
        now = datetime.now(UTC)
        central = [item for item in self.city.buildings if 52 < item.location.x < 248 and 52 < item.location.y < 242]
        center = random.choice(central).location
        nearest = sorted(self.city.buildings, key=lambda item: distance(item.location, center))
        count = {"earthquake": (5, 10, 16), "flood": (5, 9, 14), "fire": (3, 6, 10)}[config.disaster][level]
        buildings = nearest[:count]
        radius = {"earthquake": (39, 57, 76), "flood": (37, 54, 72), "fire": (27, 40, 52)}[config.disaster][level]
        zones = [DisasterZone(id="Z01", location=center, radius=radius, level=config.intensity)]
        if level == 2:
            zones.append(DisasterZone(id="Z02", location=buildings[-1].location, radius=radius * 0.48,
                                      level=config.intensity))
        effects = tuple(
            BuildingImpact(building_id=item.id, level=LEVELS[max(0, level - (index > count * 0.58))])
            for index, item in enumerate(buildings)
        )
        capacities = self.hospital_availability(config, effects)
        nearby = sorted(self.roads.values(), key=lambda road: (self.road_distance(road, center), road.id))
        blocked = tuple(sorted(road.id for road in nearby[:config.blocked_road_count]))
        flooded = tuple(sorted(road.id for road in nearby if self.road_distance(road, center) < radius * 0.68))
        if config.disaster == "flood":
            flooded = tuple(sorted(set(flooded) | set(blocked)))
        victims = []
        victim_roads = nearby[:max(10, config.victim_count)]
        random.shuffle(victim_roads)
        for index in range(config.victim_count):
            road = victim_roads[index % len(victim_roads)]
            fraction = random.uniform(0.26, 0.74)
            point = self.victim_position(road, fraction, random.choice((-1, 1)) * (road.width / 2 + 1))
            severity = random.choices(SEVERITIES, weights=((12, 35, 53), (28, 45, 27), (52, 34, 14))[level])[0]
            if index == 0 and level > 0:
                severity = "critical"
            zone = min(zones, key=lambda candidate: distance(candidate.location, point))
            building = min(buildings, key=lambda candidate: distance(candidate.location, point))
            victims.append(Victim(
                id=f"VIC-{index + 1:02d}", location=point,
                road_node=self.validate_placement(point),
                building_id=building.id if distance(building.location, point) <= 38 else None,
                zone_id=zone.id if distance(zone.location, point) <= zone.radius else None,
                severity=severity, created_at=now,
            ))
        scenario = Scenario(
            id=uuid4().hex, disaster=config.disaster, intensity=config.intensity, seed=seed, created_at=now,
            affected_buildings=effects, zones=tuple(zones),
            flooded_road_ids=flooded if config.disaster == "flood" else (),
            blocked_road_ids=blocked, victims=tuple(victims),
            available_vehicle_ids=tuple(vehicle.id for vehicle in self.city.rescue_vehicles[:config.vehicle_count]),
            hospitals=capacities, operational_graph=self.operational_graph(blocked),
        )
        message = {
            "earthquake": f"Earthquake impact recorded at {zones[0].id}.",
            "flood": f"Flood zone {zones[0].id} initialized across {len(flooded)} roads.",
            "fire": f"Fire detected in building {buildings[0].id}.",
        }[config.disaster]
        with self.lock:
            self.ensure_editable()
            self.next_victim = len(victims) + 1
            return self.publish(
                scenario,
                self.event(f"{config.disaster.title()} scenario generated (seed {seed}).", "warning"),
                self.event(message, "warning"),
                self.event(f"{len(victims)} waiting victims added · {len(blocked)} roads blocked."),
            )

    @staticmethod
    def event(message, severity="info", *, category="Environment", created_at=None) -> EnvironmentEvent:
        return EnvironmentEvent(id=uuid4().hex, created_at=created_at or datetime.now(UTC),
                                message=message, severity=severity, category=category)

    def reset(self) -> ScenarioSnapshot:
        with self.lock:
            self.ensure_editable()
            if self.snapshot.scenario is None:
                return self.snapshot
            return self.publish(None, self.event("Environment reset. Base city restored.", "success"))

    def change_road(self, road_id: str, blocked: bool) -> ScenarioSnapshot:
        with self.lock:
            if road_id not in self.roads:
                raise ScenarioError(f"Road {road_id} does not exist.", 404)
            scenario = self.active()
            roads = set(scenario.blocked_road_ids)
            if (road_id in roads) == blocked:
                return self.snapshot
            if blocked:
                roads.add(road_id)
            else:
                roads.remove(road_id)
            road_ids = tuple(sorted(roads))
            updated = scenario.model_copy(update={
                "blocked_road_ids": road_ids, "operational_graph": self.operational_graph(road_ids)
            })
            return self.publish(updated, self.event(f"Road {road_id} {'blocked' if blocked else 'reopened'}.",
                                                   "warning" if blocked else "success"))

    def add_victim(self, placement: VictimPlacement) -> ScenarioSnapshot:
        with self.lock:
            self.ensure_editable()
            scenario = self.active()
            if len(scenario.victims) >= 30:
                raise ScenarioError("An active scenario can contain at most 30 victims.", 409)
            node = self.validate_placement(placement.location)
            if any(distance(victim.location, placement.location) < 2 for victim in scenario.victims):
                raise ScenarioError("Place the new victim at least two metres from an existing victim.")
            zone = next((zone.id for zone in scenario.zones if distance(zone.location, placement.location) <= zone.radius), None)
            victim = Victim(**placement.model_dump(), id=f"VIC-{self.next_victim:02d}", road_node=node,
                            zone_id=zone, created_at=datetime.now(UTC))
            self.next_victim += 1
            updated = scenario.model_copy(update={"victims": (*scenario.victims, victim)})
            return self.publish(updated, self.event(f"Victim {victim.id} added · {victim.severity} · {node}.", "warning"))

    def remove_victim(self, victim_id: str) -> ScenarioSnapshot:
        with self.lock:
            self.ensure_editable()
            scenario = self.active()
            if any(victim.id == victim_id and victim.status != "waiting" for victim in scenario.victims):
                raise ScenarioError("Only waiting victims can be removed.", 409)
            victims = tuple(victim for victim in scenario.victims if victim.id != victim_id)
            if len(victims) == len(scenario.victims):
                raise ScenarioError(f"Victim {victim_id} does not exist.", 404)
            return self.publish(scenario.model_copy(update={"victims": victims}),
                                self.event(f"Waiting victim {victim_id} removed."))
