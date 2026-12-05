import { useEffect, useRef, useState } from 'react'
import { requestReasoning } from '../services/api.js'
import { canStartExecution } from '../components/execution/presentation.js'

const requestExecution = (signal, action, body) =>
  requestReasoning(action ? `execution/${action}` : 'execution', signal, action ? body ?? {} : undefined)
const activeStates = new Set(['running', 'paused', 'blocked'])

export function useExecution(simulation, connection) {
  const [sample, setSample] = useState(null)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const mutation = useRef(null)
  const version = useRef(0)
  const lastEvent = useRef(null)
  const incident = simulation.scenario?.id ?? null
  const { refresh } = simulation

  useEffect(() => {
    if (connection !== 'online') return
    const controller = new AbortController()
    let timer
    async function poll() {
      let delay = 950
      const generation = version.current
      try {
        if (mutation.current) return
        const result = await requestExecution(controller.signal)
        if (controller.signal.aborted || generation !== version.current) return
        setSample(result)
        if (result.status === 'running') delay = 180
        else if (activeStates.has(result.status)) delay = 420
        if (result.event_id !== lastEvent.current || result.scenario_id !== incident) {
          const world = await refresh()
          if (world) lastEvent.current = result.event_id
        }
      } catch {
        // A later poll recovers current state when the backend is available again.
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(poll, delay)
      }
    }
    void poll()
    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [busy, connection, incident, refresh])

  useEffect(() => () => mutation.current?.abort(), [])

  async function send(action, payload) {
    if (mutation.current || connection !== 'online') return
    const controller = new AbortController()
    mutation.current = controller
    version.current += 1
    setBusy(action)
    setError('')
    try {
      const result = await requestExecution(controller.signal, action, payload)
      if (controller.signal.aborted) return
      setSample(result)
      const world = await refresh()
      if (world) lastEvent.current = result.event_id
      return result
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure.message)
    } finally {
      if (mutation.current === controller) {
        mutation.current = null
        if (!controller.signal.aborted) setBusy('')
      }
    }
  }

  const state = connection === 'online' && sample?.scenario_id === incident ? sample : null
  const locked = activeStates.has(state?.status)
  return {
    state, locked, busy, error,
    play: (route) => locked ? send('resume') : canStartExecution(state, route) && send('start', {
      scenario_id: route.plan.scenario_id, revision: route.plan.revision, route_plan_id: route.plan.id,
    }),
    pause: () => send('pause'),
    step: () => send('step'),
    speed: (speed) => send('speed', { speed }),
    reset: () => {
      if (window.confirm('Restore the pre-execution scenario, undo admissions, and return ambulances to their starting positions?')) {
        return send('reset', { confirmed: true })
      }
    },
    nextWave: () => send('next-wave'),
  }
}
