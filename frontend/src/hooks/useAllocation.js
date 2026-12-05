import { useEffect, useRef, useState } from 'react'
import { requestAllocation } from '../services/api.js'

export function useAllocation({ scenario, revision, ready, busy, refresh }, connectionStatus, reasoningReady, allocationEvent) {
  const [cached, setCached] = useState(null)
  const [comparison, setComparison] = useState(null)
  const [request, setRequest] = useState(null)
  const active = useRef(null)
  const requestVersion = useRef(0)
  const id = scenario?.id ?? null
  const online = connectionStatus === 'online'
  const matches = (item) => item?.scenario_id === id && item?.revision === revision

  useEffect(() => {
    if (!online || !ready || !id) return
    const controller = new AbortController()
    const version = requestVersion.current
    const frame = requestAnimationFrame(async () => {
      try {
        const state = await requestAllocation('', controller.signal)
        if (controller.signal.aborted || version !== requestVersion.current) return
        if (state.scenario_id === id && state.revision === revision) setCached(state)
        else await refresh()
      } catch (error) {
        if (!controller.signal.aborted && version === requestVersion.current) {
          setRequest({ scenario_id: id, revision, error: error.message })
        }
      }
    })
    return () => {
      cancelAnimationFrame(frame)
      controller.abort()
    }
  }, [allocationEvent, id, online, ready, revision, refresh])

  useEffect(() => () => active.current?.abort(), [])

  async function run(action, options) {
    if (!online || !ready || !id || busy || active.current) return null
    const controller = new AbortController()
    active.current = controller
    requestVersion.current += 1
    const expected = { scenario_id: id, revision }
    setRequest({ ...expected, pending: action })
    try {
      const result = await requestAllocation(action, controller.signal, { ...expected, ...options })
      if (controller.signal.aborted) return null
      requestVersion.current += 1
      if (action === 'compare') setComparison(result)
      else setCached(result)
      await refresh()
      setRequest(null)
      return result
    } catch (error) {
      if (controller.signal.aborted) return null
      // A lost response can follow publication. Read current state without replaying the action.
      try {
        const state = await requestAllocation('', controller.signal)
        if (!controller.signal.aborted) setCached(state)
        await refresh()
      } catch {
        // The original failure remains visible and the operator can retry.
      }
      if (!controller.signal.aborted) setRequest({ ...expected, error: error.message })
      return null
    } finally {
      if (active.current === controller) active.current = null
    }
  }

  const current = online && ready && matches(cached) ? cached : null
  return {
    state: {
      scenario_id: id,
      revision,
      status: current?.status ?? (id ? cached?.plan ? 'invalidated' : 'required' : 'no_scenario'),
      reasoning_ready: Boolean(reasoningReady || current?.reasoning_ready),
      plan: current?.plan ?? null,
    },
    compare: () => run('compare'),
    solve: (mode) => run('solve', { mode }),
    accept: (planId) => run('accept', { plan_id: planId }),
    clear: (planId) => run('clear', { plan_id: planId }),
    comparison: online && ready && matches(comparison) ? comparison : null,
    busy: request?.pending ?? '',
    error: matches(request) ? request.error : '',
    canRun: Boolean(id && online && ready && !busy && !request?.pending),
  }
}
