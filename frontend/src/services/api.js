const configuredUrl = import.meta.env.VITE_API_BASE_URL?.trim()
const apiBaseUrl = (configuredUrl || 'http://localhost:8000').replace(/\/+$/, '')

class ApiResponseError extends Error {
  constructor(message, status) {
    super(message)
    this.status = status
  }
}

export function needsScenarioRefresh(error) {
  return error.name === 'ScenarioTransportError' || error.status === 404 || error.status === 409 || error.status >= 500
}

async function getJson(path, signal, method = 'GET', body, timeout = 5000) {
  const response = await fetch(`${apiBaseUrl}${path}`, {
    method,
    cache: 'no-store',
    headers: body ? { Accept: 'application/json', 'Content-Type': 'application/json' } : { Accept: 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.any([signal, AbortSignal.timeout(timeout)]),
  })

  if (!response.ok) {
    const { detail } = await response.json().catch(() => ({}))
    const message = typeof detail === 'string' ? detail : Array.isArray(detail)
      ? detail.map((item) => `${item.loc.at(-1)}: ${item.msg}`).join(' · ')
      : `API request to ${path} returned HTTP ${response.status}`
    throw new ApiResponseError(message, response.status)
  }

  return response.json()
}

export async function requestScenario(path, method, body, signal) {
  try {
    const snapshot = await getJson(`/api/scenario${path}`, signal, method, body, 10000)
    if (!Array.isArray(snapshot?.hospitals)) {
      throw new ApiResponseError('FastAPI is using an older scenario response. Restart the backend to apply the Module 03 update.', 409)
    }
    return snapshot
  } catch (error) {
    if (error instanceof TypeError || error instanceof SyntaxError || error.name === 'TimeoutError') {
      const message = error.name === 'TimeoutError'
        ? 'The scenario request timed out waiting for FastAPI.'
        : 'The browser did not receive a usable response from FastAPI.'
      const transport = new Error(message, { cause: error })
      transport.name = 'ScenarioTransportError'
      throw transport
    }
    throw error
  }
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

export function requestReasoning(path, signal, expected) {
  return getJson(`/api/ai/${path}`, signal, expected ? 'POST' : 'GET', expected, 10000)
}

export function requestAllocation(action, signal, body) {
  const path = action ? `/api/ai/allocation/${action}` : '/api/ai/allocation'
  return getJson(path, signal, body ? 'POST' : 'GET', body, 30000)
}

export function getDashboard(signal) {
  return getJson('/api/dashboard', signal)
}
