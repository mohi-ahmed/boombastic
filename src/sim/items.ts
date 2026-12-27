import { courtFraction, distance, randomStep, length, radiusX, radiusZ } from '../domain/math'
import type { Boost, Input, Item, Match, MatchEvent, Player, Vec } from '../domain/model'
import { carrier } from '../domain/model'
import { foods, rules, ticks } from '../domain/rules'
import { takeBall } from './combat'

export function random(m: Match) {
  m.seed = randomStep(m.seed)
  return m.seed / 4294967296
}

export function spawn(m: Match, id: number): Item | undefined {
  for (let i = 0; i < 64; i++) {
    const pos = { x: (2 * random(m) - 1) * radiusX, z: (2 * random(m) - 1) * radiusZ }
    // The first two slots encourage long runs in opposite directions.
    if (i < 40 && ((id === 0 && pos.x > -8) || (id === 1 && pos.x < 8))) continue
    if (
      courtFraction(pos) > 0.89 ||
      length(pos) < 3 ||
      (m.ball.kind === 'loose' && distance(m.ball.pos, pos) < 2) ||
      m.players.some((p) => distance(pos, p.pos) < 2.3) ||
      m.items.some((item) => item.id !== id && item.respawn === 0 && distance(item.pos, pos) < 3)
    )
      continue
    if (id === rules.foodCount) return { id, food: 'radish', power: 0, pos, respawn: 0 }
    const r = random(m)
    const power: Boost = r < 0.5 ? 2 : r < 0.8 ? 3 : r < 0.95 ? 5 : 10
    return { id, pos, power, food: foods[Math.floor(random(m) * foods.length)], respawn: 0 }
  }
}

export function refill(m: Match) {
  const count = rules.foodCount + (m.tick >= ticks(rules.radishSeconds) ? 1 : 0)
  for (let i = 0; i < count; i++) {
    const current = m.items[i]
    if (current && (current.respawn === 0 || m.tick < current.respawn)) continue
    const item = spawn(m, i)
    if (item) m.items[i] = item
    else if (!current) break
  }
}

function nearest(m: Match, pos: Vec, eligible: Player[]) {
  const order = (p: Player) => (p.id - m.tieCursor + m.players.length) % m.players.length
  const ranked = eligible.sort(
    (a, b) => distance(pos, a.pos) - distance(pos, b.pos) || order(a) - order(b),
  )
  if (ranked.length > 1 && distance(pos, ranked[0].pos) === distance(pos, ranked[1].pos)) {
    m.tieCursor = (ranked[0].id + 1) % m.players.length
  }
  return ranked[0]
}

export function pickup(m: Match) {
  const ball = m.ball
  if (ball.kind !== 'loose') return
  const eligible = m.players.filter(
    (p) =>
      !p.pose &&
      (ball.blocked !== p.id || ball.until <= m.tick) &&
      distance(p.pos, ball.pos) <= rules.pickupRadius,
  )
  const winner = nearest(m, ball.pos, eligible)
  if (winner) takeBall(m, winner)
}

function clear(p: Player) {
  p.claim = null
  p.progress = 0
}

export function claimItems(m: Match, inputs: readonly Input[]) {
  const available = m.players.filter((p) => {
    const eligible =
      inputs[p.id]?.collectHeld && !p.pose && carrier(m.ball) !== p.id && length(p.vel) < 0.1
    if (!eligible) clear(p)
    return eligible
  })
  for (const item of m.items) {
    if (item.respawn) continue
    const contenders = available.filter(
      (p) =>
        (p.claim === null || p.claim === item.id) &&
        distance(p.pos, item.pos) <= rules.foodRadius &&
        !(p.radish && item.food === 'radish'),
    )
    const winner = contenders.find((p) => p.claim === item.id) ?? nearest(m, item.pos, contenders)
    if (winner) winner.claim = item.id
  }
}

export function settleItems(m: Match, events: MatchEvent[]) {
  for (const p of m.players) {
    if (p.claim === null) continue
    const item = m.items[p.claim]
    const hit = events.some((e) => e.kind === 'hit' && e.victim === p.id)
    if (!hit && (carrier(m.ball) === p.id || distance(p.pos, item.pos) > rules.foodRadius)) {
      clear(p)
      continue
    }
    if (!hit && ++p.progress < ticks(rules.collectSeconds)) continue
    if (!hit) {
      if (item.food === 'radish') p.radish = true
      else p.stock[item.power]++
    }
    item.respawn =
      m.tick + ticks(item.food === 'radish' ? rules.radishSeconds : rules.refillSeconds)
    events.push({ kind: hit ? 'lost' : 'collect', id: p.id })
    clear(p)
  }
}
