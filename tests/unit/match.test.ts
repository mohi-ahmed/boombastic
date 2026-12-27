import { describe, expect, it } from 'vitest'
import { FixedClock } from '../../src/app/clock'
import { BotController, observe } from '../../src/bots/controller'
import { courtFraction, distance, length } from '../../src/domain/math'
import {
  idle,
  standings,
  type Match,
  type Input,
  type Boost,
  type Shot,
} from '../../src/domain/model'
import { rules, foods, ticks, duration } from '../../src/domain/rules'
import { newMatch, step } from '../../src/sim/match'
import { aim, takeBall } from '../../src/sim/combat'

function run(m: Match, n: number, input = idle()) {
  for (let i = 0; i < n; i++) m = step(m, [input]).state
  return m
}
const move = (x: number, z: number): Input => ({ ...idle(), move: { x, z } })

describe('Fixed-step court', () => {
  it('preserves half-stick speed and separates runners at the edge', () => {
    expect(length(run(newMatch(), 12, move(0.5, 0)).players[0].vel)).toBeCloseTo(3)
    expect(length(run(newMatch(), 12, move(1, 0)).players[0].vel)).toBeCloseTo(6)
    const start = newMatch()
    start.players[0].pos = { x: 20, z: 0 }
    start.players[1].pos = { x: 20, z: 0 }
    const end = run(start, 8)
    expect(distance(end.players[0].pos, end.players[1].pos)).toBeCloseTo(rules.playerRadius * 2)
    for (const p of end.players) expect(courtFraction(p.pos)).toBeLessThanOrEqual(1)
  })
  it('starts all players nine metres away and supports reproducible item positions', () => {
    const m = newMatch(10)
    expect(m).toEqual(newMatch(10))
    expect(m.items).not.toEqual(newMatch(11).items)
    expect(m.players.map((p) => length(p.pos))).toEqual([9, 9, 9, 9])
    expect(m.items).toHaveLength(4)
  })
  it('normalizes diagonal movement and rejects invalid coordinates', () => {
    const m = run(newMatch(), 20, move(1, 1))
    expect(length(m.players[0].vel)).toBeCloseTo(rules.speed)
    expect(run(m, 20, move(Infinity, NaN)).players[0].vel).toEqual({ x: 0, z: 0 })
  })
  it('A01 runs two seconds right, reverses and keeps the same target with a ball', () => {
    const start = newMatch()
    takeBall(start, start.players[0])
    const right = run(start, 120, move(1, 0))
    expect(right.players[0].pos.x).toBeGreaterThan(11)
    const left = run(right, 120, move(-1, 0))
    expect(left.players[0].pos.x).toBeLessThan(2)
    expect(left.players[0].target).toBe(start.players[0].target)
    expect(left.ball.kind).toBe('held')
    expect(start.players[0].pos.x).toBe(0)
  })
  it('A02 slides tangentially at the oval and stays inside in every direction', () => {
    let m = newMatch()
    m.players[0].pos = { x: 20, z: 0 }
    m = run(m, 10, move(1, 1))
    expect(m.players[0].pos.z).toBeGreaterThan(0.1)
    for (const input of [move(1, 0), move(0, 1), move(-1, 0), move(0, -1)]) {
      for (let n = 0; n < 420; n++) {
        m = step(m, [input]).state
        expect(courtFraction(m.players[0].pos)).toBeLessThanOrEqual(1 + 1e-10)
      }
    }
  })
  it('produces the same result at 30, 60 and 120 Hz and discards paused time', () => {
    const outputs = [30, 60, 120].map((hz) => {
      const clock = new FixedClock()
      let m = newMatch()
      const frame = (time: number) =>
        clock.advance(time, () => {
          m = step(m, [move(1, 0)]).state
        })
      for (let i = 0; i <= hz; i++) frame((i * 1000) / hz)
      clock.reset()
      frame(20000)
      expect(m.tick).toBe(60)
      return m
    })
    expect(outputs[0]).toEqual(outputs[1])
    expect(outputs[1]).toEqual(outputs[2])
  })
})

function impending(shot: Shot = 'low') {
  const m = newMatch()
  m.ball = {
    kind: 'flying',
    power: 3,
    shot,
    owner: 1,
    target: 0,
    pos: { x: -0.7, z: 9 },
    vel: { x: 24, z: 0 },
  }
  return m
}

describe('Shots and power', () => {
  it('rotates possession on an exact tie and ignores self-targets', () => {
    const start = newMatch(1)
    start.players[0].pos = { x: 0, z: 0.8 }
    start.players[1].pos = { x: 0, z: -0.8 }
    const end = run(start, 1)
    expect(end.ball).toMatchObject({ kind: 'held', owner: 1 })
    expect(end.tieCursor).toBe(2)
    const input = idle()
    input.actions.push({ kind: 'target', id: 1 })
    expect(step(end, [idle(), input]).state.players[1].target).toBe(0)
  })
  it('allows a single food claim, releases on movement, then refills the item', () => {
    const start = newMatch()
    start.players[0].pos = { x: 5, z: 5 }
    start.players[1].pos = { x: 6, z: 5 }
    start.items[0] = { id: 0, pos: { x: 5.4, z: 5 }, food: 'fish', power: 2, respawn: 0 }
    const collect = { ...idle(), collectHeld: true }
    const claims = step(start, [collect, collect]).state
    expect(claims.players.map((p) => p.claim)).toEqual([0, null, null, null])
    const moved = step(claims, [{ ...move(-1, 0), collectHeld: true }, collect]).state
    expect(moved.players[1].claim).toBe(0)
    let m = moved
    for (let i = 0; i < ticks(rules.collectSeconds); i++) m = step(m, [idle(), collect]).state
    expect(m.players[1].stock[2]).toBe(1)
    expect(m.items[0].respawn).toBeGreaterThan(m.tick)
    expect(run(m, ticks(rules.refillSeconds)).items[0].respawn).toBe(0)
  })
  it('A03 leads a steady runner but misses after a reversal in either direction', () => {
    for (const sign of [1, -1]) {
      for (const evade of [false, true]) {
        let m = newMatch()
        const p = m.players[0],
          origin = { x: 0, z: 12 * sign }
        p.pos = { x: 0, z: -12 * sign }
        p.vel = { x: 6 * sign, z: 0 }
        m.players[1].pos = origin
        m.players[2].pos = { x: -10, z: -3 }
        const dir = aim(origin, p)
        m.ball = {
          kind: 'flying',
          owner: 1,
          target: 0,
          power: 1,
          shot: 'high',
          pos: origin,
          vel: { x: 24 * dir.x, z: 24 * dir.z },
        }
        for (let i = 0; i < 90; i++)
          m = step(m, [move(sign * (evade && i >= 15 ? -1 : 1), 0)]).state
        expect(m.players[0].hits).toBe(evade ? 0 : 1)
        expect(m.players[1].score).toBe(evade ? 0 : 10)
      }
    }
  })
  it('A03 interception transfers ownership with one hit and no score', () => {
    const m = impending()
    if (m.ball.kind === 'flying') m.ball.target = 2
    const end = run(m, 3)
    expect(end.ball).toMatchObject({ kind: 'held', owner: 0 })
    expect(end.players[1].score).toBe(0)
    expect(end.players[0].hits).toBe(1)
  })
  it('only consumes the locked charge once at release', () => {
    const m = newMatch()
    takeBall(m, m.players[0])
    m.players[0].stock[5] = 1
    const input = idle()
    input.actions = [
      { kind: 'target', id: 0 },
      { kind: 'select', power: 5 },
      { kind: 'throw', shot: 'low' },
      { kind: 'select', power: 1 },
    ]
    const pending = run(m, ticks(rules.windupSeconds), input)
    expect(pending.players[0].stock[5]).toBe(1)
    expect(run(pending, 5).players[0].stock[5]).toBe(0)
    expect(pending.ball).toMatchObject({ kind: 'windup', power: 5, target: 1 })
  })
  it('locks out the old owner temporarily after the hold timer', () => {
    const m = newMatch()
    takeBall(m, m.players[0])
    const dropped = run(m, ticks(4) + 1)
    expect(dropped.ball.kind).toBe('loose')
    expect(run(dropped, ticks(0.75)).ball.kind).toBe('held')
  })
  it('A04 awards each of seven foods with each selectable boost', () => {
    for (const food of foods)
      for (const power of [2, 3, 5, 10] as const) {
        const m = newMatch()
        m.items[0] = { id: 0, pos: m.players[0].pos, food, power, respawn: 0 }
        const end = run(m, 60, { ...idle(), collectHeld: true })
        expect(end.players[0].stock[power]).toBe(1)
        const hit = impending()
        if (hit.ball.kind === 'flying') hit.ball.power = power
        expect(run(hit, 2).players[1].score).toBe(power * 10)
      }
  })
  it.each([58, 59, 60])(
    'A05 body hit after %i collection steps protects prior inventory',
    (count) => {
      const m = newMatch()
      const power: Boost = 5
      m.items[0] = { id: 0, pos: m.players[0].pos, food: 'egg', power, respawn: 0 }
      m.players[0].stock[2] = 1
      const collecting = { ...idle(), collectHeld: true }
      const pending = run(m, count, collecting)
      pending.ball = impending().ball
      const end = run(pending, 1, collecting)
      expect(end.players[0].stock).toMatchObject({ 2: 1, 5: count === 60 ? 1 : 0 })
      expect(end.players[0].hits).toBe(1)
      expect(end.items[0].respawn).toBeGreaterThan(0)
    },
  )
  it('A06 respects height, body pose, radish consumption and expiry', () => {
    for (const shot of ['low', 'high'] as const) {
      for (const pose of ['jump', 'prone', 'block', null] as const) {
        const m = impending(shot)
        const p = m.players[0]
        p.radish = true
        const input = idle()
        if (pose === 'block') input.actions.push({ kind: 'defend', move: 'block' })
        else if (pose) {
          p.pose = pose
          p.poseStart = -20
        }
        const end = run(m, 1, input)
        const safe = pose === 'block' || (shot === 'low' ? pose === 'jump' : pose === 'prone')
        expect(end.players[0].hits).toBe(safe ? 0 : 1)
        if (pose === 'block') {
          expect(end.players[0].radish).toBe(false)
          expect(end.ball.kind).toBe('loose')
        }
      }
    }
    const late = impending()
    late.players[0].pose = 'block'
    late.players[0].poseStart = -24
    expect(run(late, 1).players[0].hits).toBe(1)
  })
})
it('A07 final tick counts once, then score freezes and equal winners share rank', () => {
  const m = impending()
  m.tick = duration - 1
  const end = run(m, 1)
  expect(run(end, 5)).toBe(end)
  expect(end.players[1].score).toBe(30)
  end.players[2].score = 30
  expect(standings(end.players).winners).toHaveLength(2)
  end.players[2].hits = 1
  expect(standings(end.players).winners.map((p) => p.id)).toEqual([1])
})
it('runs a seeded five-minute match with three independent controllers', () => {
  const play = () => {
    let m = newMatch(75)
    const bots = [1, 2, 3].map((id) => new BotController(id, m.seed))
    const touched = new Set<number>()
    const decisions: string[] = []
    let looseTicks = 0
    for (let i = 0; i < duration; i++) {
      const view = observe(m)
      const input = idle()
      if (m.ball.kind === 'held' && m.ball.owner === 0)
        input.actions.push({ kind: 'throw', shot: 'high' })
      const commands = bots.map((b, index) => b.decide(m.players[index + 1], view))
      if (i % 30 === 0 || commands.some((c) => c.actions.length))
        decisions.push(JSON.stringify([i, commands]))
      const next = step(m, [input, ...commands])
      m = next.state
      looseTicks = m.ball.kind === 'loose' ? looseTicks + 1 : 0
      if (looseTicks > ticks(15)) throw Error('Stranded ball at ' + m.tick)
      if (m.ball.kind === 'flying') touched.add(m.ball.owner)
      if (
        m.players.some(
          (p) =>
            !Number.isFinite(distance(p.pos, { x: 0, z: 0 })) ||
            courtFraction(p.pos) > 1.00001 ||
            Object.values(p.stock).some((n) => n < 0),
        )
      )
        throw Error('Invalid state at tick ' + m.tick)
    }
    expect([...touched]).toEqual(expect.arrayContaining([1, 2, 3]))
    expect(m.players.reduce((sum, p) => sum + p.score, 0)).toBeGreaterThan(0)
    return { m, decisions }
  }
  expect(play()).toEqual(play())
}, 15000)
