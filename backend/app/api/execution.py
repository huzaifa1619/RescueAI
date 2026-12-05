from fastapi import APIRouter, Request

from app.models.execution import ExecutionState, ResetRequest, SpeedRequest, StartRequest

router = APIRouter(prefix="/api/ai/execution", tags=["Rescue execution"])


@router.get("")
def current(request: Request) -> ExecutionState:
    return request.app.state.execution.current()


@router.post("/start")
def start(spec: StartRequest, request: Request) -> ExecutionState:
    return request.app.state.execution.start(spec)


@router.post("/pause")
def pause(request: Request) -> ExecutionState:
    return request.app.state.execution.pause()


@router.post("/resume")
def resume(request: Request) -> ExecutionState:
    return request.app.state.execution.resume()


@router.post("/step")
def step(request: Request) -> ExecutionState:
    return request.app.state.execution.step()


@router.post("/speed")
def speed(spec: SpeedRequest, request: Request) -> ExecutionState:
    return request.app.state.execution.set_speed(spec.speed)


@router.post("/reset")
def reset(spec: ResetRequest, request: Request) -> ExecutionState:
    return request.app.state.execution.reset(confirmed=spec.confirmed)


@router.post("/next-wave")
def next_wave(request: Request) -> ExecutionState:
    return request.app.state.execution.next_wave()
