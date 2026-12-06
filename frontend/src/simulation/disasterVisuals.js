import { Container, Graphics, Text } from 'pixi.js'
import { along, footprint, project } from './cityGeometry.js'
import { createFloodSurface } from './floodSurface.js'

const colorBySeverity = { critical: 0xfc5260, moderate: 0xffaa49, minor: 0xf5df65 }
const levelSize = { low: 0.78, medium: 1, high: 1.28 }
const TAU = Math.PI * 2

function polygon(g, points, color, alpha = 1) {
  g.poly(points.flatMap(({ x, y }) => [x, y]), true).fill({ color, alpha })
}

function line(g, points, color, width, alpha = 1) {
  g.moveTo(points[0].x, points[0].y)
  for (const point of points.slice(1)) g.lineTo(point.x, point.y)
  g.stroke({ color, width, alpha })
}

function strip(road, half, start = 0, end = 1) {
  const { a, b } = road
  return [along(a, b, start, -half), along(a, b, end, -half),
    along(a, b, end, half), along(a, b, start, half)].map((point) => project(point))
}

function crack(g, points, width = 1.1) {
  line(g, points.map(({ x, y }) => ({ x: x + 0.65, y: y + 0.55 })), 0xe8b989, width * 0.85, 0.9)
  line(g, points, 0x322635, width)
}

function quakeDamage(g, building, level) {
  const { location: { x, y }, width, depth, height } = building
  const strength = levelSize[level]
  const pt = (dx, dy, z = height) => project({ x: x + dx * width, y: y + dy * depth }, z)
  crack(g, [pt(-0.47, -0.27), pt(-0.2, -0.14), pt(-0.12, 0.15), pt(0.12, 0.25), pt(0.24, 0.49)], 1.35)
  crack(g, [pt(0.24, 0.5), pt(0.1, 0.5, height * 0.69), pt(0.19, 0.5, height * 0.46),
    pt(-0.02, 0.5, height * 0.2)], 1.35)
  crack(g, [pt(-0.12, 0.15), pt(-0.38, 0.28), pt(-0.43, 0.38)], 0.7)
  if (level !== 'low') {
    polygon(g, [pt(0.08, 0.14), pt(0.49, 0.17), pt(0.49, 0.49), pt(0.29, 0.49)], 0x453b40)
    polygon(g, [pt(0.27, 0.35, height - 3), pt(0.48, 0.2, height - 4),
      pt(0.48, 0.48, height - 5), pt(0.32, 0.48, height - 5)], 0x796b68)
    line(g, [pt(0.08, 0.14), pt(0.49, 0.17), pt(0.49, 0.49)], 0xc3a58e, 0.75)
  }
  for (let i = 0; i < Math.round(7 * strength); i += 1) {
    const p = pt(-0.36 + (i % 5) * 0.2, 0.52 + (i % 3) * 0.075, 0)
    const size = 1.25 + (i % 3) * 0.65
    polygon(g, [{ x: p.x - size, y: p.y }, { x: p.x + size * 0.3, y: p.y - size },
      { x: p.x + size, y: p.y - 0.5 }, { x: p.x + size * 0.55, y: p.y + size * 0.6 }],
    i % 2 ? 0x968678 : 0x655959)
  }
}

function floodDamage(g, building, level) {
  const { location: { x, y }, width, depth } = building
  const bounds = footprint(x - width / 2, y - depth / 2, width, depth)
  const high = footprint(x - width / 2, y - depth / 2, width, depth, 2 + levelSize[level] * 2.7)
  for (const [a, b] of [[1, 2], [2, 3]]) {
    polygon(g, [bounds[a], bounds[b], high[b], high[a]], 0x37bfe9, 0.52)
    line(g, [high[a], high[b]], 0x9ce9ff, 0.76, 0.85)
  }
}

function fireDamage(g, building) {
  const { location: { x, y }, width, depth, height } = building
  const roof = footprint(x - width * 0.33, y - depth * 0.34, width * 0.67, depth * 0.67, height)
  polygon(g, roof, 0x2c252e, 0.87)
  const at = (dx, z) => project({ x: x + dx * width, y: y + depth / 2 }, z)
  polygon(g, [at(-0.38, height), at(0.37, height), at(0.31, height * 0.45),
    at(-0.16, height * 0.33), at(-0.36, height * 0.69)], 0x30252b, 0.78)
  for (let cell = 0; cell < 4; cell += 1) {
    const dx = -0.28 + (cell % 2) * 0.27
    const z = height * (0.51 + Math.floor(cell / 2) * 0.21)
    line(g, [at(dx, z), at(dx + 0.1, z)], 0xff823d, 2.3, 0.92)
    line(g, [at(dx + 0.02, z + 0.1), at(dx + 0.077, z + 0.1)], 0xffdc8a, 0.92, 0.94)
  }
}

const impactPainters = { earthquake: quakeDamage, flood: floodDamage, fire: fireDamage }

function paintObstruction(g, road, type) {
  const { a, b, value } = road
  polygon(g, strip(road, value.width * 0.48, 0.17, 0.83), 0xc92f47, 0.27)
  const edgeA = project(along(a, b, 0.18))
  const edgeB = project(along(a, b, 0.82))
  line(g, [edgeA, edgeB], 0xff6a66, 1.4, 0.75)
  for (const fraction of [0.35, 0.65]) {
    const left = along(a, b, fraction, -value.width * 0.47)
    const right = along(a, b, fraction, value.width * 0.47)
    const ends = [project(left, 2), project(right, 2)]
    line(g, [project(left), ends[0]], 0xffb161, 1.15)
    line(g, [project(right), ends[1]], 0xffb161, 1.15)
    line(g, ends, 0x3b2530, 3)
    line(g, ends, 0xff884a, 2.05)
    for (let t = 0.1; t < 0.9; t += 0.25) {
      line(g, [along(...ends, t), along(...ends, t + 0.11)], 0xffe1ac, 1.15)
    }
  }
  const middle = project(along(a, b, 0.5), 3.7)
  if (type === 'earthquake') {
    crack(g, [-0.55, -0.29, -0.07, 0.2, 0.55].map((side, index) =>
      project(along(a, b, 0.49 + (index % 2) * 0.08, side * value.width))), 1.4)
  }
  polygon(g, [{ x: middle.x, y: middle.y - 4 }, { x: middle.x + 4, y: middle.y + 3 },
    { x: middle.x - 4, y: middle.y + 3 }], 0xffaa51)
  line(g, [{ x: middle.x, y: middle.y - 1.8 }, { x: middle.x, y: middle.y + 0.8 }], 0x59303b, 0.9)
  g.circle(middle.x, middle.y + 1.9, 0.45).fill(0x59303b)
}

function flame(g, p, size, sway) {
  g.ellipse(p.x, p.y, size * 0.86, size * 0.31).fill({ color: 0xff762d, alpha: 0.33 })
  polygon(g, [
    { x: p.x - size * 0.49, y: p.y }, { x: p.x - size * 0.27, y: p.y - size * 0.55 },
    { x: p.x - size * 0.18, y: p.y - size * 0.32 }, { x: p.x + size * sway, y: p.y - size },
    { x: p.x + size * 0.39, y: p.y - size * 0.46 }, { x: p.x + size * 0.53, y: p.y - size * 0.12 },
    { x: p.x + size * 0.25, y: p.y + size * 0.12 },
  ], 0xff692f, 0.94)
  polygon(g, [{ x: p.x - size * 0.23, y: p.y }, { x: p.x + size * 0.08, y: p.y - size * 0.63 },
    { x: p.x + size * 0.28, y: p.y - size * 0.17 }, { x: p.x + size * 0.1, y: p.y + size * 0.07 }],
  0xffd56c)
}

function createFireAnimation(layer, impacts) {
  const group = new Container()
  layer.addChild(group)
  const fires = impacts.map(({ building, level }, index) => {
    const p = project(building.location, building.height)
    const flames = Array.from({ length: 3 }, (_, cell) => {
      const shape = new Graphics()
      flame(shape, { x: 0, y: 0 }, 1, 0.08)
      shape.position.set(p.x + (cell - 1) * 4.2, p.y + (cell % 2) * 2.6)
      group.addChild(shape)
      return shape
    })
    const particles = Array.from({ length: 4 }, (_, cell) => {
      const smoke = new Graphics().ellipse(0, 0, 1, 0.78).fill(cell % 2 ? 0x838992 : 0x535969)
      const ember = new Graphics().circle(0, 0, 0.72).fill(0xffac4a)
      group.addChild(smoke, ember)
      return { smoke, ember }
    })
    return { p, size: 8.2 * levelSize[level], flames, particles, index }
  })
  return {
    frame(time) {
      for (const { p, size, flames, particles, index } of fires) {
        flames.forEach((shape, cell) => {
          const phase = time * (7.8 + cell) + index * 2.4 + cell * 3
          shape.scale.set(size * (0.8 + Math.sin(phase) * 0.22))
          shape.skew.x = Math.cos(phase) * 0.19
        })
        particles.forEach(({ smoke, ember }, i) => {
          const phase = (time * 0.69 + i / 4 + index * 0.12) % 1
          smoke.scale.set(2.1 + phase * 5.5)
          smoke.position.set(p.x + phase * 10 + Math.sin(phase * 5 + i) * 2.1, p.y - 7 - phase * 25)
          smoke.alpha = (1 - phase) * 0.37
          ember.position.set(p.x - phase * 6 + i, p.y - phase * 16)
          ember.alpha = (1 - phase) * 0.85
        })
      }
    },
    destroy() { group.destroy({ children: true }) },
  }
}

function animateDust(g, impacts, time) {
  const remaining = Math.max(0, 1 - time / 4.2)
  if (!remaining) return
  impacts.forEach(({ building }, index) => {
    const p = project({ x: building.location.x, y: building.location.y + building.depth * 0.48 })
    for (let cell = 0; cell < 4; cell += 1) {
      const angle = cell * 1.8 + index
      const reach = 2 + time * (1.4 + cell * 0.3)
      g.ellipse(p.x + Math.cos(angle) * reach, p.y + Math.sin(angle) * reach * 0.52 - time * 1.6,
        2.4 + time * 0.8 + cell * 0.6, 1.5 + time * 0.52)
        .fill({ color: 0xc1a687, alpha: remaining * (0.34 - cell * 0.035) })
    }
  })
}

function zoneBoundary(g, zone, color) {
  const points = Array.from({ length: 31 }, (_, index) => {
    const angle = index / 30 * TAU
    const radius = zone.radius * (0.86 + Math.sin(angle * 3 + 1) * 0.12)
    return project({ x: zone.location.x + Math.cos(angle) * radius, y: zone.location.y + Math.sin(angle) * radius })
  })
  polygon(g, points, color, 0.09)
  for (let i = 0; i + 1 < points.length; i += 2) line(g, points.slice(i, i + 2), color, 0.9, 0.46)
}

const VICTIM_RADIUS = 7.5
const VICTIM_STROKE = 1.65
const VICTIM_SCALE = 1.5

function victimMarker(item) {
  const color = colorBySeverity[item.severity]
  const shape = new Graphics()
  shape.circle(0, 0, VICTIM_RADIUS).fill(0x112538).stroke({ color, width: VICTIM_STROKE })
  shape.circle(0, -2.6, 1.55).fill(color)
  line(shape, [{ x: -3.4, y: -0.15 }, { x: 0, y: 0.7 }, { x: 3.4, y: -0.15 }], color, 1.3)
  line(shape, [{ x: -2.2, y: 4.6 }, { x: 0, y: 1 }, { x: 2.2, y: 4.6 }], color, 1.4)
  const label = new Text({
    text: item.id.replace('VIC-', 'P'), resolution: 2,
    style: { fill: color, fontFamily: 'Segoe UI, sans-serif', fontSize: 8, fontWeight: '700',
      stroke: { color: 0x092234, width: 2.2 } },
  })
  label.anchor.set(0.5, 0)
  label.position.set(0, 8)
  const marker = new Container()
  const priority = new Graphics()
  const allocation = new Graphics()
  marker.addChild(priority, shape, label, allocation)
  return { marker, priority, allocation, base: project(item.location), type: 'victim', value: item, anchor: null }
}

const priorityColors = { P1: 0xff5367, P2: 0xff924d, P3: 0xffd063, P4: 0x74e0ba }

export function createDisasterVisuals({ terrain, damage, markers, city, roads, impactSlots }) {
  const ground = new Graphics()
  const waterLayer = new Container()
  const animation = new Graphics()
  const obstruction = new Graphics()
  const markerLinks = new Graphics()
  const markerGroup = new Container()
  terrain.addChild(ground, waterLayer, obstruction)
  damage.addChild(animation)
  markers.addChild(markerLinks, markerGroup)

  const roadLookup = new Map(roads.map((road) => [road.value.id, road]))
  const xs = city.graph.nodes.map(({ location }) => location.x)
  const ys = city.graph.nodes.map(({ location }) => location.y)
  const groundBounds = {
    left: Math.min(...xs) - 8.5, right: Math.max(...xs) + 8.5,
    top: Math.min(...ys) - 8.5, bottom: Math.max(...ys) + 8.5,
  }
  const buildings = new Map(city.buildings.map((building) => [building.id, building]))
  const protectedPoints = [
    ...city.rescue_vehicles.map(({ location }) => project(location, 5)),
    ...city.hospitals.map(({ building_id }) => {
      const building = buildings.get(building_id)
      return project(building.location, building.height)
    }),
  ]
  let current = null
  let impacts = []
  let water = null
  let fire = null
  let lastScale
  let lastBlocked
  let victims = []
  const effectColors = { earthquake: 0xe1a365, fire: 0xff8052 }

  function arrange(scale) {
    if (lastScale === scale) return
    lastScale = scale
    markerLinks.clear()
    const occupied = protectedPoints.map((point) => ({
      x: point.x * scale, y: point.y * scale, halfWidth: 14, halfHeight: 10,
    }))
    // Leave room for the ID label, priority ring and allocation badge as well as the icon.
    const halfWidth = 15 * VICTIM_SCALE
    const halfHeight = 17 * VICTIM_SCALE
    const labelOffset = 2 * VICTIM_SCALE
    for (const item of victims) {
      const center = { x: item.base.x, y: item.base.y - 9 * VICTIM_SCALE / scale }
      let chosen = center
      let available = false
      for (let step = 0; step < 41 && !available; step += 1) {
        const angle = (step - 1) * Math.PI / 5
        const radius = step === 0 ? 0 : (1 + Math.floor((step - 1) / 10)) * 24 / scale
        chosen = { x: center.x + Math.cos(angle) * radius, y: center.y + Math.sin(angle) * radius }
        available = occupied.every((box) =>
          Math.abs(box.x - chosen.x * scale) > box.halfWidth + halfWidth ||
          Math.abs(box.y - (chosen.y * scale + labelOffset)) > box.halfHeight + halfHeight)
      }
      occupied.push({ x: chosen.x * scale, y: chosen.y * scale + labelOffset, halfWidth, halfHeight })
      item.anchor = chosen
      item.radius = (VICTIM_RADIUS + VICTIM_STROKE / 2) * VICTIM_SCALE / scale
      item.marker.position.set(chosen.x, chosen.y)
      item.marker.scale.set(VICTIM_SCALE / scale)
      line(markerLinks, [item.base, chosen], colorBySeverity[item.value.severity], 0.9 / scale, 0.61)
    }
  }

  return {
    set(scenario, scale) {
      const replaced = current?.id !== scenario?.id
      current = scenario
      if (replaced) {
        ground.clear()
        animation.clear()
        for (const { building } of impacts) impactSlots.get(building.id).clear()
        water?.destroy()
        fire?.destroy()
        water = null
        fire = null
        lastBlocked = undefined
        impacts = scenario?.affected_buildings.map((impact) =>
          ({ building: buildings.get(impact.building_id), level: impact.level })) ?? []
        if (scenario) {
          if (scenario.disaster === 'flood') {
            water = createFloodSurface(waterLayer, scenario.flooded_road_ids.map((id) => roadLookup.get(id)),
              scenario.intensity, groundBounds)
          } else {
            for (const zone of scenario.zones) zoneBoundary(ground, zone, effectColors[scenario.disaster])
          }
          if (scenario.disaster === 'fire') fire = createFireAnimation(damage, impacts)
          impacts.forEach(({ building, level }) =>
            impactPainters[scenario.disaster](impactSlots.get(building.id), building, level))
        }
      }
      const blocked = scenario?.blocked_road_ids.join(',')
      if (replaced || blocked !== lastBlocked) {
        obstruction.clear()
        scenario?.blocked_road_ids.forEach((id) => paintObstruction(obstruction, roadLookup.get(id), scenario.disaster))
        lastBlocked = blocked
      }
      const old = new Map(replaced ? [] : victims.map((item) => [item.value.id, item]))
      const existing = victims
      victims = (scenario?.victims ?? []).filter((victim) => victim.status === 'waiting').map((victim) => {
        const item = old.get(victim.id)
        if (item) return item
        const fresh = victimMarker(victim)
        markerGroup.addChild(fresh.marker)
        return fresh
      })
      const retained = new Set(victims)
      for (const item of existing) {
        if (!retained.has(item)) item.marker.destroy({ children: true })
      }
      if (existing.length !== victims.length || victims.some((item, index) => item !== existing[index])) lastScale = undefined
      arrange(scale)
    },
    arrange,
    setPriorities(priorities) {
      for (const item of victims) {
        item.priority.clear()
        const color = priorityColors[priorities?.get(item.value.id)]
        if (color) {
          item.priority.circle(0, 0, 10.7).stroke({ color, width: 2.1 })
          item.priority.circle(0, -10.8, 2.5).fill(color).stroke({ color: 0x102333, width: 0.7 })
        }
      }
    },
    setAllocation(allocations) {
      for (const item of victims) {
        item.allocation.clear()
        const color = allocations?.get(item.value.id)
        if (color === undefined) continue
        const mark = item.allocation.poly([8, 5, 11, 2, 14, 5, 11, 8], true)
        if (color) mark.fill(color).stroke({ color: 0x142536, width: 0.9 })
        else mark.fill(0x142536).stroke({ color: 0xb2bec9, width: 1.05 })
      }
    },
    frame(time, age) {
      fire?.frame(time)
      water?.frame(time, age)
      if (current?.disaster === 'earthquake') {
        animation.clear()
        animateDust(animation, impacts, age)
      }
    },
    destroy() {
      water?.destroy()
      fire?.destroy()
    },
    victimAt(point) {
      return victims.findLast(({ anchor, radius }) => Math.hypot(point.x - anchor.x, point.y - anchor.y) <= radius)
    },
    findVictim(id) { return victims.find(({ value }) => value.id === id) },
  }
}
