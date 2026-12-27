import type { Defense, Player, Shot } from './model'
import { rules, ticks } from './rules'

export const poseTicks: Record<Defense, number> = {
  jump: ticks(rules.jumpSeconds),
  prone: ticks(rules.proneSeconds),
  block: ticks(rules.blockSeconds),
}

export function lift(p: Player, tick: number) {
  if (p.pose !== 'jump') return 0
  const t = Math.max(0, Math.min(1, (tick - p.poseStart) / poseTicks.jump))
  return 4 * rules.jumpLift * t * (1 - t)
}

export const shotY = (shot: Shot) => (shot === 'low' ? rules.lowHeight : rules.highHeight)
