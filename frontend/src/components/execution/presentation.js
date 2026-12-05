export const agentNames = {
  standby: 'Standby', dispatched: 'Dispatched', moving_to_victim: 'Moving to victim',
  picking_up: 'Picking up', transporting: 'Transporting', admitting: 'Admitting',
  completed: 'Mission completed', blocked: 'Awaiting replanning',
}

export const waveNames = {
  idle: 'Awaiting accepted routes', running: 'Executing', paused: 'Paused', blocked: 'Awaiting replanning',
  completed: 'Wave completed', next_wave: 'Next wave proposed', exhausted: 'No further wave available',
}

export function canStartExecution(state, route) {
  return Boolean(state?.waiting > 0 && route?.status === 'accepted' && route.plan?.accepted_at &&
    state.scenario_id === route.plan.scenario_id && state.revision === route.plan.revision)
}
