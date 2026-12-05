"""Bounded backtracking for an ordered, lexicographic assignment CSP."""

from dataclasses import asdict, dataclass
from time import perf_counter
from typing import Generic, Hashable, Literal, Protocol, TypeVar

Value = TypeVar("Value", bound=Hashable)
Mode = Literal["standard", "mrv", "mrv_degree"]


@dataclass(frozen=True)
class Variable(Generic[Value]):
    id: str
    priority: int
    domain: tuple[Value, ...]


@dataclass(frozen=True)
class Check:
    id: str
    ok: bool
    message: str


class ConstraintState(Protocol[Value]):
    """A problem adapter owns reversible state and any sound resource bound."""

    def check(self, variable: str, value: Value) -> tuple[Check, ...]: ...
    def apply(self, variable: str, value: Value) -> None: ...
    def undo(self, variable: str, value: Value) -> None: ...
    def resources(self, value: Value) -> frozenset[str]: ...
    def upper_slots(self, candidates: tuple[Value, ...]) -> int: ...
    def state(self) -> dict: ...
    def describe(self, value: Value) -> dict: ...


@dataclass
class Metrics:
    duration_ms: float = 0
    nodes_visited: int = 0
    candidate_attempts: int = 0
    constraint_checks: int = 0
    constraint_violations: int = 0
    backtracks: int = 0
    pruned_branches: int = 0


@dataclass(frozen=True)
class SearchResult(Generic[Value]):
    assignments: dict[str, Value]
    objective: tuple[int, ...]
    limited: bool
    metrics: dict
    trace: tuple[dict, ...]
    trace_truncated: bool


class BacktrackingSearch(Generic[Value]):
    def __init__(
        self, variables: tuple[Variable[Value], ...], constraints: ConstraintState[Value], mode: Mode,
        priority_count: int, node_limit: int, trace_limit: int,
    ):
        if mode not in ("standard", "mrv", "mrv_degree"):
            raise ValueError("Unknown solver mode")
        if priority_count < 1 or node_limit < 1 or trace_limit < 0:
            raise ValueError("Invalid search limits or priority count")
        if len({variable.id for variable in variables}) != len(variables):
            raise ValueError("CSP variable IDs must be unique")
        if any(not 0 <= variable.priority < priority_count for variable in variables):
            raise ValueError("CSP priority is out of range")

        self.variables = tuple(sorted(variables, key=lambda variable: (variable.priority, variable.id)))
        self.constraints = constraints
        self.mode = mode
        self.node_limit = node_limit
        self.trace_limit = trace_limit
        self.trace: list[dict] = []
        self.truncated = False
        self.metrics = Metrics()
        self.current: dict[str, Value] = {}
        self.counts = [0] * priority_count
        self.best: dict[str, Value] = {}
        self.best_score = tuple(self.counts)
        self.limited = False

    def run(self) -> SearchResult[Value]:
        started = perf_counter()
        self.visit(self.variables, 0)
        self.metrics.duration_ms = (perf_counter() - started) * 1000
        return SearchResult(self.best, self.best_score, self.limited, asdict(self.metrics),
                            tuple(self.trace), self.truncated)

    def record(self, action: str, depth: int, message: str, variable: str | None = None, *,
               candidate: Value | None = None, checks: tuple[Check, ...] = (),
               domain: tuple[Value, ...] = (), sizes: dict | None = None, degrees: dict | None = None) -> None:
        if len(self.trace) >= self.trace_limit:
            self.truncated = True
            return
        self.trace.append({
            "step": len(self.trace) + 1, "action": action, "depth": depth,
            "victim_id": variable, "heuristic": self.mode, "message": message,
            "candidate": self.constraints.describe(candidate) if candidate is not None else None,
            "checks": [asdict(check) for check in checks],
            "domain": [self.constraints.describe(value) for value in domain],
            "domain_sizes": sizes or {}, "degrees": degrees or {},
            "provisional": [{"victim_id": key, **self.constraints.describe(value)}
                            for key, value in sorted(self.current.items())],
            "objective": tuple(self.counts),
            **self.constraints.state(),
        })

    def feasible_domains(self, remaining):
        evaluations = {}
        domains = {}
        for variable in remaining:
            evaluated = []
            feasible = []
            for value in variable.domain:
                checks = self.constraints.check(variable.id, value)
                self.metrics.constraint_checks += len(checks)
                failures = sum(not check.ok for check in checks)
                self.metrics.constraint_violations += failures
                evaluated.append((value, checks, failures == 0))
                if not failures:
                    feasible.append(value)
            evaluations[variable.id] = tuple(evaluated)
            domains[variable.id] = tuple(feasible)
        return evaluations, domains

    def bound(self, remaining, domains) -> tuple[int, ...]:
        available = [0] * len(self.counts)
        candidates = {}
        for variable in remaining:
            if domains[variable.id]:
                available[variable.priority] += 1
                candidates.update(dict.fromkeys(domains[variable.id]))

        slots = self.constraints.upper_slots(tuple(candidates))
        upper = []
        for current, opportunities in zip(self.counts, available, strict=True):
            gain = min(opportunities, slots)
            upper.append(current + gain)
            slots -= gain
        return tuple(upper)

    def select(self, remaining, domains):
        sizes = {variable.id: len(domains[variable.id]) for variable in remaining}
        if self.mode == "standard":
            return remaining[0], sizes, {}, "Standard uses the stable priority and ID order."

        minimum = min(sizes.values())
        tied = tuple(variable for variable in remaining if sizes[variable.id] == minimum)
        label = f"MRV found {minimum} currently feasible rescue pairs."
        degrees = {}
        if self.mode == "mrv_degree" and len(tied) > 1:
            resources = {variable.id: frozenset().union(
                *(self.constraints.resources(value) for value in domains[variable.id])
            ) for variable in remaining}
            degrees = {variable.id: sum(
                other.id != variable.id and bool(resources[variable.id] & resources[other.id])
                for other in remaining
            ) for variable in tied}
            highest = max(degrees.values())
            tied = tuple(variable for variable in tied if degrees[variable.id] == highest)
            label += f" Degree favors {highest} interacting victims among the MRV ties."
        if len(tied) > 1:
            label += " Priority and victim ID break the remaining tie."
        return tied[0], sizes, degrees, label

    def visit(self, remaining: tuple[Variable[Value], ...], depth: int) -> None:
        self.metrics.nodes_visited += 1
        score = tuple(self.counts)
        if score > self.best_score:
            # The remaining victims can take UNASSIGNED, so every incumbent is a feasible complete plan.
            self.best_score, self.best = score, self.current.copy()
            self.record("best", depth, "Saved the highest priority objective found so far.")
        if not remaining:
            return

        evaluations, domains = self.feasible_domains(remaining)
        upper = self.bound(remaining, domains)
        if self.prune(upper, depth):
            return

        selected, sizes, degrees, label = self.select(remaining, domains)
        self.record("select", depth, label, selected.id, domain=domains[selected.id], sizes=sizes, degrees=degrees)
        later = tuple(variable for variable in remaining if variable.id != selected.id)
        choices = (*evaluations[selected.id], (None, (), True))
        for index, (value, checks, allowed) in enumerate(choices):
            if allowed and self.metrics.nodes_visited >= self.node_limit:
                self.limited = True
                self.record("limit", depth, "The node limit ended the search. The incumbent remains feasible.", selected.id)
                return

            self.metrics.candidate_attempts += 1
            self.record("attempt", depth, "Try a rescue pair." if value is not None else "Try the UNASSIGNED fallback.",
                        selected.id, candidate=value, checks=checks)
            if not allowed:
                self.record("reject", depth, "The pair violates a current resource constraint.", selected.id,
                            candidate=value, checks=checks)
                continue

            if value is not None:
                self.constraints.apply(selected.id, value)
                self.current[selected.id] = value
                self.counts[selected.priority] += 1
            self.record("accept", depth, "Reserved planned capacity provisionally." if value is not None
                        else "Left this victim unassigned provisionally.", selected.id, candidate=value, checks=checks)
            self.visit(later, depth + 1)
            if value is not None:
                self.constraints.undo(selected.id, value)
                del self.current[selected.id]
                self.counts[selected.priority] -= 1
            self.metrics.backtracks += 1
            self.record("backtrack", depth, "Returned from the branch and restored its provisional resource state.",
                        selected.id, candidate=value)
            if self.limited:
                return
            if index + 1 < len(choices) and self.prune(upper, depth):
                break

    def prune(self, upper: tuple[int, ...], depth: int) -> bool:
        if upper > self.best_score:
            return False
        self.metrics.pruned_branches += 1
        self.record("prune", depth, f"The optimistic objective {upper} cannot improve on {self.best_score}.")
        return True


def solve(
    variables: tuple[Variable[Value], ...], constraints: ConstraintState[Value], mode: Mode = "mrv_degree",
    *, priority_count: int = 4, node_limit: int = 2500, trace_limit: int = 250,
) -> SearchResult[Value]:
    return BacktrackingSearch(variables, constraints, mode, priority_count, node_limit, trace_limit).run()
