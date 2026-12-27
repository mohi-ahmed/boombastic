import { it, expect } from 'vitest'
import { idle, carrier } from '../../src/domain/model'
import { MatchSession } from '../../src/app/session'
import { rules, ticks } from '../../src/domain/rules'

it('challenges a stationary or retreating human instead of letting them repeatedly reclaim a timeout', () => {
  for (const seed of [7, 42, 75, 78, 812, 1024]) {
    for (const move of [0, 1]) {
      const game = new MatchSession(seed)
      let previous = 0,
        longest = 0,
        shots = 0
      const player = idle()
      player.move.x = move
      for (let i = 0; i <= rules.seconds * 10; i++) {
        game.advance(
          i * 100,
          () => player,
          (state, events) => {
            if (carrier(state.ball) > 0) {
              longest = Math.max(longest, state.tick - previous)
              previous = state.tick
            }
            if (events.some((e) => e.kind === 'release')) shots++
          },
        )
      }
      longest = Math.max(longest, game.state.tick - previous)
      expect(
        longest,
        'longest interval without bot possession, seed ' + seed + ' direction ' + move,
      ).toBeLessThan(ticks(25))
      expect(shots).toBeGreaterThan(30)
    }
  }
}, 30000)
