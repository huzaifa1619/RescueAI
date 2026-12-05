from datetime import datetime
from typing import Literal

from pydantic import Field

from app.models.city import CityModel
from app.models.reasoning import ReasonRequest

Algorithm = Literal["bfs", "ucs", "astar"]
Lifecycle = Literal["no_accepted_allocation", "ready", "generated", "accepted", "invalidated", "partial", "failed"]


class RoutingRequest(ReasonRequest):
    allocation_id: str = Field(min_length=1)


class SolveRequest(RoutingRequest):
    algorithm: Algorithm = "astar"


class PlanRequest(RoutingRequest):
    plan_id: str = Field(min_length=1)


class Stop(CityModel):
    kind: Literal["origin", "pickup", "hospital"]
    id: str
    node_id: str


class SearchStep(CityModel):
    node_id: str
    g: float
    h: float
    f: float


class Leg(CityModel):
    start: Stop
    goal: Stop
    node_ids: tuple[str, ...]
    road_ids: tuple[str, ...]
    expanded: tuple[str, ...]
    steps: tuple[SearchStep, ...]
    cost: float | None
    edge_count: int
    duration_ms: float


class Mission(CityModel):
    ambulance_id: str
    victim_ids: tuple[str, ...]
    hospital_id: str
    stops: tuple[Stop, ...]
    legs: tuple[Leg, ...]
    node_ids: tuple[str, ...]
    road_ids: tuple[str, ...]
    edge_count: int
    cost: float | None
    failure: str | None = None


class Metrics(CityModel):
    successful: int
    unsuccessful: int
    cost: float
    edge_count: int
    expanded: int
    duration_ms: float


class RoutePlan(CityModel):
    id: str
    scenario_id: str
    revision: int
    allocation_id: str
    algorithm: Algorithm
    created_at: datetime
    accepted_at: datetime | None = None
    status: Literal["complete", "partial", "failed"]
    missions: tuple[Mission, ...]
    metrics: Metrics


class RoutingState(CityModel):
    scenario_id: str | None
    revision: int
    allocation_id: str | None = None
    status: Lifecycle
    plan: RoutePlan | None = None


class ComparisonRun(CityModel):
    algorithm: Algorithm
    metrics: Metrics


class Comparison(CityModel):
    scenario_id: str
    revision: int
    allocation_id: str
    ordered_stops: tuple[tuple[Stop, ...], ...]
    runs: tuple[ComparisonRun, ...]
