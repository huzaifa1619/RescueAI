from datetime import datetime
from typing import Any, Literal

from pydantic import Field

from app.models.city import CityModel
from app.models.reasoning import Priority, ReasonRequest
from app.models.scenario import Severity

Mode = Literal["standard", "mrv", "mrv_degree"]
SearchStatus = Literal["optimal", "limit_reached", "no_assignable"]
Objective = tuple[int, int, int, int]


class SearchRequest(ReasonRequest):
    node_limit: int = Field(default=3000, ge=1, le=20000)
    trace_limit: int = Field(default=240, ge=0, le=1000)


class SolveRequest(SearchRequest):
    mode: Mode = "mrv_degree"


class PlanRequest(ReasonRequest):
    plan_id: str = Field(min_length=1)


class Assignment(CityModel):
    victim_id: str
    severity: Severity
    priority: Priority
    ambulance_id: str
    hospital_id: str
    victim_node: str
    ambulance_node: str
    hospital_node: str
    checks: tuple[str, ...]
    explanation: str


class Unassigned(CityModel):
    victim_id: str
    severity: Severity
    priority: Priority
    reason: str


class VehicleAllocation(CityModel):
    id: str
    available: bool
    capacity: int
    road_node: str
    victim_ids: tuple[str, ...]
    hospital_id: str | None


class HospitalAllocation(CityModel):
    id: str
    status: Literal["operational", "limited", "closed"]
    eligibility: Literal["eligible", "eligible_limited", "ineligible"]
    configured_capacity: int
    available_capacity: int
    planned_arrivals: int
    projected_remaining: int
    road_node: str
    ambulance_ids: tuple[str, ...]
    victim_ids: tuple[str, ...]


class ConstraintDefinition(CityModel):
    id: str
    name: str
    kind: str
    description: str
    example: str


class Validation(CityModel):
    id: str
    ok: bool
    message: str


class Utilization(CityModel):
    planned_seats: int
    available_seats: int
    planned_beds: int
    effective_eligible_beds: int


class SearchSummary(CityModel):
    mode: Mode
    status: SearchStatus
    objective: Objective
    duration_ms: float
    metrics: dict[str, int | float]
    assigned_count: int
    unassigned_count: int


class RescuePlan(SearchSummary):
    id: str
    scenario_id: str
    revision: int
    reasoning_revision: int
    created_at: datetime
    accepted_at: datetime | None = None
    assignments: tuple[Assignment, ...]
    unassigned: tuple[Unassigned, ...]
    vehicles: tuple[VehicleAllocation, ...]
    hospitals: tuple[HospitalAllocation, ...]
    utilization: Utilization
    validation: tuple[Validation, ...]
    domains: tuple[dict[str, Any], ...]
    trace: tuple[dict[str, Any], ...]
    trace_truncated: bool


class AllocationState(CityModel):
    scenario_id: str | None
    revision: int
    status: Literal["no_scenario", "required", "proposed", "accepted", "invalidated"]
    reasoning_ready: bool
    plan: RescuePlan | None = None


class Comparison(CityModel):
    scenario_id: str
    revision: int
    node_limit: int
    runs: tuple[SearchSummary, ...]


class PlanTrace(CityModel):
    plan_id: str
    scenario_id: str
    revision: int
    trace: tuple[dict[str, Any], ...]
    trace_truncated: bool
