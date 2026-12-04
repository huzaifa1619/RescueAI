from typing import Literal

from pydantic import Field

from app.ai.facts import Fact, InferredFact, RuleExecution
from app.ai.semantic_network import SemanticNetwork
from app.models.city import CityModel
from app.models.scenario import Severity

Priority = Literal["P1", "P2", "P3", "P4"]
RunStatus = Literal["complete", "limit_reached"]


class ReasonRequest(CityModel):
    scenario_id: str = Field(min_length=1)
    revision: int = Field(ge=0)


class VictimPriority(CityModel):
    id: str
    severity: Severity
    priority: Priority
    environmental_danger: bool
    accessibility_warning: str | None
    rule_ids: tuple[str, ...]
    explanation: str


class HospitalEligibility(CityModel):
    id: str
    status: Literal["operational", "limited", "closed"]
    eligibility: Literal["eligible", "eligible_limited", "ineligible"]
    available_capacity: int
    configured_capacity: int
    damage: str | None
    accessibility_warning: str | None
    rule_ids: tuple[str, ...]
    explanation: str


class VehicleEligibility(CityModel):
    id: str
    available: bool
    capacity: int
    dispatch_eligible: bool
    warning: str | None
    rule_ids: tuple[str, ...]


class AccessibilityWarning(CityModel):
    id: str
    explanation: str
    rule_ids: tuple[str, ...]


class ReasoningResult(CityModel):
    scenario_id: str
    revision: int
    status: RunStatus
    passes: int
    duration_ms: float
    observed: tuple[Fact, ...]
    inferred: tuple[InferredFact, ...]
    trace: tuple[RuleExecution, ...]
    network: SemanticNetwork
    victims: tuple[VictimPriority, ...] = ()
    hospitals: tuple[HospitalEligibility, ...] = ()
    vehicles: tuple[VehicleEligibility, ...] = ()
    warnings: tuple[AccessibilityWarning, ...] = ()


class ReasoningState(CityModel):
    scenario_id: str | None
    revision: int
    status: Literal["no_scenario", "required", "complete", "limit_reached"]
    result: ReasoningResult | None = None
    observed: tuple[Fact, ...] = ()
