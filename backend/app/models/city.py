from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


class CityModel(BaseModel):
    model_config = ConfigDict(frozen=True)


class Point(CityModel):
    x: float = Field(allow_inf_nan=False)
    y: float = Field(allow_inf_nan=False)


class Footprint(CityModel):
    location: Point
    width: float = Field(gt=0, allow_inf_nan=False)
    depth: float = Field(gt=0, allow_inf_nan=False)


class NamedEntity(CityModel):
    id: str
    name: str
    location: Point
    road_node: str


class Intersection(CityModel):
    id: str
    location: Point
    kind: Literal["junction", "corner"]
    roads: tuple[str, ...]


class Road(CityModel):
    id: str
    source: str
    destination: str
    length: float = Field(gt=0, allow_inf_nan=False)
    travel_cost: float = Field(gt=0, allow_inf_nan=False)
    width: float = Field(gt=0, allow_inf_nan=False)
    kind: Literal["main", "secondary"]
    blocked: bool = False


class RoadGraph(CityModel):
    nodes: tuple[Intersection, ...]
    roads: tuple[Road, ...]


class Building(Footprint):
    id: str
    name: str
    kind: Literal["residential", "commercial", "high-rise", "hospital", "rescue-station"]
    height: float = Field(gt=0, allow_inf_nan=False)
    road_node: str


class Hospital(NamedEntity):
    building_id: str
    total_capacity: int = Field(ge=0)
    available_capacity: int = Field(ge=0)

    @model_validator(mode="after")
    def capacity_fits(self):
        if self.available_capacity > self.total_capacity:
            raise ValueError("Available capacity cannot exceed total capacity")
        return self


class RescueStation(NamedEntity):
    building_id: str


class RescueVehicle(CityModel):
    id: str
    station_id: str
    location: Point
    road_node: str
    capacity: int = Field(gt=0)
    heading: float = Field(default=0, ge=0, lt=360)
    status: Literal["standby"] = "standby"


class OpenSpace(Footprint):
    id: str
    kind: Literal["park", "plaza", "parking"]


class City(CityModel):
    name: str
    graph: RoadGraph
    buildings: tuple[Building, ...]
    open_spaces: tuple[OpenSpace, ...]
    hospitals: tuple[Hospital, ...]
    rescue_stations: tuple[RescueStation, ...]
    rescue_vehicles: tuple[RescueVehicle, ...]
