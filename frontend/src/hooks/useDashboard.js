import { useEffect, useState } from 'react'
import { getDashboard } from '../services/api.js'

export function useDashboard(connection, simulation, execution) {
  const [snapshot, setSnapshot] = useState(null)
  const [failure, setFailure] = useState('')
  const incident = simulation.scenario?.id ?? null
  const event = simulation.events[0]?.id
  const activity = execution?.agents.map(({ state, target }) => [state, target?.id].join(':')).join('|')
  const phase = execution?.status

  useEffect(() => {
    if (connection !== 'online') return
    const controller = new AbortController()
    getDashboard(controller.signal).then((result) => {
      if (controller.signal.aborted) return
      setSnapshot(result)
      setFailure('')
    }).catch((error) => {
      if (!controller.signal.aborted) setFailure(error.message)
    })
    return () => controller.abort()
  }, [activity, connection, event, incident, phase, simulation.revision])

  return {
    data: connection === 'online' && snapshot?.scenario_id === incident && snapshot?.revision >= simulation.revision
      ? snapshot : null,
    error: connection === 'offline' ? 'Backend offline. Reconnect to load current analytics.' : failure,
  }
}
