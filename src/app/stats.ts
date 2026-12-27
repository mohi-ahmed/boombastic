import type { Match, MatchEvent, Input } from '../domain/model'
import { distance, length } from '../domain/math'
import { rules } from '../domain/rules'

// One local report per match. Timing comes from simulation ticks and presentation intervals.
export class RoundStats {
  private frames: number[] = []
  private first: { run?: number; targetChange?: number; shot?: number } = {}
  private throws = 0
  private onTarget = 0
  private pickups = 0
  private steals = 0
  private tens = 0
  private tensUsed = 0
  private tensScored = 0
  private range = 0
  private travelled = 0
  frame(ms: number) {
    if (ms > 0 && Number.isFinite(ms)) this.frames.push(ms)
  }
  record(before: Match, state: Match, events: MatchEvent[], input: Input) {
    const p = state.players[0],
      previous = before.players[0]
    const seconds = Math.round((state.tick * 100) / rules.hz) / 100
    this.travelled += distance(previous.pos, p.pos)
    if (length(input.move) > 0.1 && length(p.vel) > 0.1) this.first.run ??= seconds
    if (
      before.ball.kind === 'held' &&
      before.ball.owner === 0 &&
      previous.target !== p.target &&
      input.actions.some((a) => a.kind === 'target' || a.kind === 'cycle')
    )
      this.first.targetChange ??= seconds
    if (previous.stock[10] < p.stock[10]) this.tens++
    for (const event of events) {
      if (event.kind === 'release' && event.owner === 0) {
        this.first.shot ??= seconds
        this.throws++
        this.range += distance(p.pos, state.players[p.target].pos)
        if (event.power === 10) this.tensUsed++
      }
      if (event.kind === 'hit' && event.thrower === 0 && event.points > 0) {
        this.onTarget++
        if (event.points === rules.baseScore * 10) this.tensScored++
      }
      if (event.kind === 'collect' && event.id === 0) this.pickups++
      if (event.kind === 'lost' && event.id === 0) this.steals++
    }
  }
  summary() {
    const samples = [...this.frames].sort((a, b) => a - b)
    const percentile = (n: number) =>
      samples.length ? Number(samples[Math.ceil(samples.length * n) - 1].toFixed(2)) : null
    return {
      firstSeconds: { ...this.first },
      distanceMetres: Math.round(this.travelled),
      throws: this.throws,
      onTarget: this.onTarget,
      averageRangeMetres: this.throws ? Number((this.range / this.throws).toFixed(1)) : null,
      pickups: this.pickups,
      pickupsLost: this.steals,
      tenCollected: this.tens,
      tenThrown: this.tensUsed,
      tenScored: this.tensScored,
      frames: samples.length,
      medianMs: percentile(0.5),
      p95Ms: percentile(0.95),
      over33ms: samples.filter((t) => t > 33.3).length,
    }
  }
}
