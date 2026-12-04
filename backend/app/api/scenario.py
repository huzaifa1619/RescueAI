from fastapi import APIRouter, Request

from app.models.scenario import RoadAccessibility, ScenarioConfig, ScenarioSnapshot, VictimPlacement

router = APIRouter(prefix="/api/scenario", tags=["Scenario"])


@router.get("")
def read_scenario(request: Request) -> ScenarioSnapshot:
    return request.app.state.scenarios.read()


@router.post("/generate")
def generate(config: ScenarioConfig, request: Request) -> ScenarioSnapshot:
    return request.app.state.scenarios.generate(config)


@router.post("/reset")
def reset(request: Request) -> ScenarioSnapshot:
    return request.app.state.scenarios.reset()


@router.patch("/roads/{road_id}")
def change_road(road_id: str, accessibility: RoadAccessibility, request: Request) -> ScenarioSnapshot:
    return request.app.state.scenarios.change_road(road_id, accessibility.blocked)


@router.post("/victims")
def add_victim(placement: VictimPlacement, request: Request) -> ScenarioSnapshot:
    return request.app.state.scenarios.add_victim(placement)


@router.delete("/victims/{victim_id}")
def remove_victim(victim_id: str, request: Request) -> ScenarioSnapshot:
    return request.app.state.scenarios.remove_victim(victim_id)
