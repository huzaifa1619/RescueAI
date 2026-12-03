const configuredUrl = import.meta.env.VITE_API_BASE_URL?.trim()
const apiBaseUrl = (configuredUrl || 'http://localhost:8000').replace(/\/+$/, '')

export async function getBackendHealth(signal) {
  const response = await fetch(`${apiBaseUrl}/api/health`, {
    cache: 'no-store',
    headers: { Accept: 'application/json' },
    signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
  })

  if (!response.ok) {
    throw new Error(`Health endpoint returned HTTP ${response.status}`)
  }

  const health = await response.json()
  if (health?.status !== 'online' || health.service !== 'RescueAI Backend' ||
      typeof health.version !== 'string' || health.module !== '00') {
    throw new Error('Unexpected RescueAI health response')
  }

  return health
}
