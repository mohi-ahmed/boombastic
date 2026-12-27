import {
  add,
  delta,
  distance,
  dot,
  courtFraction,
  length,
  radiusX,
  radiusZ,
  scale,
  unit,
} from '../domain/math'
import { rules } from '../domain/rules'
import type { Player, Vec } from '../domain/model'

function constrain(p: Player) {
  const ratio = courtFraction(p.pos)
  if (ratio <= 1) return
  p.pos = scale(p.pos, 1 / ratio)
  const n = unit({ x: p.pos.x / radiusX ** 2, z: p.pos.z / radiusZ ** 2 })
  p.vel = add(p.vel, n, -Math.max(0, dot(n, p.vel)))
}

export function steer(p: Player, move: Vec) {
  const magnitude = length(move)
  const desired = Number.isFinite(magnitude)
    ? scale(move, rules.speed / Math.max(1, magnitude))
    : { x: 0, z: 0 }
  const change = delta(desired, p.vel)
  const acceleration = rules.acceleration / rules.hz
  p.vel =
    p.pose === 'prone'
      ? { x: 0, z: 0 }
      : length(change) > acceleration
        ? add(p.vel, unit(change), acceleration)
        : desired
  p.pos = add(p.pos, p.vel, 1 / rules.hz)
  constrain(p)
}

export function separate(players: Player[]) {
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < players.length; i++)
      for (let j = i + 1; j < players.length; j++) {
        const a = players[i],
          b = players[j]
        const gap = distance(b.pos, a.pos)
        const overlap = 2 * rules.playerRadius - gap
        if (overlap <= 0) continue
        const normal = gap < 1e-8 ? { x: 1, z: 0 } : unit(delta(b.pos, a.pos))
        a.pos = add(a.pos, normal, -overlap / 2)
        b.pos = add(b.pos, normal, overlap / 2)
        constrain(a)
        constrain(b)
      }
  }
}
