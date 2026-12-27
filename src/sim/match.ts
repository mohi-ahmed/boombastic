import {
  carrier,
  idle,
  type Action,
  type Input,
  type Match,
  type MatchEvent,
  type Player,
} from '../domain/model'
import { duration, powers, rules, ticks } from '../domain/rules'
import { loose, resolveBall } from './combat'
import { separate, steer } from './motion'
import { poseTicks } from '../domain/pose'
import { claimItems, pickup, refill, settleItems } from './items'

export function newMatch(seed = 42): Match {
  const d = rules.spawnDistance
  const players: Player[] = [
    { x: 0, z: d },
    { x: -d, z: 0 },
    { x: 0, z: -d },
    { x: d, z: 0 },
  ].map((pos, id) => ({
    id,
    pos,
    vel: { x: 0, z: 0 },
    target: (id + 1) % 4,
    score: 0,
    hits: 0,
    stock: { 2: 0, 3: 0, 5: 0, 10: 0 },
    radish: false,
    selected: 1,
    pose: null,
    poseStart: 0,
    recoverAt: 0,
    claim: null,
    progress: 0,
  }))
  const m: Match = {
    tick: 0,
    seed: seed >>> 0,
    players,
    items: [],
    tieCursor: (seed >>> 0) & 3,
    ball: loose({ x: 0, z: 0 }),
  }
  refill(m)
  return m
}

function nextTarget(m: Match, p: Player) {
  const angle = (q: Player) => Math.atan2(q.pos.z - p.pos.z, q.pos.x - p.pos.x)
  const rivals = m.players.filter((q) => q !== p).sort((a, b) => angle(a) - angle(b) || a.id - b.id)
  return rivals[(rivals.findIndex((q) => q.id === p.target) + 1) % rivals.length].id
}

function act(m: Match, p: Player, action: Action) {
  if (p.pose) return
  if (action.kind === 'defend' && carrier(m.ball) !== p.id && m.tick >= p.recoverAt) {
    if (action.move === 'block' && !p.radish) return
    if (action.move === 'block') p.radish = false
    p.pose = action.move
    p.poseStart = m.tick
    p.recoverAt = m.tick + poseTicks[action.move] + ticks(rules.recoverySeconds)
    return
  }
  if (m.ball.kind !== 'held' || m.ball.owner !== p.id) return
  switch (action.kind) {
    case 'target':
      if (Number.isInteger(action.id) && m.players[action.id] && action.id !== p.id)
        p.target = action.id
      break
    case 'cycle':
      p.target = nextTarget(m, p)
      break
    case 'select':
      if (powers.includes(action.power) && (action.power === 1 || p.stock[action.power] > 0))
        p.selected = action.power
      break
    case 'throw':
      if (p.selected !== 1 && p.stock[p.selected] <= 0) return
      m.ball = {
        kind: 'windup',
        owner: p.id,
        target: p.target,
        shot: action.shot,
        power: p.selected,
        release: m.tick + ticks(rules.windupSeconds),
      }
      break
  }
}

export function step(state: Match, inputs: readonly Input[]) {
  const events: MatchEvent[] = []
  if (state.tick >= duration) return { state, events }
  // Positions are replaced, never modified in place. The previous snapshot is also used for sweeps.
  const m: Match = {
    ...state,
    players: state.players.map((p) => ({ ...p, stock: { ...p.stock } })),
    items: state.items.map((i) => ({ ...i })),
  }
  const b = m.ball
  if (b.kind === 'held' && m.tick - b.since >= ticks(rules.holdSeconds))
    m.ball = loose(m.players[b.owner].pos, b.owner, m.tick)
  for (const p of m.players) {
    if (p.pose && m.tick >= p.poseStart + poseTicks[p.pose]) p.pose = null
    const input = inputs[p.id] ?? idle()
    for (const action of input.actions) act(m, p, action)
    steer(p, input.move)
  }
  separate(m.players)
  claimItems(m, inputs)
  resolveBall(m, state.players, events)
  if (state.ball.kind === 'loose') pickup(m)
  settleItems(m, events)
  refill(m)
  m.tick++
  return { state: m, events }
}
