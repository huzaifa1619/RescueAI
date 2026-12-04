const configuredUrl = import.meta.env.VITE_API_BASE_URL?.trim()
const apiBaseUrl = (configuredUrl || 'http://localhost:8000').replace(/\/+$/, '')

async function getJson(path, signal) {
  const response = await fetch(`${apiBaseUrl}${path}`, {
    cache: 'no-store',
    headers: { Accept: 'application/json' },
    signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
  })

  if (!response.ok) {
    throw new Error(`API request to ${path} returned HTTP ${response.status}`)
  }

  return response.json()
}

export async function getBackendHealth(signal) {
  const health = await getJson('/api/health', signal)
  if (health?.status !== 'online' || health.service !== 'RescueAI Backend' ||
      typeof health.version !== 'string' || health.module !== '00') {
    throw new Error('Unexpected RescueAI health response')
  }

  return health
}

export async function getCity(signal) {
  const city = await getJson('/api/city', signal)
  if (typeof city?.name !== 'string' || !city.graph?.nodes?.length || !Array.isArray(city.graph.roads) ||
    !['buildings', 'open_spaces', 'hospitals', 'rescue_stations', 'rescue_vehicles'].every((key) => Array.isArray(city[key]))) {
    throw new Error('Unexpected city response')
  }
  return city
}
