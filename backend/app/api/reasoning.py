from fastapi import APIRouter, Request

from app.ai.facts import Rule
from app.ai.knowledge_base import RULES
from app.models.reasoning import ReasonRequest, ReasoningResult, ReasoningState

router = APIRouter(prefix="/api/ai", tags=["Symbolic reasoning"])


@router.post("/reason")
def reason(expected: ReasonRequest, request: Request) -> ReasoningResult:
    return request.app.state.reasoning.run(expected)


@router.get("/reasoning")
def reasoning(request: Request) -> ReasoningState:
    return request.app.state.reasoning.current()


@router.get("/rules")
def rules() -> tuple[Rule, ...]:
    return RULES


@router.get("/facts")
def facts(request: Request):
    state = reasoning(request)
    return dict(scenario_id=state.scenario_id, revision=state.revision, status=state.status,
                observed=state.result.observed if state.result else state.observed,
                inferred=state.result.inferred if state.result else ())


@router.get("/semantic-network")
def network(request: Request):
    state = reasoning(request)
    return dict(scenario_id=state.scenario_id, revision=state.revision, status=state.status,
                network=state.result.network if state.result else None)
