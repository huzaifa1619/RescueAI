export const solverNames = {
  standard: 'Standard Backtracking',
  mrv: 'Backtracking with MRV',
  mrv_degree: 'Backtracking with MRV and Degree',
}

export const searchNames = {
  optimal: 'Optimality proven',
  limit_reached: 'Feasible plan · search limit reached',
  no_assignable: 'No assignable victims',
}

export const planNames = {
  no_scenario: 'No active scenario',
  required: 'Plan required',
  proposed: 'Proposed',
  accepted: 'Accepted for routing',
  invalidated: 'Plan invalidated',
}

export const priorityLevels = ['P1', 'P2', 'P3', 'P4']

export const metricLabels = {
  nodes_visited: 'Nodes visited',
  candidate_attempts: 'Candidate attempts',
  constraint_checks: 'Constraint checks',
  constraint_violations: 'Constraint violations',
  backtracks: 'Backtracks',
  pruned_branches: 'Pruned branches',
}

export function formatDuration(duration) {
  return `${duration.toFixed(2)} ms`
}

export function formatCandidate(candidate) {
  return candidate ? `${candidate.ambulance_id} → ${candidate.hospital_id}` : 'Unassigned'
}

export function victimRows(plan) {
  return [
    ...plan.assignments.map((item) => ({ ...item, assigned: true })),
    ...plan.unassigned.map((item) => ({ ...item, assigned: false })),
  ]
}
