from collections import defaultdict
from collections.abc import Iterable, Iterator

from app.ai.facts import Atom, Evidence, Fact, InferredFact, variable


class WorkingMemory:
    def __init__(self, facts: Iterable[Fact] = ()):
        self.observed: dict[Fact, None] = {}
        self.inferred: dict[Fact, list[Evidence]] = {}
        self.by_predicate: dict[str, list[Fact]] = defaultdict(list)
        for fact in sorted(facts, key=lambda entry: (entry.predicate, tuple(map(repr, entry.arguments)))):
            self.observe(fact)

    def __contains__(self, fact: Fact) -> bool:
        return fact in self.observed or fact in self.inferred

    def observe(self, fact: Fact) -> bool:
        if fact in self:
            return False
        self.observed[fact] = None
        self.by_predicate[fact.predicate].append(fact)
        return True

    def infer(self, fact: Fact, evidence: Evidence) -> bool:
        if fact in self.observed:
            return False
        new = fact not in self.inferred
        self.inferred.setdefault(fact, []).append(evidence)
        if new:
            self.by_predicate[fact.predicate].append(fact)
        return new

    def match(self, pattern: Fact, bindings: dict[str, Atom]) -> Iterator[tuple[Fact, dict[str, Atom]]]:
        for candidate in self.by_predicate.get(pattern.predicate, ()):
            if len(candidate.arguments) != len(pattern.arguments):
                continue
            matched = bindings.copy()
            for term, value in zip(pattern.arguments, candidate.arguments, strict=True):
                if variable(term):
                    if matched.setdefault(term, value) != value:
                        break
                elif term != value:
                    break
            else:
                yield candidate, matched

    def inferred_facts(self) -> tuple[InferredFact, ...]:
        return tuple(InferredFact(fact=fact, provenance=tuple(evidence)) for fact, evidence in self.inferred.items())

    def rules_supporting(self, conclusions: Iterable[Fact]) -> list[str]:
        rules = set()
        visited = set()
        pending = list(conclusions)
        while pending:
            fact = pending.pop()
            if fact in visited:
                continue
            visited.add(fact)
            for proof in self.inferred.get(fact, ()):
                rules.add(proof.rule_id)
                pending.extend(proof.supporting_facts)
        return sorted(rules)
