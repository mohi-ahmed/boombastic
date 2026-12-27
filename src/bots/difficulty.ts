export const levels = ['easy', 'medium', 'hard'] as const
export type Difficulty = (typeof levels)[number]
export const profiles = {
  easy: {
    reaction: [0, 0.48, 0.61, 0.54],
    wait: 1.48,
    defense: 0.27,
    lead: 0,
    food: 0,
    pace: 0.78,
    maxPower: 2,
  },
  medium: {
    reaction: [0, 0.28, 0.4, 0.33],
    wait: 0.62,
    defense: 0.63,
    lead: 0.18,
    food: 0.32,
    maxPower: 10,
    pace: 1,
  },
  hard: {
    reaction: [0, 0.2, 0.26, 0.23],
    wait: 0.28,
    defense: 0.87,
    lead: 0.37,
    food: 0.65,
    maxPower: 10,
    pace: 1,
  },
} as const

export function isDifficulty(value: unknown): value is Difficulty {
  return levels.some((d) => d === value)
}
