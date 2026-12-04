from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.city import router as city_router
from app.api.status import router
from app.core.config import load_settings


def create_app() -> FastAPI:
    settings = load_settings()
    application = FastAPI(title=settings.name, version=settings.version)
    application.state.settings = settings
    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.frontend_origins,
        allow_methods=["GET"],
    )
    application.include_router(router)
    application.include_router(city_router)
    return application


app = create_app()
