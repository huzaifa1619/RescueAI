import { Application, Container } from 'pixi.js'
import { createCamera } from './cityCamera.js'
import { drawCity } from './cityDrawing.js'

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

  const camera = createCamera(scene.bounds, (view, x, y, fit) => {
    world.scale.set(view.scale)
    world.position.set(x, y)
    scene.showIdentifiers(view.scale >= 1.8 && view.scale >= fit * 1.55)
    onZoom(Math.round(view.scale / fit * 100))
    app.render()
  })

  function updateMotion() {
    camera.setReducedMotion(reduceMotion || motion.matches)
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
    canvas.style.cursor = item ? 'pointer' : 'grab'
    onHover(item ? { type: item.type, value: item.value } : null)
    paintSelection()
  }

  function pick(event) {
    return scene.hit(camera.toWorld(local(event)), camera.scale)
  }

  function select(item) {
    active = item
    paintSelection()
    onSelect(item ? { type: item.type, value: item.value } : null)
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
    if (!drag.moved && !cancelled) select(pick(event))
    drag = null
    canvas.style.cursor = hovered ? 'pointer' : 'grab'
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
  const observer = new ResizeObserver(resize)
  observer.observe(host)
  resize()

  return {
    zoomIn: () => camera.zoom(1.25),
    zoomOut: () => camera.zoom(0.8),
    fit: () => camera.fit(),
    clear: () => select(null),
    configure({ roadNetwork, reducedMotion }) {
      reduceMotion = reducedMotion
      updateMotion()
      scene.showNetwork(roadNetwork)
      if (!roadNetwork && active?.type === 'node') select(null)
      else app.render()
    },
    destroy() {
      camera.stop()
      observer.disconnect()
      listeners.abort()
      destroy()
    },
  }
}
