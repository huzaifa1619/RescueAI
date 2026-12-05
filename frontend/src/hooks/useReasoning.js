import { useEffect, useRef, useState } from 'react'
import { requestReasoning } from '../services/api.js'

export function useReasoning({ scenario, revision, ready, busy, refresh }, connectionStatus, reasoningEvent) {
  const [cached, setCached] = useState(null)
  const [preview, setPreview] = useState(null)
  const [request, setRequest] = useState(null)
  const current = useRef(null)
  const id = scenario?.id
  const online = connectionStatus === 'online'
  const matches = (item) => item?.scenario_id === id && item?.revision === revision

  useEffect(() => {
    const controller = new AbortController()
    if (!id || !ready || !online) return
    const frame = requestAnimationFrame(async () => {
      try {
        const state = await requestReasoning('reasoning', controller.signal)
        if (controller.signal.aborted) return
        if (state.scenario_id !== id || state.revision !== revision) {
          await refresh()
        } else if (state.result) {
          setCached(state.result)
        } else {
          setPreview(state)
        }
      } catch {
        // The operator can retry the explicit inference action.
      }
    })
    return () => {
      cancelAnimationFrame(frame)
      controller.abort()
    }
  }, [id, revision, ready, online, refresh, reasoningEvent])

  useEffect(() => () => current.current?.abort(), [])

  async function run() {
    if (current.current || !id || !ready || !online || busy) return null
    const controller = new AbortController()
    current.current = controller
    const expected = { scenario_id: id, revision }
    setRequest({ ...expected, pending: true })
    try {
      const result = await requestReasoning('reason', controller.signal, expected)
      if (controller.signal.aborted) return null
      setCached(result)
      await refresh()
      setRequest(null)
      return result
    } catch (error) {
      if (controller.signal.aborted) return null
      if (error.status === 409) await refresh()
      setRequest({ ...expected, error: error.message || 'Could not contact the reasoning service.' })
      return null
    } finally {
      if (current.current === controller) current.current = null
    }
  }

  return {
    run,
    result: online && ready && matches(cached) ? cached : null,
    observed: online && ready && matches(preview) ? preview.observed : null,
    pending: Boolean(request?.pending),
    error: matches(request) ? request.error : '',
    canRun: Boolean(id && ready && online && !busy && !request?.pending),
  }
}
