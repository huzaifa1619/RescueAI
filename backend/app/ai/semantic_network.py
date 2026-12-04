import networkx as nx

from app.ai.facts import Fact
from app.models.city import CityModel


class SemanticNode(CityModel):
    id: str
    label: str
    kind: str


class Relationship(CityModel):
    source: str
    relation: str
    target: str


class SemanticNetwork(CityModel):
    nodes: tuple[SemanticNode, ...]
    edges: tuple[Relationship, ...]


ENTITY_RELATIONS = {
    "located_at", "node_region", "connects", "part_of", "affected_by", "near_building",
    "inside_zone", "on_flooded_road", "belongs_to", "occupies",
}


def semantic_network(facts: tuple[Fact, ...]) -> SemanticNetwork:
    graph = nx.MultiDiGraph()
    for predicate in facts:
        if predicate.predicate == "is_a":
            entity, kind = predicate.arguments
            graph.add_node(entity, label=entity, kind=kind)

    for predicate in facts:
        relation = predicate.predicate
        if len(predicate.arguments) != 2:
            continue
        subject, value = predicate.arguments
        if relation in ENTITY_RELATIONS:
            target = value
        else:
            kind = "Class" if relation == "is_a" else "Value"
            target = f"{relation}:{value}"
            graph.add_node(target, label=str(value), kind=kind)
        graph.add_edge(subject, target, key=relation)

    return SemanticNetwork(
        nodes=tuple(SemanticNode(id=key, **data) for key, data in graph.nodes(data=True)),
        edges=tuple(Relationship(source=source, target=target, relation=key)
                    for source, target, key in graph.edges(keys=True)),
    )
