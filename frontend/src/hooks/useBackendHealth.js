import { useEffect, useState } from 'react'
import { getBackendHealth } from '../services/api.js'

const pending = { status: 'checking', data: null }

export function useBackendHealth() {
  const [attempt, setAttempt] = useState(0)
  const [connection, setConnection] = useState(pending)

  useEffect(() => {
    const controller = new AbortController()

    getBackendHealth(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setConnection({ status: 'online', data })
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setConnection({ status: 'offline', data: null })
        }
      })

    return () => controller.abort()
  }, [attempt])

  function retry() {
    setConnection(pending)
    setAttempt((previous) => previous + 1)
  }

  return { ...connection, retry }
}
