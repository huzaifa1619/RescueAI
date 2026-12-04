from concurrent.futures import ThreadPoolExecutor

import pytest
from httpx import ASGITransport, AsyncClient

from app.main import create_app
from app.models.city import Point
from app.models.scenario import BuildingImpact, ScenarioConfig, VictimPlacement
from app.services.scenario import ScenarioStore


@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.mark.parametrize("disaster", ["earthquake", "flood", "fire"])
@pytest.mark.parametrize("intensity", ["low", "medium", "high"])
def test_generation_is_deterministic_and_respects_counts(disaster, intensity):
    store = ScenarioStore()
    config = ScenarioConfig(disaster=disaster, intensity=intensity, seed=712, victim_count=30,
                            blocked_road_count=20, vehicle_count=3, hospital_capacity={"H01": 12})
    first = store.generate(config).scenario
    second = store.generate(config).scenario
    assert first.id != second.id
    assert first.disaster == disaster and first.intensity == intensity
    assert first.affected_buildings == second.affected_buildings
    assert first.zones == second.zones
    assert first.flooded_road_ids == second.flooded_road_ids
    assert first.blocked_road_ids == second.blocked_road_ids
    assert len(first.blocked_road_ids) == 20
    assert len(first.available_vehicle_ids) == 3
    assert sum(site.configured_capacity for site in first.hospitals) == 92
    assert all(site.available_capacity <= site.configured_capacity for site in first.hospitals)
    assert all(site.accepts_rescues == (site.available_capacity > 0) for site in first.hospitals)
    assert len(first.victims) == len({item.id for item in first.victims}) == 30
    assert len({item.location for item in first.victims}) == 30
    assert len(first.affected_buildings) >= 3
    assert {item.building_id for item in first.affected_buildings} <= {item.id for item in store.city.buildings}
    assert len(first.operational_graph.accessible_road_ids) == 92
    assert not set(first.operational_graph.accessible_road_ids) & set(first.blocked_road_ids)
    assert set().union(*map(set, first.operational_graph.components)) == set(store.nodes)
    for a, b in zip(first.victims, second.victims, strict=True):
        assert a.model_dump(exclude={"created_at"}) == b.model_dump(exclude={"created_at"})
        assert store.validate_placement(a.location) == a.road_node
        assert a.road_node in store.nodes and a.status == "waiting"
    if disaster == "flood":
        assert set(first.blocked_road_ids) <= set(first.flooded_road_ids)
    else:
        assert not first.flooded_road_ids


def test_intensity_expands_damage_and_footprint():
    for disaster in ("earthquake", "flood", "fire"):
        store = ScenarioStore()
        scenarios = [store.generate(ScenarioConfig(disaster=disaster, intensity=level, seed=321)).scenario
                     for level in ("low", "medium", "high")]
        low, medium, high = scenarios
        assert len(low.affected_buildings) < len(medium.affected_buildings) < len(high.affected_buildings)
        assert low.zones[0].radius < medium.zones[0].radius < high.zones[0].radius


def test_atomic_mutations_preserve_original_graph_and_report_isolation():
    store = ScenarioStore()
    store.generate(ScenarioConfig(seed=922, blocked_road_count=0))
    corner = store.city.graph.nodes[0]
    graph = store.city.graph
    with ThreadPoolExecutor(max_workers=2) as executor:
        list(executor.map(lambda road: store.change_road(road, True), corner.roads))
    snapshot = store.read()
    assert set(snapshot.scenario.blocked_road_ids) == set(corner.roads)
    assert (corner.id,) in snapshot.scenario.operational_graph.components
    assert store.change_road(corner.roads[0], True) == snapshot
    reopened = store.change_road(corner.roads[0], False).scenario
    assert len(reopened.operational_graph.components) == 1
    victim = store.add_victim(VictimPlacement(location=Point(x=17, y=0), severity="critical")).scenario.victims[-1]
    assert victim.road_node == corner.id
    assert victim.id not in [item.id for item in store.remove_victim(victim.id).scenario.victims]
    assert store.city.graph == graph
    assert store.base_graph.number_of_edges() == 112
    assert store.reset().scenario is None
    assert store.read().events[0].message.startswith("Environment reset")
    assert store.reset() == store.read()


def test_event_history_retains_all_edits_and_survives_reset():
    store = ScenarioStore()
    generated = store.generate(ScenarioConfig(seed=922, blocked_road_count=0))
    event_ids = [event.id for event in reversed(generated.events)]
    road_id = store.city.graph.roads[0].id

    for edit in range(42):
        event = store.change_road(road_id, edit % 2 == 0).events[0]
        assert event.category == "Environment"
        event_ids.append(event.id)

    assert [event.id for event in store.read().events] == list(reversed(event_ids))
    assert [event.id for event in store.reset().events[1:]] == list(reversed(event_ids))


def test_hospital_status_and_effective_capacity_follow_damage_and_reset():
    store = ScenarioStore()
    hospital = store.city.hospitals[0]
    for disaster, level, status, available in (
        ("fire", "low", "closed", 0),
        ("earthquake", "high", "closed", 0),
        ("flood", "high", "closed", 0),
        ("earthquake", "medium", "limited", 10),
        ("flood", "low", "limited", 15),
    ):
        config = ScenarioConfig(disaster=disaster, hospital_capacity={hospital.id: 20})
        availability = store.hospital_availability(config, (
            BuildingImpact(building_id=hospital.building_id, level=level),
        ))[0]
        assert (availability.status, availability.available_capacity) == (status, available)
        assert availability.accepts_rescues == (available > 0)
        assert availability.configured_capacity == 20

    incident = store.generate(ScenarioConfig(disaster="fire", intensity="high", seed=981))
    assert incident.hospitals == incident.scenario.hospitals
    assert any(site.status == "closed" and not site.accepts_rescues for site in incident.hospitals)
    reset = store.reset()
    assert reset.scenario is None
    assert sum(site.available_capacity for site in reset.hospitals) == 116
    assert all(site.status == "operational" and site.accepts_rescues for site in reset.hospitals)


@pytest.mark.anyio
async def test_scenario_endpoints_validate_and_return_authoritative_snapshots(anyio_backend):
    async with AsyncClient(transport=ASGITransport(app=create_app()), base_url="http://testserver") as client:
        assert (await client.get("/api/scenario")).json()["scenario"] is None
        assert (await client.patch("/api/scenario/roads/R001", json={"blocked": True})).status_code == 409
        preflight = await client.options("/api/scenario/roads/R001", headers={
            "Origin": "http://localhost:5173", "Access-Control-Request-Method": "PATCH",
            "Access-Control-Request-Headers": "content-type",
        })
        assert preflight.status_code == 200
        for invalid in ({"victim_count": 31}, {"seed": -1}, {"vehicle_count": 0},
                        {"hospital_capacity": {"H01": 37}}, {"hospital_capacity": {"H99": 1}}):
            assert (await client.post("/api/scenario/generate", json=invalid)).status_code == 422
        data = {"disaster": "fire", "seed": 42, "blocked_road_count": 0}
        first = (await client.post("/api/scenario/generate", json=data)).json()
        assert first["scenario"]["disaster"] == "fire"
        assert (await client.get("/api/scenario")).json() == first
        assert (await client.patch("/api/scenario/roads/missing", json={"blocked": True})).status_code == 404
        blocked = (await client.patch("/api/scenario/roads/R001", json={"blocked": True})).json()
        assert blocked["scenario"]["blocked_road_ids"] == ["R001"]
        opened = (await client.patch("/api/scenario/roads/R001", json={"blocked": False})).json()
        assert opened["scenario"]["blocked_road_ids"] == []
        for location in ({"x": -100, "y": 20}, {"x": 18, "y": 20}):
            invalid = await client.post("/api/scenario/victims", json={"location": location, "severity": "minor"})
            assert invalid.status_code == 422
        added = await client.post("/api/scenario/victims", json={"location": {"x": 17, "y": 0}, "severity": "minor"})
        assert added.status_code == 200
        victim_id = added.json()["scenario"]["victims"][-1]["id"]
        assert (await client.delete(f"/api/scenario/victims/{victim_id}")).status_code == 200
        assert (await client.delete(f"/api/scenario/victims/{victim_id}")).status_code == 404
        replacement = (await client.post("/api/scenario/generate", json={"disaster": "flood", "seed": 42})).json()
        assert replacement["scenario"]["id"] != first["scenario"]["id"]
        assert replacement["scenario"]["disaster"] == "flood"
        for _ in range(2):
            reset = (await client.post("/api/scenario/reset")).json()
            assert reset["scenario"] is None
            assert sum(site["available_capacity"] for site in reset["hospitals"]) == 116
        assert all(not road["blocked"] for road in (await client.get("/api/city/graph")).json()["roads"])
