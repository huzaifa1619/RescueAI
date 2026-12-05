from fastapi import APIRouter, Request

from app.algorithms.csp.rescue import CONSTRAINTS
from app.models.allocation import (
    AllocationState, Comparison, ConstraintDefinition, PlanRequest, PlanTrace, SearchRequest, SolveRequest,
)

router = APIRouter(prefix="/api/ai/allocation", tags=["Resource allocation"])


@router.get("")
def current(request: Request) -> AllocationState:
    return request.app.state.allocation.current()


@router.post("/solve")
def solve(spec: SolveRequest, request: Request) -> AllocationState:
    return request.app.state.allocation.solve(spec)


@router.post("/compare")
def compare(spec: SearchRequest, request: Request) -> Comparison:
    return request.app.state.allocation.compare(spec)


@router.get("/constraints")
def constraints() -> tuple[ConstraintDefinition, ...]:
    return CONSTRAINTS


@router.get("/trace")
def trace(request: Request) -> PlanTrace:
    return request.app.state.allocation.trace()


@router.post("/accept")
def accept(spec: PlanRequest, request: Request) -> AllocationState:
    return request.app.state.allocation.accept(spec)


@router.post("/clear")
def clear(spec: PlanRequest, request: Request) -> AllocationState:
    return request.app.state.allocation.clear(spec)
