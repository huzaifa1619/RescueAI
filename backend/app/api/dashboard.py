from fastapi import APIRouter, Request

from app.models.dashboard import Dashboard

router = APIRouter(prefix="/api/dashboard", tags=["Operational dashboard"])


@router.get("")
def current(request: Request) -> Dashboard:
    return request.app.state.dashboard.current()
