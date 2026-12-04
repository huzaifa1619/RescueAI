from math import hypot

import networkx as nx
import pytest
from httpx import ASGITransport, AsyncClient
from pydantic import ValidationError

from app.main import create_app
from app.models.city import City, Hospital
from app.services.city import build_city, build_road_graph


def test_graph_is_connected_and_weights_are_consistent():
    graph = build_road_graph()
    city = build_city()
    assert not graph.is_directed()
    assert nx.is_connected(graph)
    assert graph.number_of_nodes() == 64
    assert graph.number_of_edges() == 112
    nodes = {node.id: node for node in city.graph.nodes}
    for road in city.graph.roads:
        assert road.source != road.destination
        source, destination = nodes[road.source], nodes[road.destination]
        assert road.id in source.roads and road.id in destination.roads
        assert road.length == hypot(
            source.location.x - destination.location.x, source.location.y - destination.location.y
        )
        assert graph[road.source][road.destination]["weight"] == road.travel_cost > 0
        assert not road.blocked
    for node in nodes.values():
        assert len(node.roads) == graph.degree[node.id]


def test_entities_have_unique_ids_and_accessible_references():
    city = build_city()
    groups = (
        city.graph.nodes, city.graph.roads, city.buildings, city.open_spaces,
        city.hospitals, city.rescue_stations, city.rescue_vehicles,
    )
    ids = [entity.id for group in groups for entity in group]
    assert len(set(ids)) == len(ids)
    assert len(city.hospitals) == 3
    assert len(city.rescue_stations) == len(city.rescue_vehicles) == 5
    node_ids = {node.id for node in city.graph.nodes}
    buildings = {building.id: building for building in city.buildings}
    stations = {station.id: station for station in city.rescue_stations}
    for building in buildings.values():
        assert building.road_node in node_ids
    for site in (*city.hospitals, *city.rescue_stations):
        building = buildings[site.building_id]
        assert site.location == building.location
        assert site.road_node == building.road_node
    for vehicle in city.rescue_vehicles:
        assert vehicle.road_node == stations[vehicle.station_id].road_node
        assert vehicle.status == "standby"


def test_city_is_deterministic_and_capacities_are_configurable():
    default = build_city()
    assert default.model_dump() == build_city().model_dump()
    configured = build_city((4, 0, 12), vehicle_capacity=3)
    assert [site.available_capacity for site in configured.hospitals] == [4, 0, 12]
    assert all(site.total_capacity == site.available_capacity for site in default.hospitals)
    assert all(vehicle.capacity == 3 for vehicle in configured.rescue_vehicles)
    assert configured.graph == default.graph
    with pytest.raises(ValidationError):
        Hospital(**{**default.hospitals[0].model_dump(), "available_capacity": 1000})


def test_wider_streets_clear_buildings_and_ambulance_bays():
    city = build_city()
    nodes = {node.id: node.location for node in city.graph.nodes}
    for road in city.graph.roads:
        assert road.width == (14.0 if road.kind == "main" else 10.8)
        start, end = nodes[road.source], nodes[road.destination]
        for building in city.buildings:
            x, y = building.location.x, building.location.y
            if start.x == end.x and start.y <= y <= end.y:
                assert abs(x - start.x) - building.width / 2 >= road.width / 2 + 1.45
            if start.y == end.y and start.x <= x <= end.x:
                assert abs(y - start.y) - building.depth / 2 >= road.width / 2 + 1.45

    bays = {
        space.location: space for space in city.open_spaces if space.kind == "parking"
    }
    for vehicle in city.rescue_vehicles:
        bay = bays[vehicle.location]
        assert bay.width >= 15.4 and bay.depth >= 4.6
        assert vehicle.heading in (0, 180)


@pytest.mark.anyio
async def test_city_api_uses_the_same_graph_and_entities(anyio_backend):
    async with AsyncClient(transport=ASGITransport(app=create_app()), base_url="http://testserver") as client:
        response = await client.get("/api/city", headers={"Origin": "http://localhost:5173"})
        assert response.status_code == 200
        assert response.headers["access-control-allow-origin"] == "http://localhost:5173"
        data = response.json()
        assert City.model_validate(data) == build_city()
        for route, key in (
            ("graph", "graph"), ("hospitals", "hospitals"),
            ("rescue-stations", "rescue_stations"), ("rescue-vehicles", "rescue_vehicles"),
        ):
            response = await client.get(f"/api/city/{route}")
            assert response.status_code == 200
            assert response.json() == data[key]


@pytest.fixture
def anyio_backend():
    return "asyncio"
