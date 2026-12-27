import type { Ball, Match, MatchEvent, Player, Vec } from '../domain/model'
import { add, delta, distance, dot, exitTime, scale, unit } from '../domain/math'
import { rules, ticks } from '../domain/rules'
import { lift, shotY } from '../domain/pose'

type Flight = Extract<Ball, { kind: 'flying' }>
export function loose(pos: Vec, blocked = -1, tick = 0): Ball {
  return { kind: 'loose', pos, blocked, until: tick + ticks(rules.lockoutSeconds) }
}

export function aim(origin: Vec, target: Player) {
  const r = delta(target.pos, origin),
    v = target.vel
  const k = rules.shotSpeed ** 2 - dot(v, v),
    d = dot(r, v)
  const t = k > 0 ? (d + Math.sqrt(d * d + k * dot(r, r))) / k : 0
  const offset = add(r, v, Math.min(t, exitTime(target.pos, v)))
  return dot(offset, offset) < 1e-10 ? { x: 0, z: -1 } : unit(offset)
}

// Sweep in a moving runner's frame. A stationary overlap is a contact at t=0.
function entry(r: Vec, travel: Vec, radius: number) {
  const a = dot(travel, travel),
    b = dot(r, travel),
    c = dot(r, r) - radius * radius
  if (c <= 0) return 0
  if (a === 0 || b >= 0 || b * b < a * c) return Infinity
  return (-b - Math.sqrt(b * b - a * c)) / a
}

function contact(ball: Flight, m: Match, previous: readonly Player[], travel: Vec) {
  let time = exitTime(ball.pos, travel)
  let victim: Player | undefined
  for (const p of m.players) {
    if (p.id === ball.owner) continue
    const start = previous[p.id].pos
    const r = delta(ball.pos, start)
    const relative = delta(travel, delta(p.pos, start))
    const radius = p.pose === 'block' ? 1.25 : p.pose === 'prone' ? 0.72 : rules.playerRadius
    const t = entry(r, relative, radius + rules.ballRadius)
    if (t > 1 || t > time) continue
    const bottom = lift(p, m.tick + t)
    const height = p.pose === 'prone' ? 0.5 : 1.8
    const y = shotY(ball.shot)
    if (y + rules.ballRadius < bottom || y - rules.ballRadius > bottom + height) continue
    if (t === time && victim && (p.pose !== 'block' || victim.pose === 'block')) continue
    time = t
    victim = p
  }
  return { time, victim }
}

export function takeBall(m: Match, p: Player) {
  p.pose = null
  p.selected = 1
  const rivals = m.players.filter((q) => q !== p)
  p.target = rivals.sort((a, b) => distance(a.pos, p.pos) - distance(b.pos, p.pos))[0].id
  m.ball = { kind: 'held', owner: p.id, since: m.tick }
}

export function resolveBall(m: Match, previous: readonly Player[], events: MatchEvent[]) {
  if (m.ball.kind === 'windup' && m.tick >= m.ball.release) {
    const { owner, target, power, shot } = m.ball
    const p = m.players[owner]
    if (power !== 1) p.stock[power]--
    const vel = scale(aim(p.pos, m.players[target]), rules.shotSpeed)
    m.ball = { kind: 'flying', pos: p.pos, vel, owner, target, power, shot }
    events.push({ kind: 'release', owner, shot, power })
  }
  const b = m.ball
  if (b.kind !== 'flying') return
  const travel = scale(b.vel, 1 / rules.hz)
  const { time, victim } = contact(b, m, previous, travel)
  if (time > 1) {
    m.ball = { ...b, pos: add(b.pos, travel) }
    return
  }
  if (!victim || victim.pose === 'block') {
    m.ball = loose(add(b.pos, travel, time), b.owner, m.tick)
    events.push(victim ? { kind: 'blocked', id: victim.id } : { kind: 'miss' })
    return
  }
  const points = victim.id === b.target ? rules.baseScore * b.power : 0
  m.players[b.owner].score += points
  victim.hits++
  // After the transfer the ball is in a new hand. Preserve where it actually struck.
  events.push({
    kind: 'hit',
    thrower: b.owner,
    victim: victim.id,
    points,
    pos: add(b.pos, travel, time),
    shot: b.shot,
  })
  takeBall(m, victim)
}
