from asyncio import CancelledError, create_task, sleep
from contextlib import asynccontextmanager, suppress

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.ai.reasoning_service import ReasoningService
from app.api.allocation import router as allocation_router
from app.api.city import router as city_router
from app.api.dashboard import router as dashboard_router
from app.api.execution import router as execution_router
from app.api.reasoning import router as reasoning_router
from app.api.routing import router as routing_router
from app.api.scenario import router as scenario_router
from app.api.status import router
from app.core.config import load_settings
from app.services.allocation import AllocationService
from app.services.dashboard import DashboardService
from app.services.execution import TICK_SECONDS, ExecutionService
from app.services.routing import RoutingService
from app.services.scenario import ScenarioError, ScenarioStore


@asynccontextmanager
async def lifespan(application: FastAPI):
    async def run_execution():
        while True:
            await sleep(TICK_SECONDS)
            application.state.execution.tick()

    task = create_task(run_execution())
    try:
        yield
    finally:
        task.cancel()
        with suppress(CancelledError):
            await task


def create_app() -> FastAPI:
    settings = load_settings()
    application = FastAPI(title=settings.name, version=settings.version, lifespan=lifespan)
    application.state.settings = settings
    application.state.scenarios = ScenarioStore()
    application.state.reasoning = ReasoningService(application.state.scenarios, settings.reasoning_max_passes)
    application.state.allocation = AllocationService(application.state.scenarios, application.state.reasoning)
    application.state.routing = RoutingService(application.state.scenarios, application.state.allocation)
    application.state.execution = ExecutionService(
        application.state.scenarios, application.state.allocation, application.state.routing,
    )
    application.state.dashboard = DashboardService(
        application.state.scenarios, application.state.reasoning, application.state.allocation,
        application.state.routing, application.state.execution,
    )
    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.frontend_origins,
        allow_methods=["GET", "POST", "PATCH", "DELETE"],
        allow_headers=["Content-Type"],
    )
    application.include_router(router)
    application.include_router(city_router)
    application.include_router(scenario_router)
    application.include_router(reasoning_router)
    application.include_router(allocation_router)
    application.include_router(routing_router)
    application.include_router(execution_router)
    application.include_router(dashboard_router)
    application.add_exception_handler(ScenarioError, scenario_error)
    return application


async def scenario_error(_request: Request, error: ScenarioError) -> JSONResponse:
    return JSONResponse(status_code=error.status, content={"detail": str(error)})


app = create_app()
