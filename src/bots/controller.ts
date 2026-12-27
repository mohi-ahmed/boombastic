import { add, delta, distance, scale, unit } from '../domain/math'
import { carrier, idle, type Input, type Match, type Player, type Vec } from '../domain/model'
import { bestPickup, chooseTarget, readsShot, sidestep } from './tactics'
import { profiles, type Difficulty } from './difficulty'
import { rules, ticks } from '../domain/rules'

export function observe(m: Match) {
  return {
    tick: m.tick,
    ball: m.ball,
    items: m.items.filter((i) => !i.respawn),
    runners: m.players.map(({ pos, id, pose, vel, claim }) => ({
      pos,
      id,
      pose,
      vel,
      collecting: claim !== null,
    })),
  }
}
type World = ReturnType<typeof observe>

export class BotController {
  private memory: World[] = []
  private previousTarget = -1
  private readonly delay: number
  private readonly offset: number
  private readonly profile
  private threatTick = -1
  constructor(
    private readonly id: number,
    seed: number,
    level: Difficulty = 'medium',
  ) {
    this.profile = profiles[level]
    this.delay = ticks(this.profile.reaction[id])
    this.offset = (seed + id * 41) % 67
  }

  decide(me: Readonly<Player>, world: World): Input {
    const input = idle()
    this.memory.push(world)
    if (this.memory.length <= this.delay) return input
    const seen = this.memory.shift()!
    const ball = seen.ball
    const run = (destination: Vec) => {
      input.move = scale(unit(delta(destination, me.pos)), this.profile.pace)
    }
    const cycle = Math.floor((seen.tick + this.offset) / 90)
    const open = {
      x: 14 * Math.cos(cycle * 1.7 + me.id * 2.1),
      z: 8 * Math.sin(cycle * 1.7 + me.id * 2.1),
    }
    if (carrier(world.ball) === me.id) {
      run(open)
      if (ball.kind !== 'held' || ball.owner !== me.id) return input
      const target = chooseTarget(me, seen, this.previousTarget, this.profile.lead)
      if (seen.tick - ball.since >= ticks(this.profile.wait + me.id * 0.17)) {
        const power =
          ([10, 5, 3, 2] as const).find((b) => b <= this.profile.maxPower && me.stock[b] > 0) ?? 1
        input.actions.push(
          { kind: 'target', id: target.id },
          { kind: 'select', power },
          {
            kind: 'throw',
            shot:
              this.profile.lead > 0 && target.pose === 'prone'
                ? 'low'
                : this.profile.lead > 0 && target.pose === 'jump'
                  ? 'high'
                  : (cycle + me.id) % 2
                    ? 'high'
                    : 'low',
          },
        )
        this.previousTarget = target.id
      }
      return input
    }

    const threatened = (ball.kind === 'windup' || ball.kind === 'flying') && ball.target === me.id
    if (threatened) {
      const origin = ball.kind === 'windup' ? seen.runners[ball.owner].pos : ball.pos
      if (ball.kind === 'windup') this.threatTick = ball.release
      else if (this.threatTick === -1) this.threatTick = seen.tick
      const reacts = readsShot(this.offset, this.threatTick, ball.owner, this.profile.defense)
      if (!reacts) return input
      input.move = scale(sidestep(me, origin, cycle % 2 === 0 ? 1 : -1), this.profile.pace)
      const timeToArrival =
        distance(origin, me.pos) / rules.shotSpeed +
        (ball.kind === 'windup' ? (ball.release - seen.tick) / rules.hz : 0) -
        this.delay / rules.hz
      if (timeToArrival < (me.radish ? 0.32 : 0.57)) {
        input.actions.push({
          kind: 'defend',
          move: me.radish ? 'block' : ball.shot === 'low' ? 'jump' : 'prone',
        })
      }
      return input
    }

    const dist = (pos: Vec) => distance(me.pos, pos)
    this.threatTick = -1
    const item = bestPickup(me, seen, this.profile.food, this.profile.maxPower)
    if (
      ball.kind === 'held' &&
      this.id === 1 &&
      seen.tick - ball.since >= ticks(rules.holdSeconds / 2)
    ) {
      // Close in on a visibly stalled carrier before the automatic drop.
      run(seen.runners[ball.owner].pos)
    } else if (ball.kind === 'loose' && (this.id === 1 || dist(ball.pos) < 5 || !item)) {
      run(ball.pos)
    } else if (
      item &&
      (this.id === 2 || dist(item.pos) < 5 || me.claim !== null || cycle % 3 === 1)
    ) {
      if (dist(item.pos) < 0.92) input.collectHeld = true
      else run(item.pos)
    } else if (ball.kind === 'flying' && this.id === 1) {
      run(add(ball.pos, ball.vel, 0.2))
    } else run(open)
    return input
  }
}
