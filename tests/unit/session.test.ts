import { expect, it } from 'vitest'
import { MatchSession } from '../../src/app/session'
import { BotController, observe } from '../../src/bots/controller'
import { idle, standings, type MatchEvent } from '../../src/domain/model'
import { duration, rules } from '../../src/domain/rules'
import { delta, unit } from '../../src/domain/math'
import { newMatch } from '../../src/sim/match'

it('Bruno pursues possession, Zara looks for food and Maya runs into open space', () => {
  const m = newMatch(7)
  m.items = [{ id: 0, food: 'egg', power: 5, pos: { x: 10, z: -8 }, respawn: 0 }]
  const actions = [1, 2, 3].map((id) => {
    const bot = new BotController(id, 7)
    const decide = () => bot.decide(m.players[id], observe(m))
    expect(decide()).toEqual(idle())
    for (let i = 0; i < 25; i++) decide()
    return decide()
  })
  expect(actions[0].move).toEqual({ x: 1, z: 0 })
  expect(actions[1].move).toEqual(unit(delta(m.items[0].pos, m.players[2].pos)))
  expect(actions[2].move.x).toBeGreaterThan(0)
  expect(actions[2].move.z).toBeGreaterThan(0)
})
it('Zara abandons an active pickup after seeing the incoming low shot', () => {
  const m = newMatch(7)
  const me = m.players[2]
  me.claim = 0
  m.items[0].pos = me.pos
  const bot = new BotController(2, 7)
  const decide = () => bot.decide(me, observe(m))
  for (let i = 0; i < 25; i++) decide()
  expect(decide().collectHeld).toBe(true)
  m.ball = { kind: 'windup', target: 2, owner: 1, shot: 'low', power: 3, release: 18 }
  expect(decide().collectHeld).toBe(true)
  for (let i = 0; i < 24; i++) decide()
  const evasion = decide()
  expect(evasion.collectHeld).toBe(false)
  expect(evasion.move).not.toEqual(idle().move)
  expect(evasion.actions).toContainEqual({ kind: 'defend', move: 'jump' })
})

function play(fps: number, skipFrames = false) {
  const session = new MatchSession(75)
  const trace: [number, MatchEvent][] = []
  let longestLoose = 0,
    loose = 0
  const sample = () => {
    const { tick, ball } = session.state
    const input = idle()
    input.move.x = Math.floor(tick / 180) % 2 === 0 ? 1 : -1
    if (ball.kind === 'held' && ball.owner === 0)
      input.actions.push({ kind: 'throw', shot: tick % 2 ? 'low' : 'high' })
    return input
  }
  for (let i = 0; i <= fps * rules.seconds; i++) {
    if (skipFrames && i % 250 >= 125 && i % 250 < 150) continue
    session.advance((i * 1000) / fps, sample, (m, events) => {
      loose = m.ball.kind === 'loose' ? loose + 1 : 0
      longestLoose = Math.max(loose, longestLoose)
      for (const event of events) trace.push([m.tick, event])
    })
  }
  const end = session.state
  expect(end.tick).toBe(duration)
  expect(longestLoose).toBeLessThan(rules.hz * 15)
  return { end, trace, longestLoose }
}
it('replays 18,000 ticks with identical releases and outcomes at 30, 60, 120 Hz and after dropped frames', () => {
  const original = play(60)
  expect(original.trace.some(([, e]) => e.kind === 'release')).toBe(true)
  expect(original.trace.some(([, e]) => e.kind === 'hit')).toBe(true)
  console.log('seed 75', {
    results: standings(original.end.players).sorted.map((p) => [p.id, p.score, p.hits]),
    events: original.trace.length,
    longestLoose: original.longestLoose,
  })
  for (const fps of [30, 120]) expect(play(fps)).toEqual(original)
  expect(play(60, true)).toEqual(original)
}, 30000)
it('A08 pauses an airborne shot and starts three fresh rematches', () => {
  for (let n = 0; n <= 3; n++) {
    const session = new MatchSession(75 + n)
    expect(session.state).toEqual(newMatch(75 + n))
    let pause = 0
    for (let i = 0; i <= rules.seconds * 10; i++) {
      if (!pause && session.state.ball.kind === 'flying') {
        const before = structuredClone(session.state)
        pause = 60000
        session.clock.reset()
        session.advance((i - 1) * 100 + pause, idle, () => {
          throw Error('Tick while paused')
        })
        expect(session.state).toEqual(before)
      }
      session.advance(i * 100 + pause, idle, () => {})
    }
    expect(pause).toBeGreaterThan(0)
    expect(session.state.tick).toBe(duration)
    expect(standings(session.state.players).sorted[0].score).toBeGreaterThan(0)
  }
}, 30000)
