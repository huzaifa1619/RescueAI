from typing import Literal

from app.models.allocation import Mode, SearchStatus
from app.models.city import CityModel
from app.models.execution import AdmissionPoint, AgentStatus, WaveStatus, WaveSummary
from app.models.reasoning import Priority, RunStatus
from app.models.routing import Algorithm, ComparisonRun
from app.models.scenario import Disaster, Intensity

Freshness = Literal["current", "historical", "invalidated"]
HospitalStatus = Literal["operational", "limited", "closed"]


class IncidentSummary(CityModel):
    disaster: Disaster
    intensity: Intensity
    status: str
    affected_buildings: int
    blocked_roads: int
    isolated_areas: int
    operational_hospitals: int
    damaged_hospitals: int


class RescueSummary(CityModel):
    total: int
    waiting: int
    onboard: int
    rescued: int
    success_percent: float
    status: WaveStatus
    wave: int
    active: int
    blocked: int
    completed_this_wave: int
    cumulative_completed: int
    completed_waves: int
    message: str | None


class FleetVehicle(CityModel):
    id: str
    state: AgentStatus
    available: bool
    capacity: int
    onboard: int
    destination: str | None
    stops_done: int
    stops_total: int


class FleetSummary(CityModel):
    total: int
    available: int
    active: int
    blocked: int
    capacity: int
    occupied: int
    vehicles: tuple[FleetVehicle, ...]


class HospitalSummary(CityModel):
    id: str
    name: str
    status: HospitalStatus
    configured: int
    effective: int
    unavailable: int
    admitted: int
    remaining: int


class ResultSummary(CityModel):
    freshness: Freshness
    revision: int
    duration_ms: float


class InferenceSummary(ResultSummary):
    status: RunStatus
    fired: int
    passes: int


class AllocationSummary(ResultSummary):
    phase: Literal["proposed", "accepted", "used"]
    mode: Mode
    status: SearchStatus
    assigned: int
    unassigned: int
    constraints_passed: int
    constraints_total: int


class RoutingSummary(ResultSummary):
    phase: Literal["generated", "accepted", "used", "partial", "failed"]
    algorithm: Algorithm
    routes: int
    cost: float
    expanded: int


class ComparisonSummary(CityModel):
    freshness: Freshness
    revision: int
    missions: int
    runs: tuple[ComparisonRun, ...]


class Dashboard(CityModel):
    scenario_id: str | None
    revision: int
    incident: IncidentSummary | None
    rescue: RescueSummary
    timeline: tuple[AdmissionPoint, ...]
    waves: tuple[WaveSummary, ...]
    priority_status: Literal["no_scenario", "required", "outdated", "incomplete", "current"]
    priority_counts: dict[Priority, int] | None
    fleet: FleetSummary
    hospitals: tuple[HospitalSummary, ...]
    beds_remaining: int
    rules: int
    inference: InferenceSummary | None
    allocation: AllocationSummary | None
    routing: RoutingSummary | None
    comparison: ComparisonSummary | None
