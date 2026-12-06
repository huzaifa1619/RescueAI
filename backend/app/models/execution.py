from typing import Literal

from pydantic import Field

from app.models.city import CityModel, Point
from app.models.reasoning import ReasonRequest
from app.models.routing import Stop

AgentStatus = Literal["standby", "dispatched", "moving_to_victim", "picking_up", "transporting", "admitting", "completed", "blocked"]
WaveStatus = Literal["idle", "running", "paused", "blocked", "completed", "next_wave", "exhausted"]
Speed = Literal[0.25, 0.5, 1, 2, 4]


class StartRequest(ReasonRequest):
    route_plan_id: str = Field(min_length=1)


class SpeedRequest(CityModel):
    speed: Speed


class ResetRequest(CityModel):
    confirmed: bool


class Transition(CityModel):
    state: AgentStatus
    action: str
    reason: str


class AdmissionPoint(CityModel):
    simulation_seconds: float
    admitted: int


class WaveSummary(CityModel):
    number: int
    dispatched: int
    assigned: int
    admitted: int
    completed: int
    blocked: int
    duration_seconds: float


class AgentView(CityModel):
    id: str
    state: AgentStatus = "standby"
    node_id: str
    position: Point
    heading: float
    capacity: int
    hospital_id: str | None = None
    target: Stop | None = None
    onboard: tuple[str, ...] = ()
    admitted: tuple[str, ...] = ()
    stops_done: int = 0
    stops_total: int = 0
    completed_road_ids: tuple[str, ...] = ()
    completed_node_ids: tuple[str, ...] = ()
    remaining_road_ids: tuple[str, ...] = ()
    remaining_node_ids: tuple[str, ...] = ()
    remaining_stops: tuple[Stop, ...] = ()
    road_id: str | None = None
    road_open: bool | None = None
    destination: Point | None = None
    remaining_ms: float = 0
    transitions: tuple[Transition, ...] = ()


class ExecutionState(CityModel):
    scenario_id: str | None
    revision: int
    event_id: str | None
    status: WaveStatus
    speed: Speed
    wave: int
    route_plan_id: str | None = None
    total: int
    waiting: int
    onboard: int
    rescued: int
    active: int
    completed: int
    cumulative_completed: int
    blocked: int
    admissions: dict[str, int]
    agents: tuple[AgentView, ...]
    message: str | None = None
