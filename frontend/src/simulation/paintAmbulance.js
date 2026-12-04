import { project } from './cityGeometry.js'

const halfWidth = 2.3
const rear = -7.7
const front = 7.7
const roof = 5.9

export function paintAmbulance(graphics, { location, heading = 0 }) {
  const theta = heading * Math.PI / 180
  const cos = Math.cos(theta)
  const sin = Math.sin(theta)
  const world = (x, y) => ({
    x: location.x + x * cos - y * sin,
    y: location.y + x * sin + y * cos,
  })
  const point = ([x, y, z]) => project(world(x, y), z)
  const faces = []
  const shape = (vertices, color, outline = false) => {
    const points = vertices.map(point)
    graphics.poly(points.flatMap(({ x, y }) => [x, y]), true).fill(color)
    if (outline) {
      graphics.stroke({ color: 0x2c485e, width: 0.48 })
      faces.push(points)
    }
  }
  const stroke = (from, to, color, width) => {
    const a = point(from)
    const b = point(to)
    graphics.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ color, width })
  }
  const top = (x0, x1, y0, y1, z, color, outline) =>
    shape([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], color, outline)
  const sideFace = (x0, x1, y, z0, z1, color, outline) =>
    shape([[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], color, outline)
  const endFace = (x, y0, y1, z0, z1, color) =>
    shape([[x, y0, z0], [x, y1, z0], [x, y1, z1], [x, y0, z1]], color)
  const visibleSide = cos - sin >= 0 ? halfWidth : -halfWidth
  const seeFront = cos + sin >= 0

  top(rear - 0.6, front + 0.9, -2.9, 2.9, 0, { color: 0x0b1c2a, alpha: 0.65 })
  const sideProfile = [
    [rear, visibleSide, 1.25], [front, visibleSide, 1.25], [front, visibleSide, 3.15],
    [5.45, visibleSide, 3.15], [3.76, visibleSide, 5.02], [1.1, visibleSide, 5.02],
    [1.1, visibleSide, roof], [rear, visibleSide, roof],
  ]
  if (!seeFront) endFace(rear, -halfWidth, halfWidth, 1.25, roof, 0xbdcfda)
  shape(sideProfile, 0xdfecf1, true)
  if (seeFront) endFace(front, -halfWidth, halfWidth, 1.25, 3.15, 0xb0c7d4)
  top(rear, 1.1, -halfWidth, halfWidth, roof, 0xf5faff, true)
  top(1.1, 3.76, -halfWidth, halfWidth, 5.02, 0xeaf3f8, true)
  top(5.45, front, -halfWidth, halfWidth, 3.15, 0xeaf3f8, true)
  shape([[3.76, -halfWidth, 5.02], [5.45, -halfWidth, 3.15],
    [5.45, halfWidth, 3.15], [3.76, halfWidth, 5.02]], seeFront ? 0x15384f : 0xabc2d0, true)

  sideFace(rear + 0.25, front - 0.22, visibleSide, 2.2, 2.87, 0x137d9c)
  shape([[1.55, visibleSide, 3.45], [4.81, visibleSide, 3.45],
    [3.60, visibleSide, 4.75], [1.55, visibleSide, 4.75]], 0x163b52)
  stroke([2.0, visibleSide, 4.6], [3.46, visibleSide, 4.6], 0x74cbdc, 0.36)
  const cabinMark = 0xc92348
  stroke([-4.4, visibleSide, 4.24], [-2.08, visibleSide, 4.24], cabinMark, 0.78)
  stroke([-3.24, visibleSide, 3.23], [-3.24, visibleSide, 5.31], cabinMark, 0.78)
  top(-5.7, -1.35, -1.65, 1.65, roof + 0.03, 0xa91e41)
  stroke([-4.86, 0, roof + 0.06], [-2.19, 0, roof + 0.06], 0xffffff, 0.88)
  stroke([-3.53, -1.18, roof + 0.06], [-3.53, 1.18, roof + 0.06], 0xffffff, 0.88)

  top(0.05, 1.07, -2, 2, roof + 0.25, 0x263c55)
  top(0.16, 0.97, -1.98, -0.18, roof + 0.4, 0xe74063)
  top(0.16, 0.97, 0.18, 1.98, roof + 0.4, 0x43cbfc)

  if (seeFront) {
    endFace(front, -2.1, -1.37, 2.0, 2.61, 0xffedb5)
    endFace(front, 1.37, 2.1, 2.0, 2.61, 0xffedb5)
    endFace(front, -1.24, 1.24, 1.35, 1.68, 0x30485b)
  } else {
    endFace(rear, -1.81, -0.16, 3.4, 5.04, 0x31566f)
    endFace(rear, 0.16, 1.81, 3.4, 5.04, 0x31566f)
    endFace(rear, -2.18, -1.71, 1.5, 2.04, 0xe64b66)
    endFace(rear, 1.71, 2.18, 1.5, 2.04, 0xe64b66)
  }

  for (const x of [-4.7, 4.7]) {
    const y = visibleSide * 1.015
    const wheel = (radius, color) => shape(Array.from({ length: 10 }, (_, index) => {
      const angle = index / 10 * Math.PI * 2
      return [x + Math.cos(angle) * radius, y, 1.31 + Math.sin(angle) * radius]
    }), color)
    wheel(1.32, 0x14232e)
    wheel(0.57, 0x9aafba)
  }

  const ground = [[rear, -halfWidth], [front, -halfWidth], [front, halfWidth], [rear, halfWidth]]
  const outline = ground.map(([x, y]) => point([x, y, 0]))
  const depth = Math.max(...ground.map(([x, y]) => {
    const position = world(x, y)
    return position.x + position.y
  }))
  return { anchor: project(location, roof), faces, outline, depth }
}
