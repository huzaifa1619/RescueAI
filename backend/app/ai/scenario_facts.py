from app.ai.facts import Fact, fact
from app.models.city import City
from app.models.scenario import Scenario
from app.services.scenario import distance, segment


def observed_facts(city: City, scenario: Scenario) -> tuple[Fact, ...]:
    facts = [
        fact("is_a", "Incident", "Disaster"),
        fact("disaster_type", "Incident", scenario.disaster),
        fact("disaster_intensity", "Incident", scenario.intensity),
    ]
    nodes = {node.id: node.location for node in city.graph.nodes}
    blocked = set(scenario.blocked_road_ids)
    flooded = set(scenario.flooded_road_ids)
    roads = [road for road in city.graph.roads if road.id in flooded]
    available = set(scenario.available_vehicle_ids)
    hospital_facts = {site.hospital_id: site for site in scenario.hospitals}

    for index, component in enumerate(scenario.operational_graph.components):
        region = f"Region-{index + 1:02}"
        facts.append(fact("is_a", region, "Road region"))
        if index:
            facts.append(fact("isolated_region", region))
        else:
            facts.append(fact("main_region", region))
        for node in component:
            facts.extend((fact("is_a", node, "Intersection"), fact("node_region", node, region)))

    for road in city.graph.roads:
        facts.extend((
            fact("is_a", road.id, "Road"), fact("connects", road.id, road.source),
            fact("connects", road.id, road.destination),
            fact("road_status", road.id, "blocked" if road.id in blocked else "open"),
        ))
        if road.id in flooded:
            facts.append(fact("road_hazard", road.id, "flooded"))

    for zone in scenario.zones:
        facts.extend((
            fact("is_a", zone.id, "Hazard zone"), fact("part_of", zone.id, "Incident"),
            fact("zone_type", zone.id, scenario.disaster), fact("zone_intensity", zone.id, zone.level),
            fact("position", zone.id, zone.location.x, zone.location.y), fact("zone_radius", zone.id, zone.radius),
        ))

    for impact in scenario.affected_buildings:
        facts.extend((
            fact("is_a", impact.building_id, "Building"),
            fact("damage_level", impact.building_id, impact.level),
            fact("affected_by", impact.building_id, "Incident"),
        ))

    for victim in scenario.victims:
        facts.extend((
            fact("is_a", victim.id, "Victim"), fact("severity", victim.id, victim.severity),
            fact("status", victim.id, victim.status), fact("located_at", victim.id, victim.road_node),
            fact("position", victim.id, victim.location.x, victim.location.y),
        ))
        if victim.building_id:
            facts.extend((fact("is_a", victim.building_id, "Building"),
                          fact("near_building", victim.id, victim.building_id)))
        for zone in scenario.zones:
            if distance(victim.location, zone.location) <= zone.radius:
                facts.append(fact("inside_zone", victim.id, zone.id))
        for road in roads:
            separation, _ = segment(victim.location, nodes[road.source], nodes[road.destination])
            if separation <= road.width / 2 + 3:
                facts.append(fact("on_flooded_road", victim.id, road.id))

    for station in city.rescue_stations:
        facts.extend((fact("is_a", station.id, "Rescue station"), fact("located_at", station.id, station.road_node)))
    for vehicle in city.rescue_vehicles:
        facts.extend((
            fact("is_a", vehicle.id, "Ambulance"), fact("belongs_to", vehicle.id, vehicle.station_id),
            fact("located_at", vehicle.id, scenario.vehicle_road_nodes.get(vehicle.id, vehicle.road_node)),
            fact("vehicle_capacity", vehicle.id, vehicle.capacity),
            fact("vehicle_status", vehicle.id, "available" if vehicle.id in available else "unavailable"),
        ))
    for hospital in city.hospitals:
        state = hospital_facts[hospital.id]
        facts.extend((
            fact("is_a", hospital.id, "Hospital"), fact("located_at", hospital.id, hospital.road_node),
            fact("is_a", hospital.building_id, "Building"), fact("occupies", hospital.id, hospital.building_id),
            fact("hospital_status", hospital.id, state.status),
            fact("configured_beds", hospital.id, state.configured_capacity),
            fact("available_beds", hospital.id, state.available_capacity),
            fact("hospital_accepts_rescues", hospital.id, "yes" if state.accepts_rescues else "no"),
        ))
        if state.available_capacity > 0:
            facts.append(fact("has_available_beds", hospital.id))
    return tuple(facts)
