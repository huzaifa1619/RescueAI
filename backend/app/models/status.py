from typing import Literal

from pydantic import BaseModel


class ApplicationInfo(BaseModel):
    service: str
    version: str
    module: str


class HealthStatus(ApplicationInfo):
    status: Literal["online"] = "online"
