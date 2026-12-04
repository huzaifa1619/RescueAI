const clamp = (value, min, max) => Math.max(min, Math.min(max, value))

export function createCamera(bounds, apply) {
  const midpoint = { x: (bounds.left + bounds.right) / 2, y: (bounds.top + bounds.bottom) / 2 }
  const span = { x: bounds.right - bounds.left, y: bounds.bottom - bounds.top }
  let width = 1
  let height = 1
  let fitScale = 1
  let view = { ...midpoint, scale: 1 }
  let frame = 0
  let reducedMotion = false

  function draw(next) {
    view = next
    apply(view, width / 2 - view.x * view.scale, height / 2 - view.y * view.scale, fitScale)
  }

  function limit({ x, y, scale }) {
    const rangeX = Math.max(0, (span.x - width / scale) / 2)
    const rangeY = Math.max(0, (span.y - height / scale) / 2)
    return {
      x: clamp(x, midpoint.x - rangeX, midpoint.x + rangeX),
      y: clamp(y, midpoint.y - rangeY, midpoint.y + rangeY),
      scale,
    }
  }

  function stop() {
    cancelAnimationFrame(frame)
    frame = 0
  }

  function move(next, animate = false) {
    stop()
    const end = limit(next)
    if (!animate || reducedMotion) {
      draw(end)
      return
    }
    const start = view
    const started = performance.now()
    function advance(time) {
      const progress = Math.min(1, (time - started) / 155)
      const ease = 1 - (1 - progress) ** 3
      draw({
        x: start.x + (end.x - start.x) * ease,
        y: start.y + (end.y - start.y) * ease,
        scale: start.scale + (end.scale - start.scale) * ease,
      })
      frame = progress < 1 ? requestAnimationFrame(advance) : 0
    }
    frame = requestAnimationFrame(advance)
  }

  function toWorld({ x, y }) {
    return { x: view.x + (x - width / 2) / view.scale, y: view.y + (y - height / 2) / view.scale }
  }

  return {
    get scale() { return view.scale },
    resize(nextWidth, nextHeight, initial = false) {
      const zoom = initial ? 1 : view.scale / fitScale
      width = nextWidth
      height = nextHeight
      fitScale = Math.max(0.01, Math.min((width - 12) / span.x, (height - 12) / span.y))
      move({ ...view, scale: fitScale * zoom })
    },
    fit() { move({ ...midpoint, scale: fitScale }, true) },
    focus(point) { move({ ...point, scale: Math.max(view.scale, fitScale * 1.8) }, true) },
    zoom(factor, position = { x: width / 2, y: height / 2 }, animate = true) {
      const scale = clamp(view.scale * factor, fitScale, fitScale * 4)
      if (scale === view.scale) return
      const anchor = toWorld(position)
      move({
        x: anchor.x - (position.x - width / 2) / scale,
        y: anchor.y - (position.y - height / 2) / scale,
        scale,
      }, animate)
    },
    pan(dx, dy) { move({ x: view.x - dx / view.scale, y: view.y - dy / view.scale, scale: view.scale }) },
    setReducedMotion(value) {
      reducedMotion = value
      if (value && frame) move(view)
    },
    toWorld, stop,
  }
}
