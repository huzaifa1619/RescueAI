import { Graphics, Sprite, Texture } from 'pixi.js'
import { along, project, segmentDistance, unproject } from './cityGeometry.js'

const spread = { low: 4, medium: 6, high: 8 }
const clamp = (value) => Math.max(0, Math.min(1, value))

function surfaceTexture(roads, intensity, bounds) {
  const points = roads.flatMap(({ from, to }) => [from, to])
  const padding = 29
  const left = Math.floor(Math.min(...points.map(({ x }) => x)) - padding)
  const top = Math.floor(Math.min(...points.map(({ y }) => y)) - padding)
  const width = Math.ceil(Math.max(...points.map(({ x }) => x)) + padding - left)
  const height = Math.ceil(Math.max(...points.map(({ y }) => y)) + padding - top)
  const density = 1.5
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(width * density)
  canvas.height = Math.ceil(height * density)
  const context = canvas.getContext('2d')
  const image = context.createImageData(canvas.width, canvas.height)
  const corridors = roads.map(({ a, b, value }) => ({
    a, b, wetWidth: value.width / 2 + spread[intensity],
    minX: Math.min(a.x, b.x) - 24, maxX: Math.max(a.x, b.x) + 24,
    minY: Math.min(a.y, b.y) - 24, maxY: Math.max(a.y, b.y) + 24,
  }))
  for (let row = 0; row < canvas.height; row += 1) {
    for (let column = 0; column < canvas.width; column += 1) {
      const point = unproject({ x: left + column / density, y: top + row / density })
      const edge = Math.min(point.x - bounds.left, bounds.right - point.x,
        point.y - bounds.top, bounds.bottom - point.y)
      if (edge <= 0) continue
      let water = -20
      for (const { a, b, wetWidth, minX, minY, maxX, maxY } of corridors) {
        if (point.x < minX || point.x > maxX || point.y < minY || point.y > maxY) continue
        water = Math.max(water, wetWidth - segmentDistance(point, a, b))
      }
      if (water < -5) continue
      // A single distance field joins adjoining road corridors and softens the shoreline.
      water += Math.sin(point.x * 0.21 + Math.cos(point.y * 0.19)) * 2.2 + Math.cos(point.y * 0.27) * 1.55
      if (water < -0.65) continue
      const bank = clamp(1 - Math.abs(water - 0.65) / 1.65)
      const shallow = clamp(1 - water / 8)
      const glint = Math.sin(point.x * 0.71 + Math.sin(point.y * 0.22) * 2.0) *
        Math.cos(point.y * 0.57 - point.x * 0.19)
      const pattern = Math.max(0, glint - 0.62)
      const pixel = (row * canvas.width + column) * 4
      image.data[pixel] = 27 + bank * 93 + shallow * 14 + pattern * 55
      image.data[pixel + 1] = 124 + bank * 61 + shallow * 13 + pattern * 38
      image.data[pixel + 2] = 155 + bank * 50 + shallow * 5 + pattern * 31
      image.data[pixel + 3] = clamp((water + 0.65) / 1.6) * clamp(edge / 1.3) * (111 + bank * 43 + pattern * 27)
    }
  }
  context.putImageData(image, 0, 0)
  const sheet = new Sprite(Texture.from(canvas))
  sheet.position.set(left, top)
  sheet.scale.set(1 / density)
  return sheet
}

export function createFloodSurface(layer, roads, intensity, bounds) {
  if (!roads.length) return null
  const sheet = surfaceTexture(roads, intensity, bounds)
  layer.addChild(sheet)
  const stride = Math.max(1, Math.ceil(roads.length / 15))
  const waves = roads.filter((_, index) => index % stride === 0).map(({ a, b, value }, index) => {
    const heading = Math.atan2(project(b).y - project(a).y, project(b).x - project(a).x)
    const wake = new Graphics()
    wake.moveTo(-5, 0).quadraticCurveTo(0, -1.8, 5, 0).stroke({ color: 0xc7fbff, width: 0.78 })
    wake.moveTo(-3.6, 2).quadraticCurveTo(0.1, 0.55, 3.4, 2).stroke({ color: 0x8cdeed, width: 0.57 })
    wake.rotation = heading
    const ring = new Graphics().ellipse(0, 0, 4.8, 2.6).stroke({ color: 0xc3f7ff, width: 0.6 })
    layer.addChild(ring, wake)
    return { a, b, width: value.width, wake, ring, index }
  })
  return {
    frame(time, age) {
      sheet.alpha = Math.min(1, 0.24 + age * 0.85)
      for (const { a, b, width, wake, ring, index } of waves) {
        const progress = (time * 0.25 + index * 0.19) % 1
        const flow = project(along(a, b, 0.16 + progress * 0.68, Math.sin(index) * width * 0.23))
        wake.position.set(flow.x, flow.y)
        wake.alpha = 0.25 + 0.59 * Math.sin(progress * Math.PI)
        const pulse = (time * 0.55 + index * 0.23) % 1
        const center = project(along(a, b, 0.33 + (index % 3) * 0.15, width * 0.47))
        ring.position.set(center.x, center.y)
        ring.scale.set(0.65 + pulse * 1.7)
        ring.alpha = 0.56 * (1 - pulse)
      }
    },
    destroy() {
      sheet.destroy({ texture: true, textureSource: true })
      for (const { wake, ring } of waves) {
        wake.destroy()
        ring.destroy()
      }
    },
  }
}
