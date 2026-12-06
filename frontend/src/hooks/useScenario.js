import { useCallback, useEffect, useRef, useState } from 'react'
import { needsScenarioRefresh, requestScenario } from '../services/api.js'

const empty = { scenario: null, events: [], revision: 0 }

export function useScenario(connectionStatus) {
  const [snapshot, setSnapshot] = useState(empty)
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const pending = useRef(null)

  const run = useCallback(async (path = '', method = 'GET', body, showBusy = true) => {
    if (pending.current) return null
    const controller = new AbortController()
    pending.current = controller
    if (showBusy) {
      setBusy(true)
      setError('')
    }
    try {
      const result = await requestScenario(path, method, body, controller.signal)
      controller.signal.throwIfAborted()
      setSnapshot((current) => Number.isInteger(result.revision) && current.revision === result.revision &&
        current.scenario?.id === result.scenario?.id ? { ...result, scenario: current.scenario } : result)
      setReady(true)
      setError('')
      return result
    } catch (failure) {
      if (controller.signal.aborted) return null
      if (method === 'GET') {
        setReady(false)
        setError(`${failure.message} Retry scenario status before editing.`)
      } else if (needsScenarioRefresh(failure)) {
        // A request can commit on the server before a connection failure reaches the browser.
        // Read the authoritative snapshot and never replay a mutation automatically.
        setReady(false)
        setError(`${failure.message} Checking current scenario…`)
        try {
          const fresh = await requestScenario('', 'GET', undefined, controller.signal)
          controller.signal.throwIfAborted()
          setSnapshot(fresh)
          setReady(true)
          setError(`${failure.message} Current scenario refreshed. Review it before repeating the action.`)
        } catch {
          if (!controller.signal.aborted) {
            setError(`${failure.message} Scenario state is unconfirmed. Retry scenario status before editing.`)
          }
        }
      } else {
        setError(failure.message)
      }
      return null
    } finally {
      if (pending.current === controller) {
        pending.current = null
        if (showBusy) setBusy(false)
      }
    }
  }, [])

  useEffect(() => {
    if (connectionStatus !== 'online') return
    const frame = requestAnimationFrame(() => run('', 'GET', undefined, false))
    return () => cancelAnimationFrame(frame)
  }, [connectionStatus, run])

  useEffect(() => () => {
    pending.current?.abort()
    pending.current = null
  }, [])

  const refresh = useCallback(() => run('', 'GET', undefined, false), [run])

  return {
    ...snapshot, ready: ready && connectionStatus === 'online', busy, error, refresh,
    retry: () => run(),
    generate: (config) => run('/generate', 'POST', config),
    reset: () => run('/reset', 'POST'),
    changeRoad: (id, blocked) => run(`/roads/${encodeURIComponent(id)}`, 'PATCH', { blocked }),
    addVictim: (location, severity) => run('/victims', 'POST', { location, severity }),
    removeVictim: (id) => run(`/victims/${encodeURIComponent(id)}`, 'DELETE'),
    clearError: () => { if (ready) setError('') },
  }
}
