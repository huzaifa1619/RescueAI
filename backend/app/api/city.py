from fastapi import APIRouter

from app.models.city import City, Hospital, RescueStation, RescueVehicle, RoadGraph
from app.services.city import get_city

router = APIRouter(prefix="/api/city", tags=["City"])


@router.get("")
def city() -> City:
    return get_city()


@router.get("/graph")
def graph() -> RoadGraph:
    return get_city().graph


@router.get("/hospitals")
def hospitals() -> tuple[Hospital, ...]:
    return get_city().hospitals


@router.get("/rescue-stations")
def rescue_stations() -> tuple[RescueStation, ...]:
    return get_city().rescue_stations


@router.get("/rescue-vehicles")
def rescue_vehicles() -> tuple[RescueVehicle, ...]:
    return get_city().rescue_vehicles
