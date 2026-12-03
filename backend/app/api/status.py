from fastapi import APIRouter, Request

from app.core.config import Settings
from app.models.status import ApplicationInfo, HealthStatus

router = APIRouter()


def application_info(settings: Settings) -> ApplicationInfo:
    return ApplicationInfo(
        service=settings.name,
        version=settings.version,
        module=settings.module,
    )


@router.get("/", response_model=ApplicationInfo, tags=["System"])
def root(request: Request) -> ApplicationInfo:
    return application_info(request.app.state.settings)


@router.get("/api/health", response_model=HealthStatus, tags=["System"])
def health(request: Request) -> HealthStatus:
    info = application_info(request.app.state.settings)
    return HealthStatus(**info.model_dump())
