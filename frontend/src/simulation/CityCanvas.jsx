import { useEffect, useRef, useState } from 'react'

export default function CityCanvas({
  city, roadNetwork, reducedMotion, controller, onHover, onSelect, onZoom, onReady, scenario, mode, onEdit,
  priorities, allocations, routes, focusId, focusType, execution,
}) {
  const host = useRef(null)
  const [attempt, setAttempt] = useState(0)
  const [status, setStatus] = useState('loading')

  useEffect(() => {
    const abort = new AbortController()
    const target = host.current
    let renderer
    import('./createCityRenderer.js')
      .then(({ createCityRenderer }) => {
        if (abort.signal.aborted) return null
        return createCityRenderer({ host: target, city, onHover, onSelect, onZoom, signal: abort.signal })
      })
      .then((instance) => {
        if (!instance) return
        if (abort.signal.aborted) {
          instance.destroy()
          return
        }
        renderer = instance
        controller.current = instance
        setStatus('ready')
        onReady(true)
      })
      .catch(() => {
        if (!abort.signal.aborted) setStatus('error')
      })

    return () => {
      abort.abort()
      controller.current = null
      renderer?.destroy()
    }
  }, [city, controller, onHover, onReady, onSelect, onZoom, attempt])

  useEffect(() => {
    if (status === 'ready') controller.current?.configure({
      roadNetwork, reducedMotion, currentScenario: scenario, mode, onEdit, priorities, allocations, routes, execution,
    })
  }, [status, controller, roadNetwork, reducedMotion, scenario, mode, onEdit, priorities, allocations, routes, execution])

  useEffect(() => {
    if (status === 'ready' && focusId) controller.current?.focusEntity(focusType, focusId)
  }, [status, controller, focusId, focusType])

  return (
    <>
      <div className="city-canvas-host" ref={host} />
      {status === 'loading' && <p className="city-map-state" role="status">Drawing {city.name}…</p>}
      {status === 'error' && (
        <div className="city-map-state">
          <p role="alert">Could not initialize the city renderer.</p>
          <button className="command-button" type="button" onClick={() => {
            setStatus('loading')
            setAttempt((value) => value + 1)
          }}>Retry renderer</button>
        </div>
      )}
    </>
  )
}
