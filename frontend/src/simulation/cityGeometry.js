export function project({ x, y }, height = 0) {
  return { x: x - y, y: (x + y) * 0.54 - height }
}

export function unproject({ x, y }) {
  const sum = y / 0.54
  return { x: (sum + x) / 2, y: (sum - x) / 2 }
}

export function footprint(x, y, width, depth, height = 0) {
  return [
    project({ x, y }, height),
    project({ x: x + width, y }, height),
    project({ x: x + width, y: y + depth }, height),
    project({ x, y: y + depth }, height),
  ]
}

export function inside(point, polygon) {
  let hit = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i]
    const b = polygon[j]
    if ((a.y > point.y) !== (b.y > point.y) &&
        point.x < (b.x - a.x) * (point.y - a.y) / (b.y - a.y) + a.x) {
      hit = !hit
    }
  }
  return hit
}

export function along(a, b, t, side = 0) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const length = Math.hypot(dx, dy)
  return { x: a.x + dx * t - dy / length * side, y: a.y + dy * t + dx / length * side }
}

export function segmentDistance(point, a, b) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const t = Math.min(1, Math.max(0, ((point.x - a.x) * dx + (point.y - a.y) * dy) / (dx * dx + dy * dy)))
  return Math.hypot(point.x - a.x - dx * t, point.y - a.y - dy * t)
}
