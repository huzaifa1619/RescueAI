import os

from pydantic import BaseModel, Field


class Settings(BaseModel):
    name: str = "RescueAI Backend"
    version: str = "0.1.0"
    module: str = "00"
    reasoning_max_passes: int = Field(default=32, ge=1)
    frontend_origins: tuple[str, ...] = (
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    )


def load_settings() -> Settings:
    origins = os.getenv("RESCUEAI_FRONTEND_ORIGINS")
    max_passes = os.getenv("RESCUEAI_REASONING_MAX_PASSES")
    overrides = {}
    if origins is not None:
        overrides["frontend_origins"] = tuple(origin.strip() for origin in origins.split(",") if origin.strip())
    if max_passes is not None:
        overrides["reasoning_max_passes"] = max_passes
    return Settings(**overrides)
