import { useEffect, useRef, useState } from 'react'
import { requestReasoning } from '../services/api.js'

const requestRouting = (action, signal, body) => requestReasoning(action ? `routing/${action}` : 'routing', signal, body)

export function useRouting({ scenario, revision, ready, busy, refresh }, connection, allocation) {
  const [cached, setCached] = useState(null)
  const [comparison, setComparison] = useState(null)
  const [request, setRequest] = useState(null)
  const active = useRef(null)
  const version = useRef(0)
  const id = scenario?.id ?? null
  const allocationId = allocation.status === 'accepted' ? allocation.plan.id : null
  const online = connection === 'online'
  const matches = (item) => item?.scenario_id === id && item?.revision === revision && item?.allocation_id === allocationId

  useEffect(() => {
    if (!online || !ready) return
    const controller = new AbortController()
    const expectedVersion = version.current
    requestRouting('', controller.signal).then((result) => {
      if (controller.signal.aborted || version.current !== expectedVersion) return
      setCached(result)
      if (result.scenario_id !== id || result.revision !== revision) void refresh()
    }).catch((error) => {
      if (!controller.signal.aborted && version.current === expectedVersion) {
        setRequest({ scenario_id: id, revision, allocation_id: allocationId, error: error.message })
      }
    })
    return () => controller.abort()
  }, [allocationId, id, online, ready, refresh, revision])

  useEffect(() => () => active.current?.abort(), [])

  const canRun = Boolean(online && ready && allocationId && !busy && !request?.pending)
  const state = online && ready && matches(cached) ? cached : null
  const plan = state?.plan ?? null

  async function run(action, extra) {
    if (!canRun || active.current) return null
    const controller = new AbortController()
    active.current = controller
    version.current += 1
    const expected = { scenario_id: id, revision, allocation_id: allocationId }
    setRequest({ ...expected, pending: action })
    try {
      const result = await requestRouting(action, controller.signal, { ...expected, ...extra })
      if (controller.signal.aborted) return null
      version.current += 1
      if (action === 'compare') setComparison(result)
      else {
        setCached(result)
        if (action !== 'accept') setComparison(null)
        await refresh()
      }
      setRequest(null)
      return result
    } catch (error) {
      if (controller.signal.aborted) return null
      // A lost response can follow publication. Recover state without repeating the request.
      try {
        const result = await requestRouting('', controller.signal)
        if (!controller.signal.aborted) setCached(result)
        await refresh()
      } catch {
        // Keep the original error available for the operator.
      }
      if (!controller.signal.aborted) setRequest({ ...expected, error: error.message })
      return null
    } finally {
      if (active.current === controller) active.current = null
    }
  }

  return {
    allocationId, canRun, plan,
    status: state?.status ?? (cached?.plan ? 'invalidated' : allocationId ? 'ready' : 'no_accepted_allocation'),
    comparison: online && ready && matches(comparison) ? comparison : null,
    busy: request?.pending ?? '',
    error: matches(request) ? request.error : '',
    solve: (algorithm) => run('solve', { algorithm }),
    compare: () => run('compare'),
    accept: () => run('accept', { plan_id: plan?.id }),
    clear: () => run('clear', { plan_id: plan?.id }),
  }
}
