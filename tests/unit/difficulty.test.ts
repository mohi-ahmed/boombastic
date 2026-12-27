import { expect, it } from 'vitest'
import { BotController, observe } from '../../src/bots/controller'
import { chooseTarget, readsShot, sidestep, bestPickup } from '../../src/bots/tactics'
import { levels, profiles, type Difficulty } from '../../src/bots/difficulty'
import { courtFraction, add } from '../../src/domain/math'
import { idle } from '../../src/domain/model'
import { rules, duration } from '../../src/domain/rules'
import { newMatch } from '../../src/sim/match'
import { MatchSession } from '../../src/app/session'
import { orderFor } from '../../src/view/setup'
import { RoundStats } from '../../src/app/stats'

it('a selected athlete replaces slot zero, all four identities remain unique', () => {
  for (const id of [0, 1, 2, 3]) {
    const order = orderFor(id)
    expect(order[0]).toBe(id)
    expect([...order].sort()).toEqual([0, 1, 2, 3])
  }
  expect(orderFor(50)).toEqual(orderFor(0))
})
it.each([1, 2, 3])(
  'changes reaction and throw time for bot %i without moving the player in the controller',
  (id) => {
    const times = levels.map((level) => {
      const match = newMatch(145)
      match.ball = { kind: 'held', owner: id, since: 0 }
      const bot = new BotController(id, 145, level)
      let movement = -1
      for (let t = 0; t < 240; t++) {
        match.tick = t
        const input = bot.decide(match.players[id], observe(match))
        if (movement < 0 && (input.move.x || input.move.z)) movement = t
        if (input.actions.some((a) => a.kind === 'throw')) return { movement, shot: t }
      }
      throw Error('No shot under ' + level)
    })
    for (const k of ['movement', 'shot'] as const) {
      expect(times[0][k]).toBeGreaterThan(times[1][k])
      expect(times[1][k]).toBeGreaterThan(times[2][k])
    }
  },
)
it.each(levels)('uses the best permitted power for a %s bot', (level) => {
  const match = newMatch(42)
  const me = match.players[1]
  match.ball = { kind: 'held', owner: 1, since: 0 }
  me.stock[2] = me.stock[10] = 1
  const bot = new BotController(1, 42, level)
  for (let t = 0; t < 240; t++) {
    match.tick = t
    const input = bot.decide(me, observe(match))
    const choice = input.actions.find((a) => a.kind === 'select')
    if (choice) {
      expect(choice.power).toBe(level === 'easy' ? 2 : 10)
      return
    }
  }
  throw Error('No shot under ' + level)
})
it('higher difficulty reads more attacks, without a perfect block rate', () => {
  const counts = levels.map(
    (key) =>
      Array.from({ length: 101 }, (_, tick) =>
        readsShot(84, tick, 1, profiles[key].defense),
      ).filter(Boolean).length,
  )
  expect(counts[0]).toBeLessThan(counts[1])
  expect(counts[1]).toBeLessThan(counts[2])
  expect(counts[2]).toBeLessThan(101)
})
it('recognizes a blocked throwing lane, high-value food and the edge of the island', () => {
  const m = newMatch(42)
  const [guard, me, target, other] = m.players
  me.pos = { x: 0, z: 0 }
  guard.pos = { x: 3, z: 0 }
  target.pos = { x: 6, z: 0 }
  other.pos = { x: 0, z: 8 }
  const seen = observe(m)
  expect(chooseTarget(me, seen, guard.id, profiles.easy.lead).id).toBe(target.id)
  expect(chooseTarget(me, seen, guard.id, profiles.hard.lead).id).toBe(other.id)
  seen.items = [
    { id: 0, pos: { x: 2, z: 0 }, power: 2, food: 'egg', respawn: 0 },
    { id: 1, pos: { x: -5, z: 0 }, power: 10, food: 'milk', respawn: 0 },
  ]
  expect(bestPickup(me, seen, profiles.hard.food).power).toBe(10)
  expect(bestPickup(me, seen, profiles.easy.food).power).toBe(2)
  seen.items.shift()
  expect(bestPickup(me, seen, profiles.easy.food, profiles.easy.maxPower)).toBeUndefined()
  me.pos = { x: 19.9, z: 0 }
  expect(courtFraction(add(me.pos, sidestep(me, { x: 19, z: -2 }, -1), 2))).toBeLessThan(1)
})

function trace(level: Difficulty, seed = 75) {
  const game = new MatchSession(seed, level)
  const stats = new RoundStats()
  let releases = 0,
    attempts = 0,
    missed = 0,
    maxBotPower = 1,
    loose = 0,
    longestLoose = 0
  const sample = () => {
    const input = idle(),
      m = game.state
    input.move.x = Math.floor(m.tick / 180) % 2 === 0 ? 1 : -1
    if (m.ball.kind === 'held' && m.ball.owner === 0)
      input.actions.push({ kind: 'throw', shot: m.tick % 2 ? 'low' : 'high' })
    return input
  }
  for (let i = 0; i <= rules.seconds * 10; i++)
    game.advance(i * 100, sample, (m, events, prev, command) => {
      stats.record(prev, m, events, command)
      loose = m.ball.kind === 'loose' ? loose + 1 : 0
      longestLoose = Math.max(loose, longestLoose)
      for (const e of events) {
        if (e.kind === 'release' && e.owner !== 0) {
          releases++
          maxBotPower = Math.max(maxBotPower, e.power)
        }
        if (e.kind === 'miss') missed++
      }
      for (const p of m.players.slice(1)) if (p.pose && p.poseStart === m.tick - 1) attempts++
    })
  expect(game.state.tick).toBe(duration)
  expect(releases).toBeGreaterThan(15)
  expect(maxBotPower).toBeLessThanOrEqual(profiles[level].maxPower)
  expect(longestLoose).toBeLessThan(15 * rules.hz)
  return {
    level,
    seed,
    maxBotPower,
    longestLoose,
    releases,
    attempts,
    missed,
    human: stats.summary(),
    points: game.state.players.map((p) => p.score),
  }
}
it.each(levels)(
  'plays a reproducible five-minute %s round',
  (level) => {
    const first = trace(level)
    expect(trace(level)).toEqual(first)
    console.log(JSON.stringify(first))
    const rounds = [first, ...[7, 33, 99, 145, 713].map((seed) => trace(level, seed))]
    console.log(
      JSON.stringify({
        level,
        seeds: rounds.map((r) => r.seed),
        hits: rounds.reduce((n, r) => n + r.human.onTarget, 0),
        shots: rounds.reduce((n, r) => n + r.human.throws, 0),
        maxPower: Math.max(...rounds.map((r) => r.maxBotPower)),
        worstLooseSeconds: Math.max(...rounds.map((r) => r.longestLoose)) / rules.hz,
        defenses: rounds.reduce((n, r) => n + r.attempts, 0),
      }),
    )
  },
  30000,
)
it('records manual actions independently of auto-target, including pause-safe frame stats', () => {
  const stats = new RoundStats(),
    m = newMatch()
  m.ball = { kind: 'held', owner: 0, since: 0 }
  const after = structuredClone(m)
  after.tick = 61
  after.players[0].target = 3
  stats.record(m, after, [], idle())
  expect(stats.summary().firstSeconds.targetChange).toBeUndefined()
  stats.record(m, after, [{ kind: 'release', owner: 0, power: 10, shot: 'low' }], {
    ...idle(),
    actions: [{ kind: 'cycle' }],
  })
  for (const ms of [16, 17, 18, 19, 20]) stats.frame(ms)
  expect(stats.summary()).toMatchObject({
    firstSeconds: { targetChange: 1.02, shot: 1.02 },
    medianMs: 18,
    p95Ms: 20,
    tenThrown: 1,
  })
})
