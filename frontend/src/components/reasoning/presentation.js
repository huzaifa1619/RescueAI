export const priorityNames = { P1: 'Immediate', P2: 'High', P3: 'Medium', P4: 'Low' }
export const eligibilityNames = {
  eligible: 'Eligible', eligible_limited: 'Eligible with reduced capacity', ineligible: 'Ineligible',
}

export function describeFact({ predicate, arguments: values }) {
  return `${predicate}(${values.join(', ')})`
}

export function formatRelation(relation) {
  return relation.replaceAll('_', ' ')
}
