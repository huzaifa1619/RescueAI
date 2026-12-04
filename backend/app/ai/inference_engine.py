from collections.abc import Iterator
from dataclasses import dataclass

from app.ai.facts import Atom, Evidence, Fact, Rule, RuleExecution, fact, variable
from app.ai.working_memory import WorkingMemory


@dataclass(frozen=True)
class InferenceRun:
    trace: tuple[RuleExecution, ...]
    passes: int
    fixed_point: bool


def match_conditions(
    memory: WorkingMemory, conditions: tuple[Fact, ...],
    bindings: dict[str, Atom], supporting: tuple[Fact, ...] = (),
) -> Iterator[tuple[dict[str, Atom], tuple[Fact, ...]]]:
    if not conditions:
        yield bindings, supporting
        return
    first, *rest = conditions
    for match, extended in memory.match(first, bindings):
        yield from match_conditions(memory, tuple(rest), extended, (*supporting, match))


def forward_chain(memory: WorkingMemory, rules: tuple[Rule, ...], max_passes: int = 32) -> InferenceRun:
    if max_passes < 1:
        raise ValueError("max_passes must be positive")
    ordered_rules = sorted(rules, key=lambda rule: rule.id)
    fired: set[tuple[str, tuple[Fact, ...]]] = set()
    trace = []
    passes = 0

    while True:
        # Find all activations before changing memory. Conclusions can match in the next pass.
        agenda = [
            (rule, bindings, support)
            for rule in ordered_rules
            for bindings, support in match_conditions(memory, rule.antecedents, {})
            if (rule.id, support) not in fired
        ]
        if not agenda:
            return InferenceRun(tuple(trace), passes, True)
        if passes == max_passes:
            return InferenceRun(tuple(trace), passes, False)
        passes += 1
        added = False
        for rule, bindings, support in agenda:
            fired.add((rule.id, support))
            conclusion = fact(rule.consequent.predicate, *(
                bindings[term] if variable(term) else term for term in rule.consequent.arguments
            ))
            evidence = Evidence(pass_number=passes, rule_id=rule.id, supporting_facts=support)
            is_new = memory.infer(conclusion, evidence)
            added = added or is_new
            trace.append(RuleExecution(
                **evidence.model_dump(), rule_name=rule.name, bindings=bindings,
                conclusion=conclusion, is_new=is_new, explanation=rule.explanation,
            ))
        if not added:
            return InferenceRun(tuple(trace), passes, True)
