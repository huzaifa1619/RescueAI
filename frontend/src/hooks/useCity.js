import { useEffect, useState } from 'react'
import { getCity } from '../services/api.js'

const pending = { status: 'loading', data: null }

export function useCity() {
  const [request, setRequest] = useState(pending)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    getCity(controller.signal).then((data) => {
      if (!controller.signal.aborted) setRequest({ status: 'ready', data })
    }).catch(() => {
      if (!controller.signal.aborted) setRequest({ status: 'error', data: null })
    })
    return () => controller.abort()
  }, [attempt])

  return {
    ...request,
    retry() {
      setRequest(pending)
      setAttempt((value) => value + 1)
    },
  }
}
