import { add, courtFraction, delta, distance, dot, length, scale, unit } from '../domain/math'
import type { Player, Vec } from '../domain/model'
import type { observe } from './controller'

type World = ReturnType<typeof observe>

export function chooseTarget(me: Player, seen: World, previous: number, lead: number) {
  const cost = (p: World['runners'][number]) => {
    const path = delta(add(p.pos, p.vel, lead), me.pos)
    const range = length(path)
    const direction = unit(path)
    const obstructed = seen.runners.some((other) => {
      if (other.id === me.id || other.id === p.id) return false
      const position = add(other.pos, other.vel, lead)
      const along = dot(delta(position, me.pos), direction)
      return along > 0 && along < range && distance(position, add(me.pos, direction, along)) < 0.92
    })
    return (
      range +
      (p.id === previous ? 6 : 0) +
      (p.pose ? 4 : 0) +
      lead * ((obstructed ? 32 : 0) + (p.collecting ? -11 : 0) + length(p.vel) * 0.6)
    )
  }
  return seen.runners
    .filter((p) => p.id !== me.id)
    .sort((a, b) => cost(a) - cost(b) || a.id - b.id)[0]
}

export function sidestep(me: Player, origin: Vec, sign: number) {
  const dir = unit(delta(me.pos, origin))
  const across = scale({ x: -dir.z, z: dir.x }, sign)
  if (courtFraction(add(me.pos, across, 2.6)) < 0.99) return across
  const reverse = scale(across, -1)
  if (courtFraction(add(me.pos, reverse, 2.6)) < 0.99) return reverse
  return unit(add(across, unit(me.pos), -1.1))
}

export function bestPickup(me: Player, seen: World, value: number, maxPower = 10) {
  const cost = (i: World['items'][number]) => {
    const contested = seen.runners.some(
      (p) => p.id !== me.id && p.collecting && distance(i.pos, p.pos) < 1.25,
    )
    const worth = i.food === 'radish' ? 6 : i.power
    return distance(i.pos, me.pos) + value * ((contested ? 14 : 0) - worth)
  }
  return seen.items
    .filter((i) => i.power <= maxPower && (i.food !== 'radish' || !me.radish))
    .sort((a, b) => cost(a) - cost(b))[0]
}

// A deterministic roll per incoming shot prevents a fresh dodge attempt on every tick.
export const readsShot = (salt: number, release: number, owner: number, chance: number) =>
  (((salt * 29 + release * 37 + owner * 67) >>> 0) % 101) / 101 < chance
