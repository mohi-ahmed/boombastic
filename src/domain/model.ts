import type { foods, powers } from './rules'

export type Vec = { x: number; z: number }
export type Power = (typeof powers)[number]
export type Boost = Exclude<Power, 1>
export type Food = (typeof foods)[number]
export type Shot = 'low' | 'high'
export type Defense = 'jump' | 'prone' | 'block'

export type Action =
  | { kind: 'target'; id: number }
  | { kind: 'cycle' }
  | { kind: 'select'; power: Power }
  | { kind: 'throw'; shot: Shot }
  | { kind: 'defend'; move: Defense }

export type Input = { move: Vec; collectHeld: boolean; actions: Action[] }
export const idle = (): Input => ({ move: { x: 0, z: 0 }, collectHeld: false, actions: [] })

export type Player = {
  id: number
  pos: Vec
  vel: Vec
  target: number
  score: number
  hits: number
  selected: Power
  stock: Record<Boost, number>
  radish: boolean
  pose: Defense | null
  poseStart: number
  recoverAt: number
  claim: number | null
  progress: number
}

type Reservation = { owner: number; target: number; shot: Shot; power: Power }
export type Ball =
  | { kind: 'loose'; pos: Vec; blocked: number; until: number }
  | { kind: 'held'; owner: number; since: number }
  | ({ kind: 'windup'; release: number } & Reservation)
  | ({ kind: 'flying'; pos: Vec; vel: Vec } & Reservation)

export type Item = { id: number; pos: Vec; respawn: number } & (
  { food: Food; power: Boost } | { food: 'radish'; power: 0 }
)

export type Match = {
  tick: number
  seed: number
  players: Player[]
  ball: Ball
  items: Item[]
  tieCursor: number
}
export type MatchEvent =
  | { kind: 'hit'; victim: number; thrower: number; points: number; pos: Vec; shot: Shot }
  | { kind: 'miss' }
  | { kind: 'release'; owner: number; shot: Shot; power: Power }
  | { kind: 'collect' | 'lost' | 'blocked'; id: number }

export const carrier = (ball: Ball) =>
  ball.kind === 'held' || ball.kind === 'windup' ? ball.owner : -1

export function standings(players: readonly Player[]) {
  const sorted = [...players].sort((a, b) => b.score - a.score || a.hits - b.hits || a.id - b.id)
  const winners = sorted.filter((p) => p.score === sorted[0].score && p.hits === sorted[0].hits)
  return { sorted, winners }
}
