import { Container, Graphics, Text } from 'pixi.js'
import { along, footprint, inside, project, segmentDistance } from './cityGeometry.js'
import { paintAmbulance } from './paintAmbulance.js'
import { createDisasterVisuals } from './disasterVisuals.js'
import { drawRoutes, drawRouteStops } from './routeOverlay.js'

const palette = {
  residential: [0x73869b, 0x4a647d, 0x314756, 0x8e9d9f],
  commercial: [0x526d88, 0x365673, 0x263f58, 0x7292a5],
  'high-rise': [0x527e92, 0x31516e, 0x253b54, 0x77a7b8],
  hospital: [0xc7dce6, 0x879eaf, 0x526d84, 0xf0faff],
  'rescue-station': [0x597887, 0x396374, 0x264457, 0x66b3bc],
}

function poly(g, points, color, border) {
  g.poly(points.flatMap(({ x, y }) => [x, y]), true).fill(color)
  if (border) g.stroke(border)
}

function line(g, a, b, color, width = 0.75, alpha = 1) {
  g.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ color, width, alpha })
}

function worldLine(g, a, b, color, width, alpha) {
  line(g, project(a), project(b), color, width, alpha)
}

function textLabel(value, x, y, color, fontSize) {
  const text = new Text({
    text: value, resolution: 3,
    style: { fill: color, fontFamily: 'Segoe UI, sans-serif', fontSize, fontWeight: '700',
      stroke: { color: 0x102030, width: 1.8 }, align: 'center' },
  })
  text.anchor.set(0.5)
  text.position.set(x, y)
  return text
}

const curb = 1.45

function roadSurface(a, b, halfWidth, from = 0, to = 1) {
  return [along(a, b, from, -halfWidth), along(a, b, to, -halfWidth),
    along(a, b, to, halfWidth), along(a, b, from, halfWidth)].map((p) => project(p))
}

function paintRoad(g, { a, b, value: road, entrance, exit, surface }) {
  const halfWidth = road.width / 2
  poly(g, roadSurface(a, b, halfWidth + curb), 0x657a83)
  poly(g, surface, 0x2c4151)
  for (const side of [-halfWidth, halfWidth]) {
    worldLine(g, along(a, b, entrance / road.length, side - Math.sign(side) * 0.55),
      along(a, b, 1 - exit / road.length, side - Math.sign(side) * 0.55), 0x9dacb2, 0.52, 0.72)
  }
}

function paintRoadDetails(g, landscaping, { a, b, value: road, entrance, exit }) {
  const halfWidth = road.width / 2
  const main = road.kind === 'main'
  const start = entrance + 4
  const end = road.length - exit - 4
  for (let distance = start; distance + 2 < end; distance += 5.2) {
    worldLine(g, along(a, b, distance / road.length), along(a, b, (distance + 2.5) / road.length),
      main ? 0xeed081 : 0xbfced6, main ? 0.92 : 0.71)
  }
  for (const distance of [entrance + 0.8, road.length - exit - 2.25]) {
    for (let side = -halfWidth + 1.4; side <= halfWidth - 1.05; side += 1.22) {
      worldLine(g, along(a, b, distance / road.length, side),
        along(a, b, (distance + 1.4) / road.length, side), 0xe5ebea, 0.77, 0.86)
    }
  }
  if (main) {
    for (const distance of [0.3, 0.76]) {
      const p = along(a, b, distance, halfWidth + curb * 0.62)
      line(landscaping, project(p), project(p, 6), 0x87959c, 0.8)
      const lamp = project(p, 6)
      landscaping.circle(lamp.x, lamp.y, 1.8).fill({ color: 0xe3ba6f, alpha: 0.29 })
        .circle(lamp.x, lamp.y, 0.9).fill(0xffd68b)
    }
  }
}

function tree(g, point, variation = 0) {
  const { x, y } = project(point)
  const radius = 2.9 + (variation % 3) * 0.55
  g.ellipse(x + 1.3, y + 0.4, radius + 1, 1.8).fill({ color: 0x0b2229, alpha: 0.68 })
  line(g, { x, y }, { x, y: y - 4 }, 0x887051)
  g.ellipse(x, y - 4, radius, radius * 0.84).fill(variation % 2 ? 0x35795b : 0x22634f)
    .ellipse(x - 1.05, y - 5.2, radius * 0.59, radius * 0.52).fill(0x5b976b)
}

function paintOpenSpace(g, space) {
  const { location: { x, y }, width, depth, kind } = space
  const left = x - width / 2
  const top = y - depth / 2
  poly(g, footprint(left, top, width, depth), kind === 'parking' ? 0x3d4d58 : 0x376050,
    { color: 0x749783, width: 0.65 })
  if (kind === 'parking') {
    for (let offset = 3; offset < width - 2; offset += 4) {
      worldLine(g, { x: left + offset, y: top + 1 }, { x: left + offset, y: top + depth - 1 }, 0xb6c2bd, 0.65)
    }
    return
  }
  const center = project({ x, y })
  g.ellipse(center.x, center.y, width * 0.53, depth * 0.3)
    .fill(kind === 'park' ? 0x27677c : 0x687b75).stroke({ color: 0xaab08a, width: 1.1 })
  if (kind === 'park') {
    g.ellipse(center.x - 1, center.y - 1, width * 0.4, depth * 0.21).fill(0x35809a)
  } else {
    worldLine(g, { x: left, y }, { x: left + width, y }, 0xaeb097, 1.8)
    worldLine(g, { x, y: top }, { x, y: top + depth }, 0xaeb097, 1.8)
    tree(g, { x, y }, 2)
  }
  for (const [dx, dy] of [[-1, -1], [-1, 0.6], [0.65, -1], [1, 0.9], [0.1, 1]]) {
    tree(g, { x: x + dx * width * 0.43, y: y + dy * depth * 0.43 }, Math.round(x + dx * 10))
  }
}

function paintWindows(g, x, y, width, depth, height, building) {
  const floors = Math.max(1, Math.floor(height / 5.1))
  const office = building.kind === 'commercial' || building.kind === 'high-rise'
  for (const [face, length] of [['front', width], ['side', depth]]) {
    const columns = Math.max(3, Math.round(length / 4))
    const step = length / (columns + 0.45)
    for (let row = 0; row < floors; row += 1) {
      for (let column = 0; column < columns; column += 1) {
        const offset = (column + 0.49) * step
        const span = step * (office ? 0.69 : 0.49)
        const base = (row + 0.29) * height / floors
        const head = base + (office ? 2.65 : 2.2)
        const points = face === 'front'
          ? [[x + offset, y + depth, base], [x + offset + span, y + depth, base],
            [x + offset + span, y + depth, head], [x + offset, y + depth, head]]
          : [[x + width, y + offset, base], [x + width, y + offset + span, base],
            [x + width, y + offset + span, head], [x + width, y + offset, head]]
        const lit = (row * 31 + column * 11 + Number(building.id.slice(1)) * 7) % 13
        const color = lit > 8 ? (lit % 2 ? 0xf6d996 : 0x99cee5) : (office ? 0x1e374e : 0x283e52)
        poly(g, points.map(([px, py, z]) => project({ x: px, y: py }, z)), color)
      }
    }
  }
}

function paintBuilding(g, building) {
  const { location, width, depth, height, kind } = building
  const [roofColor, frontColor, sideColor, trim] = palette[kind]
  const x = location.x - width / 2
  const y = location.y - depth / 2
  const base = footprint(x, y, width, depth)
  const roof = footprint(x, y, width, depth, height)
  let roofOutline = roof
  let roofFaces = [roof]
  const side = [base[1], base[2], roof[2], roof[1]]
  const front = [base[2], base[3], roof[3], roof[2]]
  poly(g, side, sideColor)
  poly(g, front, frontColor)
  paintWindows(g, x, y, width, depth, height, building)
  poly(g, roof, roofColor, { color: trim, width: 0.84 })
  const anchor = project(location, height)
  if (kind === 'hospital') {
    poly(g, footprint(x + width * 0.19, y + depth * 0.16, width * 0.62, depth * 0.64, height + 0.4),
      0xbd314a, { color: 0xf18a97, width: 0.8 })
    line(g, project({ x: location.x - 5.2, y: location.y }, height + 0.6),
      project({ x: location.x + 5.2, y: location.y }, height + 0.6), 0xfffaf0, 2.9)
    line(g, project({ x: location.x, y: location.y - 5.2 }, height + 0.6),
      project({ x: location.x, y: location.y + 5.2 }, height + 0.6), 0xfffaf0, 2.9)
  } else if (kind === 'rescue-station') {
    poly(g, footprint(x + 1.2, y + depth - 4.9, width - 2.4, 3.7, height + 0.2), 0x34aabd)
    for (const fraction of [0.15, 0.42, 0.69]) {
      const offset = width * fraction
      const doorWidth = width * 0.19
      const door = [
        project({ x: x + offset, y: y + depth }),
        project({ x: x + offset + doorWidth, y: y + depth }),
        project({ x: x + offset + doorWidth, y: y + depth }, 5),
        project({ x: x + offset, y: y + depth }, 5),
      ]
      poly(g, door, 0x182d3e, { color: 0x77acbb, width: 0.45 })
    }
  } else if (kind === 'residential' && height < 24) {
    const ridgeA = project({ x, y: location.y }, height + 4.8)
    const ridgeB = project({ x: x + width, y: location.y }, height + 4.8)
    roofFaces = [[roof[0], roof[1], ridgeB, ridgeA], [ridgeA, ridgeB, roof[2], roof[3]], [roof[1], roof[2], ridgeB]]
    roofOutline = [roof[0], roof[1], ridgeB, roof[2], roof[3], ridgeA]
    poly(g, roofFaces[0], 0x5c708c)
    poly(g, roofFaces[1], 0x8093a6, { color: 0xa9bac0, width: 0.52 })
    poly(g, roofFaces[2], 0x475d75)
  } else {
    poly(g, footprint(x + 3, y + 2.2, width * 0.31, depth * 0.36, height + 1.2),
      0x294557, { color: trim, width: 0.6 })
    poly(g, footprint(x + width * 0.6, y + depth * 0.54, width * 0.27, depth * 0.24, height + 0.7), 0x385a6e)
    if (kind === 'high-rise') line(g, anchor, project(location, height + 8), 0xabc7cd, 0.7)
  }
  return { roof: roofOutline, faces: [...roofFaces, front, side], anchor }
}

const tagWidth = 12
const tagHeight = 8.4

function centeredBox(x, y, width, height) {
  return { left: x - width / 2, right: x + width / 2, top: y - height / 2, bottom: y + height / 2 }
}

function overlaps(a, b) {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top
}

function area(points) {
  return {
    left: Math.min(...points.map((p) => p.x)), right: Math.max(...points.map((p) => p.x)),
    top: Math.min(...points.map((p) => p.y)), bottom: Math.max(...points.map((p) => p.y)),
  }
}

function placeBadge(container, item, reserved, tint) {
  const positions = [[0, -12], [11, -10], [-11, -10], [17, -2], [-17, -2],
    [0, -22], [16, -17], [-16, -17], [0, 13], [19, 10], [-19, 10]]
  for (const [dx, dy] of positions) {
    const x = item.anchor.x + dx
    const y = item.anchor.y + dy
    const box = centeredBox(x, y, tagWidth, tagHeight)
    if (reserved.some((other) => overlaps(centeredBox(x, y, tagWidth + 2.2, tagHeight + 2.2), other))) continue

    const g = new Graphics()
    line(g, item.anchor, { x, y: y + (dy <= 0 ? tagHeight / 2 : -tagHeight / 2) }, tint, 0.55, 0.7)
    g.roundRect(box.left, box.top, tagWidth, tagHeight, 2).fill(0x102539)
      .stroke({ color: tint, width: 0.62 })
    container.addChild(g, textLabel(item.value.id, x, y, tint, 5.8))
    reserved.push(box)
    return box
  }
  return null
}

export function drawCity(world, city) {
  // Landmark façades share the building depth order. Their labels render above the scene.
  const terrain = new Graphics()
  const streets = new Graphics()
  const landscaping = new Graphics()
  const base = new Container({ label: 'Static city ground' })
  base.addChild(terrain, streets, landscaping)
  const shadows = new Graphics()
  const structures = new Container({ sortableChildren: true, label: 'Buildings and vehicles' })
  const vehicles = new Container({ sortableChildren: true, label: 'Moving ambulances' })
  const network = new Container()
  const selection = new Graphics()
  const allocationHighlights = new Graphics()
  const labels = new Container()
  const hospitalStatusLabels = new Container({ label: 'Hospital status' })
  labels.addChild(hospitalStatusLabels)
  const hazardGround = new Container({ label: 'Water, hazard zones and obstructions' })
  const victimMarkers = new Container({ label: 'Victims' })
  const disasterEffects = new Container({ label: 'Disaster effects' })
  const rescueRoutes = new Graphics({ label: 'Rescue routes' })
  const rescueStops = new Container({ label: 'Rescue route stops' })
  world.addChild(base, hazardGround, shadows, rescueRoutes, structures, vehicles,
    disasterEffects, network, allocationHighlights, selection, labels, victimMarkers, rescueStops)

  const nodes = new Map(city.graph.nodes.map((node) => [node.id, node]))
  const xs = city.graph.nodes.map(({ location }) => location.x)
  const ys = city.graph.nodes.map(({ location }) => location.y)
  const xMin = Math.min(...xs) - 9
  const yMin = Math.min(...ys) - 9
  const ground = footprint(xMin, yMin, Math.max(...xs) - xMin + 9, Math.max(...ys) - yMin + 9)
  const groundBase = ground.map(({ x, y }) => ({ x, y: y + 12 }))
  poly(terrain, [ground[1], ground[2], groundBase[2], groundBase[1]], 0x243c49)
  poly(terrain, [ground[2], ground[3], groundBase[3], groundBase[2]], 0x2e4b56)
  poly(terrain, ground, 0x304e48, { color: 0x668a91, width: 1.7 })

  const junctions = new Map(city.graph.nodes.map(({ id }) => [id, { x: 0, y: 0 }]))
  for (const road of city.graph.roads) {
    const a = nodes.get(road.source).location
    const b = nodes.get(road.destination).location
    const axis = a.x === b.x ? 'x' : 'y'
    for (const id of [road.source, road.destination]) {
      const extents = junctions.get(id)
      extents[axis] = Math.max(extents[axis], road.width / 2)
    }
  }

  const roads = city.graph.roads.map((road) => {
    const a = nodes.get(road.source).location
    const b = nodes.get(road.destination).location
    const axis = a.x === b.x ? 'y' : 'x'
    return {
      type: 'road', value: road, a, b, from: project(a), to: project(b),
      surface: roadSurface(a, b, road.width / 2),
      entrance: junctions.get(road.source)[axis], exit: junctions.get(road.destination)[axis],
    }
  })
  const routeRoads = new Map(roads.map((road) => [road.value.id, road]))
  const routeNodes = new Map(city.graph.nodes.map(({ id, location }) => [id, project(location)]))
  for (const road of roads) paintRoad(streets, road)
  for (const node of city.graph.nodes) {
    const { x, y } = node.location
    const { x: halfX, y: halfY } = junctions.get(node.id)
    poly(streets, footprint(x - halfX, y - halfY, 2 * halfX, 2 * halfY), 0x2c4151)
  }
  for (const road of roads) paintRoadDetails(streets, landscaping, road)
  for (const space of city.open_spaces) paintOpenSpace(landscaping, space)

  const sites = new Map([
    ...city.hospitals.map((value) => [value.building_id, { type: 'hospital', value }]),
    ...city.rescue_stations.map((value) => [value.building_id, { type: 'station', value }]),
  ])
  const impactSlots = new Map()
  const buildings = [...city.buildings].sort((a, b) =>
    (a.location.x + a.location.y + (a.width + a.depth) / 2) -
    (b.location.x + b.location.y + (b.width + b.depth) / 2)
  ).map((building, index) => {
    const { location: { x, y }, width, depth } = building
    poly(shadows, footprint(x - width / 2 + 1.4, y - depth / 2 + 1.4, width + 2, depth + 2),
      { color: 0x0b2432, alpha: 0.53 })
    if (building.kind !== 'rescue-station') {
      tree(landscaping, { x: x - width / 2 - 1.2, y: y + depth / 2 - 2 }, index)
      if (index % 2 === 0) tree(landscaping, { x: x + width / 2 + 1.2, y: y - depth / 2 }, index + 1)
    }
    const layer = new Container({ label: building.id, zIndex: x + y + (width + depth) / 2 })
    const mesh = new Graphics()
    const marks = new Graphics()
    impactSlots.set(building.id, marks)
    layer.addChild(mesh, marks)
    structures.addChild(layer)
    const shapes = paintBuilding(mesh, building)
    return { ...shapes, ...(sites.get(building.id) ?? { type: 'building', value: building }) }
  })

  const signs = buildings.filter((item) => item.type !== 'building')
  const cars = city.rescue_vehicles.map((value) => {
    const mesh = new Graphics({ label: value.id })
    const shape = paintAmbulance(mesh, value)
    mesh.zIndex = shape.depth
    vehicles.addChild(mesh)
    return { type: 'vehicle', value, mesh, shape, ...shape, dx: 0, dy: 0, heading: value.heading }
  })
  const labelsReserved = [
    ...cars.map((item) => area(item.faces.flat())),
    ...signs.map(({ anchor }) => centeredBox(anchor.x, anchor.y, 8, 6)),
  ]
  const labeled = [...cars, ...signs]
  for (const item of labeled) {
    const tint = item.type === 'hospital' ? 0xff8794 : item.type === 'station' ? 0x6ee3ee : 0xc7eaff
    if (item.type === 'vehicle') {
      item.badgeLayer = new Container()
      labels.addChild(item.badgeLayer)
    }
    item.badge = placeBadge(item.badgeLayer ?? labels, item, labelsReserved, tint)
  }

  const edges = new Graphics()
  const identifiers = new Container()
  const intersections = city.graph.nodes.map((value) => ({ type: 'node', value, anchor: project(value.location) }))
  let blocked = new Set()
  function redrawEdges() {
    edges.clear()
    for (const { from, to, value } of roads) {
      const closed = blocked.has(value.id)
      line(edges, from, to, closed ? 0xff6d67 : value.kind === 'main' ? 0x7affe8 : 0x58c5ff,
        closed ? 2.35 : value.kind === 'main' ? 1.8 : 1.3, closed ? 1 : 0.77)
    }
    for (const { anchor: { x, y } } of intersections) {
      edges.circle(x, y, 2.8).fill(0x102e42).stroke({ color: 0xa5f6f4, width: 1.2 })
    }
  }
  redrawEdges()
  for (const { value, anchor: { x, y } } of intersections) {
    const tag = centeredBox(x + 7.5, y - 4.7, 10.5, 7)
    if (!labelsReserved.some((other) => overlaps(tag, other))) {
      identifiers.addChild(textLabel(value.id, x + 7.5, y - 4.7, 0xe1fdfe, 5.9))
    }
  }
  network.addChild(edges, identifiers)
  network.visible = false
  const effects = createDisasterVisuals({
    terrain: hazardGround, damage: disasterEffects, markers: victimMarkers, city, roads, impactSlots,
  })
  let hospitalAvailability = new Map()
  let available
  let impacted = new Map()
  let cached = false
  let incidentId

  const points = [...ground, ...groundBase, ...labeled.filter(({ badge }) => badge).flatMap(({ badge: box }) => [
    { x: box.left, y: box.top }, { x: box.right, y: box.bottom },
  ]),
    ...buildings.flatMap(({ roof }) => roof)]
  const bounds = {
    left: Math.min(...points.map((p) => p.x)) - 10,
    right: Math.max(...points.map((p) => p.x)) + 10,
    top: Math.min(...points.map((p) => p.y)) - 14,
    bottom: Math.max(...points.map((p) => p.y)) + 8,
  }

  function hit(point, scale) {
    const victim = effects.victimAt(point)
    if (victim) return victim
    const padding = Math.min(5, 4 / scale)
    for (const item of labeled) {
      const { badge, dx = 0, dy = 0 } = item
      if (badge && point.x >= badge.left + dx - 1 && point.x <= badge.right + dx + 1 &&
        point.y >= badge.top + dy - 1 && point.y <= badge.bottom + dy + 1) return item
    }
    const car = cars.find((item) => item.faces.some((face) => inside({ x: point.x - item.dx, y: point.y - item.dy }, face)) ||
      Math.hypot(point.x - item.anchor.x, point.y - item.anchor.y) <= 3.4 + padding / 2)
    if (car) return car
    if (network.visible) {
      const node = intersections.find(({ anchor }) => Math.hypot(point.x - anchor.x, point.y - anchor.y) < 3.1 + padding)
      if (node) return node
      const edge = roads.find(({ from, to }) => segmentDistance(point, from, to) < 1.65 + padding / 3)
      if (edge) return edge
    }
    for (let index = buildings.length - 1; index >= 0; index -= 1) {
      const item = buildings[index]
      if (item.faces.some((face) => inside(point, face))) return item
    }
    return roadAt(point)
  }

  function roadAt(point) {
    return roads.find(({ surface }) => inside(point, surface)) ?? null
  }

  function describe(item) {
    if (!item) return null
    const { type, value } = item
    if (type === 'road') return { type, value: { ...value, blocked: blocked.has(value.id) } }
    if (type === 'hospital') {
      const availability = hospitalAvailability.get(value.id)
      return { type, value: { ...value, ...availability,
        status: availability?.status ?? 'operational',
        accepts_rescues: availability?.accepts_rescues ?? value.available_capacity > 0,
        impact: impacted.get(value.building_id),
      } }
    }
    if (type === 'station' || type === 'building') return { type, value: { ...value,
      impact: impacted.get(value.building_id ?? value.id),
    } }
    if (type === 'vehicle' && available) {
      return { type, value: { ...value, status: available.has(value.id) ? value.status : 'unavailable' } }
    }
    return { type, value }
  }

  function highlight(active, hovered) {
    selection.clear()
    for (const [item, color, width] of [[hovered, 0xcaf2fb, 0.95], [active, 0xffde85, 1.8]]) {
      if (!item) continue
      if (item.type === 'road') line(selection, item.from, item.to, color, width + 1.2)
      else if (item.roof || item.outline) {
        selection.poly((item.roof ?? item.outline).flatMap(({ x, y }) => [x, y]), true).stroke({ color, width })
      } else selection.circle(item.anchor.x, item.anchor.y, (item.radius ?? 3) + 1.6).stroke({ color, width })
    }
  }

  return {
    bounds, hit, highlight, roadAt, describe, effects,
    findEntity(type, id) {
      return type === 'victim' ? effects.findVictim(id) : labeled.find((item) => item.type === type && item.value.id === id)
    },
    moveVehicles(agents, now, smooth, movementWindow) {
      for (const item of cars) {
        const agent = agents?.get(item.value.id)
        const place = agent?.position ?? item.value.location
        const elapsed = smooth && agent ? Math.min(now - agent.sampledAt, movementWindow) : 0
        const ratio = agent?.remaining_ms ? Math.min(1, elapsed / agent.remaining_ms) : 0
        const location = ratio ? {
          x: place.x + (agent.destination.x - place.x) * ratio,
          y: place.y + (agent.destination.y - place.y) * ratio,
        } : place
        const wanted = agent?.heading ?? item.value.heading
        const turn = ((wanted - item.heading + 540) % 360) - 180
        const heading = !smooth || Math.abs(turn) <= 30 ? wanted :
          (item.heading + Math.sign(turn) * 30 + 360) % 360
        const start = project(item.value.location)
        const target = project(location)
        const dx = target.x - start.x
        const dy = target.y - start.y
        if (heading === item.heading && dx === item.dx && dy === item.dy) continue
        if (heading !== item.heading) {
          item.shape = paintAmbulance(item.mesh.clear(), { ...item.value, heading })
          item.faces = item.shape.faces
          item.heading = heading
        }
        item.dx = dx
        item.dy = dy
        item.mesh.position.set(dx, dy)
        item.mesh.zIndex = location.x + location.y
        item.badgeLayer.position.set(dx, dy)
        item.anchor = { x: item.shape.anchor.x + dx, y: item.shape.anchor.y + dy }
        item.outline = item.shape.outline.map(({ x, y }) => ({ x: x + dx, y: y + dy }))
      }
    },
    setRoutes(routes) {
      drawRoutes(rescueRoutes, routes, routeRoads, blocked)
      drawRouteStops(rescueStops, routes, routeNodes)
    },
    setAllocation(allocation) {
      effects.setAllocation(allocation?.victims)
      allocationHighlights.clear()
      if (!allocation) return
      for (const car of cars) {
        const color = allocation.vehicles.get(car.value.id)
        if (color) allocationHighlights.poly(car.outline.flatMap(({ x, y }) => [x, y]), true).stroke({ color, width: 1.65 })
      }
      for (const site of signs) {
        const colors = allocation.hospitals.get(site.value.id)
        if (!colors?.length) continue
        allocationHighlights.poly(site.roof.flatMap(({ x, y }) => [x, y]), true).stroke({ color: colors[0], width: 1.6 })
        const x = site.badge?.left ?? site.anchor.x
        const y = (site.badge?.top ?? site.anchor.y) - 3
        colors.forEach((color, index) =>
          allocationHighlights.circle(x + index * 4.1, y, 1.65).fill(color).stroke({ color: 0x152632, width: 0.55 }))
      }
    },
    cacheStatic(scale) {
      const useCache = scale <= 2.5
      if (cached === useCache) return
      cached = useCache
      const options = cached ? { resolution: 2.5, antialias: true } : false
      base.cacheAsTexture(options)
      structures.cacheAsTexture(options)
    },
    setScenario(scenario, scale) {
      const nextBlocked = new Set(scenario?.blocked_road_ids)
      const topologyChanged = blocked.size !== nextBlocked.size || [...blocked].some((id) => !nextBlocked.has(id))
      blocked = nextBlocked
      hospitalAvailability = new Map(scenario?.hospitals.map((hospital) => [hospital.hospital_id, hospital]))
      for (const label of hospitalStatusLabels.removeChildren()) label.destroy()
      for (const item of signs) {
        const { status, accepts_rescues: accepts } = hospitalAvailability.get(item.value.id) ?? {}
        const excluded = status === 'closed' || accepts === false
        if (!excluded && status !== 'limited') continue
        const location = item.badge
          ? { x: item.badge.right + 5, y: (item.badge.top + item.badge.bottom) / 2 }
          : { x: item.anchor.x + 10, y: item.anchor.y - 9 }
        hospitalStatusLabels.addChild(textLabel(excluded ? '×' : '!',
          location.x, location.y, excluded ? 0xff8688 : 0xffcb73, 9.5))
      }
      available = scenario ? new Set(scenario.available_vehicle_ids) : null
      impacted = new Map(scenario?.affected_buildings.map(({ building_id, level }) => [building_id, level]))
      if (topologyChanged) redrawEdges()
      effects.set(scenario, scale)
      if (incidentId !== scenario?.id) {
        incidentId = scenario?.id
        if (cached) structures.updateCacheTexture()
      }
    },
    showNetwork(visible) { network.visible = visible },
    showIdentifiers(visible) { identifiers.visible = visible },
  }
}
