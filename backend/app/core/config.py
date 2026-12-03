import os

from pydantic import BaseModel


class Settings(BaseModel):
    name: str = "RescueAI Backend"
    version: str = "0.1.0"
    module: str = "00"
    frontend_origins: tuple[str, ...] = (
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    )


def load_settings() -> Settings:
    origins = os.getenv("RESCUEAI_FRONTEND_ORIGINS")
    if origins is None:
        return Settings()

    return Settings(
        frontend_origins=tuple(origin.strip() for origin in origins.split(",") if origin.strip())
    )
