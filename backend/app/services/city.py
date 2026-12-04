from functools import lru_cache
from math import hypot
from random import Random

import networkx as nx

from app.models.city import (
    Building, City, Hospital, Intersection, OpenSpace, Point,
    RescueStation, RescueVehicle, Road, RoadGraph,
)

# Logical coordinates are in metres. District rows follow the spaces between streets.
EASTINGS = (0, 37, 78, 124, 173, 216, 259, 300)
NORTHINGS = (0, 41, 84, 125, 172, 217, 255, 294)
DISTRICTS = (
    "RRCPTCR",
    "CTHRRST",
    "RSPCHRR",
    "CPTRCSP",
    "RCRSRTT",
    "SRTHPRR",
    "RCTRRCR",
)
HOSPITAL_NAMES = ("Rivergate General", "Civic Medical Center", "Southbank Hospital")
STATION_NAMES = ("North District", "West District", "East District", "Central District", "South District")
ROAD_WIDTHS = {"main": 14.0, "secondary": 10.8}
SETBACK = max(ROAD_WIDTHS.values()) / 2 + 2.4
STATION_BAYS = (
    ("east", 17, 12, 0), ("west", 17, 11, 0), ("west", 17, 14, 180),
    ("east", 17, 12, 0), ("east", 17, 12, 180),
)
BUILDING_TYPES = {"R": "residential", "C": "commercial", "T": "high-rise", "H": "hospital", "S": "rescue-station"}


def node_id(row: int, column: int) -> str:
    return f"N{row * len(EASTINGS) + column + 1:02d}"


def build_road_graph() -> nx.Graph:
    graph = nx.Graph()
    for row, y in enumerate(NORTHINGS):
        for column, x in enumerate(EASTINGS):
            graph.add_node(node_id(row, column), location=Point(x=x, y=y))

    road_number = 0
    for row in range(len(NORTHINGS)):
        for column in range(len(EASTINGS)):
            source = node_id(row, column)
            neighbors = []
            if column + 1 < len(EASTINGS):
                neighbors.append((node_id(row, column + 1), row in (2, 5)))
            if row + 1 < len(NORTHINGS):
                neighbors.append((node_id(row + 1, column), column in (2, 4)))
            for destination, arterial in neighbors:
                road_number += 1
                start = graph.nodes[source]["location"]
                end = graph.nodes[destination]["location"]
                length = hypot(end.x - start.x, end.y - start.y)
                kind = "main" if arterial else "secondary"
                road = Road(
                    id=f"R{road_number:03d}", source=source, destination=destination,
                    length=length, travel_cost=round(length / (15 if arterial else 9), 3),
                    width=ROAD_WIDTHS[kind], kind=kind,
                )
                graph.add_edge(source, destination, road=road, length=road.length, weight=road.travel_cost)

    for node, data in graph.nodes(data=True):
        data["kind"] = "corner" if graph.degree[node] == 2 else "junction"
    return graph


def graph_payload(graph: nx.Graph) -> RoadGraph:
    return RoadGraph(
        nodes=tuple(
            Intersection(
                id=node, location=data["location"], kind=data["kind"],
                roads=tuple(sorted(edge["road"].id for edge in graph[node].values())),
            )
            for node, data in graph.nodes(data=True)
        ),
        roads=tuple(sorted(
            (data["road"] for _, _, data in graph.edges(data=True)), key=lambda road: road.id
        )),
    )


def build_city(
    hospital_capacities: tuple[int, int, int] = (36, 48, 32),
    vehicle_capacity: int = 2,
) -> City:
    rng = Random(2719)
    buildings, open_spaces, hospitals, stations, vehicles = [], [], [], [], []

    for row, district in enumerate(DISTRICTS):
        for column, lot in enumerate(district):
            west, east = EASTINGS[column:column + 2]
            north, south = NORTHINGS[row:row + 2]
            x, y = (west + east) / 2, (north + south) / 2
            if lot == "P":
                open_spaces.append(OpenSpace(
                    id=f"O{len(open_spaces) + 1:02d}", kind="park" if row != 3 else "plaza",
                    location=Point(x=x, y=y), width=east - west - 19, depth=south - north - 19,
                ))
                continue

            station_bay = STATION_BAYS[len(stations)] if lot == "S" else None
            west_access = station_bay is not None and station_bay[0] == "west"
            road_node = node_id(row + 1, column if west_access else column + 1)
            service_site = lot in ("H", "S")
            offset_x = rng.randint(-2, 2)
            offset_y = -5.5 if lot == "S" else -3 if service_site else rng.randint(-2, 2)
            kit = {
                "R": (16, 17, rng.randint(11, 27)), "C": (20, 19, rng.randint(22, 39)),
                "T": (18, 19, round(rng.randint(43, 69) * 0.75, 1)),
                "H": (23, 19, 26), "S": (23, 13, 13),
            }
            width, depth, height = kit[lot]
            width = min(width, east - west - 2 * SETBACK)
            depth = min(depth, south - north - 2 * SETBACK)
            location = Point(
                x=max(west + width / 2 + SETBACK, min(east - width / 2 - SETBACK, x + offset_x)),
                y=max(north + depth / 2 + SETBACK, min(south - depth / 2 - SETBACK, y + offset_y)),
            )
            building_id = f"B{len(buildings) + 1:02d}"
            name = f"{BUILDING_TYPES[lot].title()} {building_id}"
            if lot == "H":
                index = len(hospitals)
                name = HOSPITAL_NAMES[index]
                hospitals.append(Hospital(
                    id=f"H{index + 1:02d}", name=name, location=location, road_node=road_node,
                    building_id=building_id, total_capacity=hospital_capacities[index],
                    available_capacity=hospital_capacities[index],
                ))
            if lot == "S":
                index = len(stations)
                _, side_setback, front_setback, heading = station_bay
                vehicle_location = Point(
                    x=west + side_setback if west_access else east - side_setback,
                    y=south - front_setback,
                )
                name = f"{STATION_NAMES[index]} Rescue Station"
                station = RescueStation(
                    id=f"S{index + 1:02d}", name=name, location=location, road_node=road_node,
                    building_id=building_id,
                )
                stations.append(station)
                vehicles.append(RescueVehicle(
                    id=f"V{index + 1:02d}", station_id=station.id,
                    location=vehicle_location, road_node=road_node,
                    capacity=vehicle_capacity, heading=heading,
                ))
            if service_site or (lot == "C" and column % 2 == 0):
                parking_center = vehicle_location if station_bay else Point(x=x + 2, y=south - 11)
                open_spaces.append(OpenSpace(
                    id=f"O{len(open_spaces) + 1:02d}", kind="parking",
                    location=parking_center, width=17 if station_bay else east - west - 22, depth=6,
                ))
            buildings.append(Building(
                id=building_id, name=name, kind=BUILDING_TYPES[lot], location=location,
                width=width, depth=depth, height=height, road_node=road_node,
            ))

    return City(
        name="Rescue City", graph=graph_payload(build_road_graph()), buildings=tuple(buildings),
        open_spaces=tuple(open_spaces), hospitals=tuple(hospitals), rescue_stations=tuple(stations),
        rescue_vehicles=tuple(vehicles),
    )


@lru_cache(maxsize=1)
def get_city() -> City:
    return build_city()
