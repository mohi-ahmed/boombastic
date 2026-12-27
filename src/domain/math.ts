import type { Vec } from './model'
import { rules } from './rules'

export const delta = (to: Vec, from: Vec): Vec => ({ x: to.x - from.x, z: to.z - from.z })
export const length = (v: Vec) => Math.hypot(v.x, v.z)
export const dot = (u: Vec, v: Vec) => u.x * v.x + u.z * v.z
export const add = (p: Vec, v: Vec, t = 1): Vec => ({ x: p.x + v.x * t, z: p.z + v.z * t })
export const scale = (v: Vec, n: number): Vec => ({ x: v.x * n, z: v.z * n })
export const distance = (a: Vec, b: Vec) => length(delta(a, b))
export const unit = (v: Vec): Vec => (length(v) > 1e-9 ? scale(v, 1 / length(v)) : { x: 0, z: 0 })
export const radiusX = rules.width / 2
export const radiusZ = rules.depth / 2
export const toCircle = (p: Vec) => ({ x: p.x / radiusX, z: p.z / radiusZ })
export const courtFraction = (p: Vec) => length(toCircle(p))

// Positive exit from a unit circle after mapping the oval's axes to equal lengths.
export function exitTime(start: Vec, travel: Vec) {
  const p = toCircle(start),
    v = toCircle(travel)
  const a = dot(v, v),
    b = dot(p, v),
    c = Math.min(0, dot(p, p) - 1)
  return a === 0 ? Infinity : (-b + Math.sqrt(b * b - a * c)) / a
}

export function randomStep(seed: number) {
  return (Math.imul(seed, 1664525) + 1013904223) >>> 0
}
