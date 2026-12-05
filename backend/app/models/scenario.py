from datetime import datetime
from typing import Literal

from pydantic import Field

from app.models.city import CityModel, Point

Disaster = Literal["earthquake", "flood", "fire"]
Intensity = Literal["low", "medium", "high"]
Severity = Literal["critical", "moderate", "minor"]


class ScenarioConfig(CityModel):
    disaster: Disaster = "earthquake"
    intensity: Intensity = "medium"
    victim_count: int = Field(default=12, ge=1, le=30)
    blocked_road_count: int = Field(default=8, ge=0, le=20)
    vehicle_count: int = Field(default=5, ge=1, le=5)
    hospital_capacity: dict[str, int] = Field(default_factory=dict)
    seed: int | None = Field(default=None, ge=0, le=2**32 - 1)


class VictimPlacement(CityModel):
    location: Point
    severity: Severity


class Victim(VictimPlacement):
    id: str
    road_node: str
    building_id: str | None = None
    zone_id: str | None = None
    status: Literal["waiting", "onboard", "transporting", "rescued"] = "waiting"
    ambulance_id: str | None = None
    hospital_id: str | None = None
    created_at: datetime


class BuildingImpact(CityModel):
    building_id: str
    level: Intensity


class DisasterZone(CityModel):
    id: str
    location: Point
    radius: float = Field(gt=0)
    level: Intensity


class HospitalAvailability(CityModel):
    hospital_id: str
    configured_capacity: int = Field(ge=0)
    available_capacity: int = Field(ge=0)
    status: Literal["operational", "limited", "closed"]
    accepts_rescues: bool


class RoadAccessibility(CityModel):
    blocked: bool


class OperationalGraph(CityModel):
    accessible_road_ids: tuple[str, ...]
    components: tuple[tuple[str, ...], ...]


class Scenario(CityModel):
    id: str
    disaster: Disaster
    intensity: Intensity
    seed: int
    created_at: datetime
    status: Literal["disaster-active"] = "disaster-active"
    affected_buildings: tuple[BuildingImpact, ...]
    zones: tuple[DisasterZone, ...]
    flooded_road_ids: tuple[str, ...] = ()
    blocked_road_ids: tuple[str, ...]
    victims: tuple[Victim, ...]
    available_vehicle_ids: tuple[str, ...]
    hospitals: tuple[HospitalAvailability, ...]
    operational_graph: OperationalGraph
    vehicle_road_nodes: dict[str, str] = Field(default_factory=dict)


class EnvironmentEvent(CityModel):
    id: str
    created_at: datetime
    message: str
    category: str = "Environment"
    severity: Literal["info", "warning", "success"] = "info"


class ScenarioSnapshot(CityModel):
    revision: int = Field(default=0, ge=0)
    scenario: Scenario | None = None
    events: tuple[EnvironmentEvent, ...] = ()
    hospitals: tuple[HospitalAvailability, ...]
