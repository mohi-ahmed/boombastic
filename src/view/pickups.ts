import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Item } from '../domain/model'
import { foods, rules } from '../domain/rules'
import { powerColors } from './powers'

type Snack = Item['food']
const catalog: Snack[] = [...foods, 'radish']

// Bake each little sculpture once, with vertex colours, into one shared geometry.
export function sculpt(food: Snack) {
  const shapes: T.BufferGeometry[] = []
  function part(geometry: T.BufferGeometry, color: string, x = 0, y = 0, z = 0, angle = 0) {
    const geo = geometry.index ? geometry.toNonIndexed() : geometry
    geo.deleteAttribute('uv')
    geo.rotateZ(angle).translate(x, y, z)
    const colors = new Float32Array(geo.attributes.position.count * 3)
    const paint = new T.Color(color)
    for (let i = 0; i < colors.length; i += 3) paint.toArray(colors, i)
    geo.setAttribute('color', new T.BufferAttribute(colors, 3))
    shapes.push(geo)
  }
  function oval(
    color: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    a = 0,
  ) {
    part(new T.SphereGeometry(1, 12, 8).scale(w, h, d), color, x, y, z, a)
  }
  const white = '#fffbef',
    blue = '#1682dc'
  if (food === 'veg' || food === 'radish') {
    if (food === 'veg') part(new T.CylinderGeometry(0.31, 0.046, 0.84, 12), '#ff8311', 0, -0.13)
    else {
      oval(white, 0, -0.06, 0, 0.32, 0.38, 0.32)
      part(new T.ConeGeometry(0.119, 0.34, 10).rotateZ(Math.PI), white, 0, -0.4)
    }
    for (let i = -1; i <= 1; i++)
      oval(i ? '#26a239' : '#9bdb23', i * 0.15, 0.42, 0, 0.105, 0.24, 0.085, -i * 0.7)
  } else if (food === 'fruit') {
    for (let i = -1; i <= 1; i++) {
      const path = new T.CatmullRomCurve3([
        new T.Vector3(-0.36, 0.25, i * 0.08),
        new T.Vector3(-0.23, -0.17, i * 0.18),
        new T.Vector3(0.13, -0.28, i * 0.19),
        new T.Vector3(0.48, 0.06 + i * 0.11, i * 0.23),
      ])
      part(new T.TubeGeometry(path, 12, 0.102, 8, false), i === 0 ? '#ffb909' : '#ffdf26')
      oval('#764215', 0.48, 0.06 + i * 0.11, i * 0.23, 0.054, 0.052, 0.054)
    }
    oval('#8c9d26', -0.37, 0.3, 0, 0.106, 0.147, 0.13, 0.19)
  } else if (food === 'fish') {
    oval('#058ccd', 0.04, 0, 0, 0.45, 0.295, 0.234)
    oval('#83e9f4', 0.08, -0.091, 0.035, 0.36, 0.187, 0.208)
    part(new T.ConeGeometry(0.315, 0.38, 4).rotateZ(-Math.PI / 2), '#137ccc', -0.38)
    oval('#1268bb', -0.06, 0.212, 0, 0.172, 0.122, 0.06, -0.6)
    for (const s of [-1, 1]) {
      oval(white, 0.269, 0.056, 0.172 * s, 0.082, 0.09, 0.073)
      oval('#112953', 0.286, 0.06, 0.226 * s, 0.046, 0.048, 0.03)
    }
  } else if (food === 'milk') {
    part(new T.BoxGeometry(0.56, 0.71, 0.48), white, 0, -0.09)
    part(new T.BoxGeometry(0.572, 0.34, 0.49), blue, 0, -0.135)
    part(new T.CylinderGeometry(0.08, 0.394, 0.26, 4).rotateY(0.785), blue, 0, 0.389)
    part(new T.BoxGeometry(0.12, 0.115, 0.116), white, 0, 0.56)
    oval(white, 0, -0.12, 0.251, 0.084, 0.11, 0.019)
  } else if (food === 'chicken') {
    oval(white, 0, -0.3, 0, 0.092, 0.32, 0.089)
    for (const s of [-1, 1]) oval(white, 0.073 * s, -0.531, 0, 0.104, 0.11, 0.103)
    oval('#bc5421', 0, 0.156, 0, 0.328, 0.4, 0.32)
    oval('#f7a540', 0.033, 0.26, 0.029, 0.306, 0.309, 0.297)
  } else if (food === 'nuts') {
    for (const s of [-1, 1])
      for (const p of [-1, 1]) {
        const x = s * (0.219 - 0.067 * p),
          y = p * 0.172
        oval('#d58c39', x, y, 0, 0.2, 0.264, 0.191, s * 0.41)
        for (const j of [-1, 1])
          oval('#f2bc62', x + j * 0.073, y, 0.175, 0.028, 0.14, 0.02, s * 0.41)
      }
  } else {
    oval('#fff3d5', 0, 0, 0, 0.37, 0.478, 0.37)
    oval('#ffab14', 0, -0.047, 0.276, 0.219, 0.218, 0.126)
  }
  const result = mergeGeometries(shapes)
  shapes.forEach((g) => g.dispose())
  return result
}

export function pickups() {
  const root = new T.Group(),
    parts = catalog.map(sculpt)
  const atlas = mergeGeometries(parts)
  let first = 0
  const ranges = parts.map((g) => {
    const count = g.attributes.position.count,
      offset = first
    first += count
    g.dispose()
    return { count, offset }
  })
  atlas.computeBoundingSphere()
  const disc = new T.RingGeometry(0.48, 0.555, 28)
  const slots = Array.from({ length: rules.foodCount + 1 }, () => {
    const geo = new T.BufferGeometry()
    for (const [key, attr] of Object.entries(atlas.attributes)) geo.setAttribute(key, attr)
    geo.boundingSphere = atlas.boundingSphere
    const piece = new T.Mesh(
      geo,
      new T.MeshStandardMaterial({ roughness: 0.59, transparent: true }),
    )
    const ring = new T.Mesh(
      disc,
      new T.MeshBasicMaterial({ transparent: true, opacity: 0.84, depthWrite: false }),
    )
    ring.rotation.x = -Math.PI / 2
    root.add(piece, ring)
    return { piece, ring }
  })
  function update(
    item: Item | undefined,
    id: number,
    t: number,
    scale: number,
    fade: boolean,
    reduced: boolean,
  ) {
    const { piece, ring } = slots[id]
    piece.visible = ring.visible = !!item && !item.respawn
    if (!item || item.respawn) return
    const { offset, count } = ranges[catalog.indexOf(item.food)]
    piece.geometry.setDrawRange(offset, count)
    const size = T.MathUtils.clamp(18 / scale, 0.91, 1.64)
    piece.material.vertexColors = true
    piece.material.opacity = fade ? 0.22 : 1
    piece.material.depthWrite = !fade
    piece.scale.setScalar(size)
    piece.position.set(
      item.pos.x,
      (0.71 + (reduced ? 0 : Math.sin(t * 3 + id) * 0.073)) * size,
      item.pos.z,
    )
    piece.rotation.set(
      -0.55,
      reduced ? 0.16 : Math.sin(t * 1.9 + id) * 0.43,
      item.food === 'veg' || item.food === 'chicken' ? -0.65 : 0.12,
    )
    ring.material.color.set(item.power ? powerColors[item.power] : '#8ddb30')
    ring.position.set(item.pos.x, 0.024, item.pos.z)
    ring.scale.setScalar(size)
    ring.material.opacity = fade ? 0.2 : 0.9
  }
  return { root, update }
}
