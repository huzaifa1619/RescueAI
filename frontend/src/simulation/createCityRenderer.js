import { Application, Container } from 'pixi.js'
import { createCamera } from './cityCamera.js'
import { drawCity } from './cityDrawing.js'
import { unproject } from './cityGeometry.js'

export async function createCityRenderer({
  host, city, onHover, onSelect, onZoom, signal,
}) {
  const app = new Application()
  try {
    await app.init({
      autoStart: false, preference: ['webgl', 'canvas'], antialias: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2), autoDensity: true,
      background: 0x132638,
    })
  } catch (error) {
    if (app.renderer) app.destroy({ removeView: true }, { children: true })
    throw error
  }

  const destroy = () => app.destroy({ removeView: true }, { children: true })
  if (signal.aborted) {
    destroy()
    return null
  }

  const world = new Container()
  app.stage.addChild(world)
  let scene
  try {
    scene = drawCity(world, city)
  } catch (error) {
    destroy()
    throw error
  }

  const canvas = app.canvas
  canvas.className = 'city-canvas'
  canvas.tabIndex = 0
  canvas.setAttribute('aria-label', 'Interactive city map. Drag to pan and use the wheel or plus and minus to zoom.')
  host.appendChild(canvas)

  let active = null
  let hovered = null
  let drag = null
  let width = 0
  let height = 0
  const listeners = new AbortController()
  const options = { signal: listeners.signal }
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
  let reduceMotion = false
  let scenario = null
  let editMode = 'inspect'
  let edit
  let effectFrame = 0
  let lastDraw = 0
  let cameraPosition = { x: 0, y: 0 }
  let showNetwork = false
  let priorityMarkers = null
  let allocationMarkers = null
  let routeMarkers = null
  let executionState = null
  let agents = null
  let receivedAt = 0

  const camera = createCamera(scene.bounds, (view, x, y, fit) => {
    world.scale.set(view.scale)
    cameraPosition = { x, y }
    world.position.set(x, y)
    scene.cacheStatic(view.scale)
    if (scenario) {
      scene.effects.arrange(view.scale)
      scene.highlight(active, hovered)
    }
    scene.showIdentifiers(view.scale >= 1.8 && view.scale >= fit * 1.55)
    onZoom(Math.round(view.scale / fit * 100))
    app.render()
  })

  function updateMotion() {
    camera.setReducedMotion(reduceMotion || motion.matches)
    updateEffects()
  }

  function movementWindow() {
    // A slow playback tick can span more than one status poll.
    return executionState?.speed < 1 ? 100 / executionState.speed + 180 : 240
  }

  function hasMovingAgents(now) {
    return executionState?.status === 'running' && now - receivedAt < movementWindow() &&
      executionState.agents.some((agent) => agent.remaining_ms > 0)
  }

  function drawAgents(now, smooth) {
    scene.moveVehicles(agents, now, smooth, movementWindow())
    if (active?.type === 'vehicle' || hovered?.type === 'vehicle') scene.highlight(active, hovered)
  }

  function updateEffects() {
    cancelAnimationFrame(effectFrame)
    effectFrame = 0
    lastDraw = 0
    world.position.set(cameraPosition.x, cameraPosition.y)
    const reduced = reduceMotion || motion.matches
    const created = Date.parse(scenario?.created_at)
    const age = () => Math.max(0, (Date.now() - created) / 1000)
    if (!scenario) {
      app.render()
      return
    }

    scene.effects.frame(reduced ? 1.3 : performance.now() / 1000, reduced ? 4.3 : age())
    app.render()
    const animatedHazards = () => scenario.disaster !== 'earthquake' || age() < 4.2
    if (reduced || document.hidden || (!animatedHazards() && !hasMovingAgents(performance.now()))) return

    const interval = 1000 / 25
    function tick(now) {
      effectFrame = 0
      const elapsed = age()
      if (now - lastDraw >= interval) {
        lastDraw = now - (now - lastDraw) % interval
        if (scenario.disaster === 'earthquake') {
          const strength = Math.max(0, 1 - elapsed / 0.55) * 2.65
          world.position.set(cameraPosition.x + Math.sin(now * 0.073) * strength,
            cameraPosition.y + Math.cos(now * 0.084) * strength * 0.52)
        }
        if (animatedHazards()) scene.effects.frame(now / 1000, elapsed)
        if (executionState) drawAgents(now, true)
        app.render()
      }
      if (animatedHazards() || hasMovingAgents(now)) effectFrame = requestAnimationFrame(tick)
      else if (scenario.disaster === 'earthquake') {
        world.position.set(cameraPosition.x, cameraPosition.y)
        scene.effects.frame(now / 1000, 4.3)
        app.render()
      }
    }
    effectFrame = requestAnimationFrame(tick)
  }

  function resize() {
    const nextWidth = host.clientWidth
    const nextHeight = host.clientHeight
    if (!nextWidth || !nextHeight || (width === nextWidth && height === nextHeight)) return
    app.renderer.resize(nextWidth, nextHeight)
    camera.resize(nextWidth, nextHeight, !width)
    width = nextWidth
    height = nextHeight
  }

  function local(event) {
    const rect = canvas.getBoundingClientRect()
    return { x: event.clientX - rect.left, y: event.clientY - rect.top }
  }

  function paintSelection() {
    scene.highlight(active, hovered)
    app.render()
  }

  function hover(item) {
    if (hovered === item) return
    hovered = item
    canvas.style.cursor = editMode === 'inspect' ? (item ? 'pointer' : 'grab') : 'crosshair'
    onHover(scene.describe(item))
    paintSelection()
  }

  function pick(event) {
    const point = camera.toWorld(local(event))
    if (editMode === 'victim') return null
    return editMode === 'inspect' ? scene.hit(point, camera.scale) : scene.roadAt(point)
  }

  function select(item) {
    active = item
    paintSelection()
    onSelect(scene.describe(item))
  }

  canvas.addEventListener('wheel', (event) => {
    event.preventDefault()
    hover(null)
    const step = event.deltaMode ? 24 : 1
    camera.zoom(Math.exp(-Math.max(-200, Math.min(200, event.deltaY * step)) * 0.0018), local(event), false)
  }, { ...options, passive: false })

  canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || drag) return
    camera.stop()
    const point = local(event)
    drag = { id: event.pointerId, start: point, previous: point, moved: false }
    canvas.setPointerCapture(event.pointerId)
  }, options)

  canvas.addEventListener('pointermove', (event) => {
    if (!drag) {
      hover(pick(event))
      return
    }
    if (drag.id !== event.pointerId) return
    const point = local(event)
    if (!drag.moved && Math.hypot(point.x - drag.start.x, point.y - drag.start.y) < 4) return
    drag.moved = true
    hover(null)
    canvas.style.cursor = 'grabbing'
    camera.pan(point.x - drag.previous.x, point.y - drag.previous.y)
    drag.previous = point
  }, options)

  function release(event, cancelled = false) {
    if (drag?.id !== event.pointerId) return
    if (!drag.moved && !cancelled) {
      if (editMode === 'inspect') select(pick(event))
      else if (editMode === 'victim') edit({ location: unproject(camera.toWorld(local(event))) })
      else edit({ road: pick(event)?.value.id })
    }
    drag = null
    canvas.style.cursor = editMode === 'inspect' ? (hovered ? 'pointer' : 'grab') : 'crosshair'
  }

  canvas.addEventListener('pointerup', releaseEvent => release(releaseEvent), options)
  canvas.addEventListener('pointercancel', event => release(event, true), options)
  canvas.addEventListener('lostpointercapture', event => release(event, true), options)
  canvas.addEventListener('pointerleave', () => hover(null), options)
  canvas.addEventListener('keydown', (event) => {
    const actions = {
      '+': () => camera.zoom(1.25), '=': () => camera.zoom(1.25), '-': () => camera.zoom(0.8),
      '0': () => camera.fit(), ArrowUp: () => camera.pan(0, 28), ArrowDown: () => camera.pan(0, -28),
      ArrowLeft: () => camera.pan(28, 0), ArrowRight: () => camera.pan(-28, 0),
    }
    if (!actions[event.key]) return
    event.preventDefault()
    actions[event.key]()
  }, options)

  motion.addEventListener('change', updateMotion, options)
  document.addEventListener('visibilitychange', updateEffects, options)
  const observer = new ResizeObserver(resize)
  observer.observe(host)
  resize()

  return {
    zoomIn: () => camera.zoom(1.25),
    zoomOut: () => camera.zoom(0.8),
    fit: () => camera.fit(),
    clear: () => select(null),
    focusEntity(type, id) {
      const item = scene.findEntity(type, id)
      if (item) {
        select(item)
        camera.focus(item.base ?? item.anchor)
      }
    },
    configure({ roadNetwork, reducedMotion, currentScenario, mode, onEdit, priorities, allocations, routes, execution }) {
      edit = onEdit
      if (editMode !== mode) {
        editMode = mode
        hover(null)
        canvas.style.cursor = mode === 'inspect' ? 'grab' : 'crosshair'
      }
      const scenarioChanged = scenario !== currentScenario
      const newIncident = scenario?.id !== currentScenario?.id
      const motionChanged = reduceMotion !== reducedMotion
      const networkChanged = showNetwork !== roadNetwork
      const priorityChanged = priorityMarkers !== priorities
      const allocationChanged = allocationMarkers !== allocations
      const routeKey = routes?.map((route) => [route.ambulance_id, route.road_ids, route.completed_roads,
        route.stops.map((stop) => [stop.kind, stop.node_id, stop.number])].join(':')).join(';')
      const routesChanged = routeMarkers !== routeKey || scenarioChanged
      const executionChanged = executionState !== execution
      if (scenarioChanged) {
        scenario = currentScenario
        scene.setScenario(scenario, camera.scale)
        hover(null)
        if (newIncident) select(null)
        else if (active?.type === 'victim') select(scene.effects.findVictim(active.value.id) ?? null)
        else if (active) select(active)
      }
      if (priorityChanged || scenarioChanged) {
        priorityMarkers = priorities
        scene.effects.setPriorities(priorities)
      }
      if (allocationChanged || scenarioChanged) {
        allocationMarkers = allocations
        scene.setAllocation(allocations)
      }
      if (routesChanged) {
        routeMarkers = routeKey
        scene.setRoutes(routes)
      }
      if (executionChanged) {
        receivedAt = performance.now()
        const sameSlowSpeed = execution?.speed < 1 && execution.speed === executionState?.speed
        agents = execution ? new Map(execution.agents.map((agent) => {
          const previous = agents?.get(agent.id)
          const sameSegment = sameSlowSpeed && agent.road_id === previous?.road_id &&
            agent.remaining_ms > 0 && previous.remaining_ms > 0
          // Preserve the motion clock when a slow tick returns the same position again.
          const sampledAt = sameSegment
            ? Math.min(receivedAt, previous.sampledAt + Math.max(0, previous.remaining_ms - agent.remaining_ms))
            : receivedAt
          return [agent.id, { ...agent, sampledAt }]
        })) : null
        executionState = execution
        drawAgents(receivedAt, execution?.status === 'running' && !reducedMotion && !motion.matches)
      }
      reduceMotion = reducedMotion
      if (newIncident || motionChanged || (executionChanged && !effectFrame && hasMovingAgents(receivedAt))) updateMotion()
      showNetwork = roadNetwork
      scene.showNetwork(roadNetwork)
      if (!roadNetwork && active?.type === 'node') select(null)
      else if (scenarioChanged || networkChanged || priorityChanged || allocationChanged || routesChanged || executionChanged) app.render()
    },
    destroy() {
      camera.stop()
      cancelAnimationFrame(effectFrame)
      observer.disconnect()
      listeners.abort()
      scene.effects.destroy()
      destroy()
    },
  }
}
