from fastapi import APIRouter, Request

from app.models.routing import Comparison, PlanRequest, RoutingRequest, RoutingState, SolveRequest

router = APIRouter(prefix="/api/ai/routing", tags=["Route optimization"])


@router.get("")
def current(request: Request) -> RoutingState:
    return request.app.state.routing.current()


@router.post("/solve")
def solve(spec: SolveRequest, request: Request) -> RoutingState:
    return request.app.state.routing.solve(spec)


@router.post("/compare")
def compare(spec: RoutingRequest, request: Request) -> Comparison:
    return request.app.state.routing.compare(spec)


@router.post("/accept")
def accept(spec: PlanRequest, request: Request) -> RoutingState:
    return request.app.state.routing.update(spec, accept=True)


@router.post("/clear")
def clear(spec: PlanRequest, request: Request) -> RoutingState:
    return request.app.state.routing.update(spec, accept=False)
