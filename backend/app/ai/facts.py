from pydantic import model_validator

from app.models.city import CityModel

Atom = str | int | float


class Fact(CityModel):
    predicate: str
    arguments: tuple[Atom, ...]


def fact(predicate: str, *arguments: Atom) -> Fact:
    return Fact(predicate=predicate, arguments=arguments)


def variable(atom: Atom) -> bool:
    return isinstance(atom, str) and atom.startswith("?")


class Rule(CityModel):
    id: str
    name: str
    category: str
    antecedents: tuple[Fact, ...]
    consequent: Fact
    explanation: str

    @model_validator(mode="after")
    def validate_consequent(self):
        bound = {atom for condition in self.antecedents for atom in condition.arguments if variable(atom)}
        if any(variable(atom) and atom not in bound for atom in self.consequent.arguments):
            raise ValueError("Consequent variables must occur in an antecedent")
        return self


class Evidence(CityModel):
    pass_number: int
    rule_id: str
    supporting_facts: tuple[Fact, ...]


class InferredFact(CityModel):
    fact: Fact
    provenance: tuple[Evidence, ...]


class RuleExecution(Evidence):
    rule_name: str
    bindings: dict[str, Atom]
    conclusion: Fact
    is_new: bool
    explanation: str
