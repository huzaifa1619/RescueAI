import { useEffect, useState } from 'react'
import { requestReasoning } from '../../services/api.js'

export function useConstraints() {
  const [constraints, setConstraints] = useState(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    requestReasoning('allocation/constraints', controller.signal).then((data) => {
      if (controller.signal.aborted) return
      setConstraints(data)
      setError('')
    }).catch((failure) => {
      if (!controller.signal.aborted) setError(failure.message || 'Could not load constraints.')
    })
    return () => controller.abort()
  }, [attempt])

  return { constraints, error, retry() { setError(''); setAttempt((value) => value + 1) } }
}
