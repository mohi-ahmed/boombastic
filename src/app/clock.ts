import { rules } from '../domain/rules'

// Keep fractional steps and defer extra work to later frames on slow devices.
export class FixedClock {
  private previousMs: number | undefined
  private debt = 0

  reset() {
    this.previousMs = undefined
    this.debt = 0
  }

  advance(nowMs: number, onTick: () => void) {
    if (!Number.isFinite(nowMs)) return
    const dt = Math.max(0, nowMs - (this.previousMs ?? nowMs))
    this.previousMs = nowMs
    this.debt += (dt * rules.hz) / 1000
    const steps = Math.min(12, Math.floor(this.debt + 1e-8))
    for (let i = 0; i < steps; i++) onTick()
    this.debt = Math.max(0, this.debt - steps)
  }
}
