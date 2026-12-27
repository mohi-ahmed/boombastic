import { BotController, observe } from '../bots/controller'
import type { Input, Match, MatchEvent } from '../domain/model'
import { duration } from '../domain/rules'
import { newMatch, step } from '../sim/match'
import { FixedClock } from './clock'
import type { Difficulty } from '../bots/difficulty'

type Present = (state: Match, events: MatchEvent[], previous: Match, input: Input) => void

// One instance per match. Restarting also discards the clock debt and bot perception history.
export class MatchSession {
  private readonly bots: BotController[]
  readonly clock = new FixedClock()
  state: Match

  constructor(
    readonly seed: number,
    readonly difficulty: Difficulty = 'medium',
  ) {
    this.state = newMatch(seed)
    this.bots = this.state.players.slice(1).map((p) => new BotController(p.id, seed, difficulty))
  }
  advance(now: number, sample: () => Input, present: Present) {
    this.clock.advance(now, () => {
      if (this.state.tick >= duration) return
      const view = observe(this.state)
      const inputs = [
        sample(),
        ...this.bots.map((bot, i) => bot.decide(this.state.players[i + 1], view)),
      ]
      const previous = this.state
      const next = step(previous, inputs)
      this.state = next.state
      present(next.state, next.events, previous, inputs[0])
    })
  }
}
