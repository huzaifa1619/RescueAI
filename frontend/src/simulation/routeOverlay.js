import { Graphics, Text } from 'pixi.js'

export function drawRoutes(lines, routes, roads, blocked) {
  lines.clear()
  if (!routes?.length) return
  for (const route of routes) {
    for (const key of route.completed_roads ?? []) {
      const { from, to } = roads.get(key)
      lines.moveTo(from.x, from.y).lineTo(to.x, to.y).stroke({ color: route.color, width: 1.2, alpha: 0.3 })
    }
  }

  const sharedRoads = new Map()
  for (const { road_ids, ambulance_id } of routes) {
    for (const key of new Set(road_ids)) {
      if (!sharedRoads.has(key)) sharedRoads.set(key, [])
      sharedRoads.get(key).push(ambulance_id)
    }
  }
  for (const route of routes) {
    for (const [index, key] of route.road_ids.entries()) {
      if (blocked.has(key)) continue
      const { value, from, to } = roads.get(key)
      const forward = route.node_ids[index] === value.source
      const owners = sharedRoads.get(key)
      const length = Math.hypot(to.x - from.x, to.y - from.y)
      const offset = (owners.indexOf(route.ambulance_id) - (owners.length - 1) / 2) * 2.7
      const dx = (to.x - from.x) / length
      const dy = (to.y - from.y) / length
      const mid = (point, inset) => [point.x + dx * inset - dy * offset, point.y + dy * inset + dx * offset]
      lines.moveTo(from.x, from.y).lineTo(...mid(from, 6)).lineTo(...mid(to, -6)).lineTo(to.x, to.y)
        .stroke({ color: 0x122233, width: 3.2, alpha: 0.9 })
      lines.moveTo(from.x, from.y).lineTo(...mid(from, 6)).lineTo(...mid(to, -6)).lineTo(to.x, to.y)
        .stroke({ color: route.color, width: 1.95, alpha: 0.95 })
      const position = forward ? 0.58 : 0.42
      const [x, y] = mid(from, length * position)
      const sign = forward ? 1 : -1
      lines.poly([
        x + dx * 3.5 * sign, y + dy * 3.5 * sign,
        x - dx * 2.5 * sign - dy * 2.2, y - dy * 2.5 * sign + dx * 2.2,
        x - dx * 2.5 * sign + dy * 2.2, y - dy * 2.5 * sign - dx * 2.2,
      ], true).fill(route.color)
    }
  }
}

export function drawRouteStops(container, routes, locations) {
  container.removeChildren().forEach((child) => child.destroy())
  if (!routes?.length) return
  const collocated = new Map()
  for (const route of routes) {
    route.stops.forEach((stop, index) => {
      const { x, y } = locations.get(stop.node_id)
      if (!collocated.has(stop.node_id)) collocated.set(stop.node_id, { x, y, marks: [] })
      const label = stop.kind === 'origin' ? 'O' : stop.kind === 'hospital' ? 'H' : String(stop.number ?? index)
      collocated.get(stop.node_id).marks.push({ label, color: route.color })
    })
  }
  const graphics = new Graphics()
  container.addChild(graphics)
  for (const { x, y, marks } of collocated.values()) {
    marks.forEach(({ label, color }, index) => {
      const left = x + (index - (marks.length - 1) / 2) * 10
      const top = y - 9
      graphics.moveTo(x, y).lineTo(left, top).stroke({ color, width: 0.8, alpha: 0.9 })
      graphics.circle(left, top, 4.6).fill(0x122233).stroke({ color, width: 1.25 })
      const text = new Text({ text: label, resolution: 3, style: {
        fontFamily: 'Segoe UI, sans-serif', fontSize: 6.8, fontWeight: 'bold', fill: 0xf7fbff,
      } })
      text.anchor.set(0.5)
      text.position.set(left, top)
      container.addChild(text)
    })
  }
}
