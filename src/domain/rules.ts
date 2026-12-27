export const rules = {
  hz: 60,
  seconds: 300,
  width: 40,
  depth: 26,
  spawnDistance: 9,
  speed: 6,
  acceleration: 36,
  playerRadius: 0.44,
  ballRadius: 0.14,
  shotSpeed: 24,
  baseScore: 10,
  lowHeight: 0.34,
  highHeight: 1.25,
  pickupRadius: 1,
  foodRadius: 1.2,
  foodCount: 4,
  jumpLift: 0.9,
  holdSeconds: 4,
  windupSeconds: 0.3,
  lockoutSeconds: 0.75,
  jumpSeconds: 0.8,
  proneSeconds: 0.65,
  blockSeconds: 0.4,
  recoverySeconds: 0.45,
  collectSeconds: 1,
  refillSeconds: 6,
  radishSeconds: 30,
} as const

export const ticks = (seconds: number) => Math.round(seconds * rules.hz)
export const duration = ticks(rules.seconds)
export const powers = [1, 2, 3, 5, 10] as const
export const foods = ['veg', 'fruit', 'chicken', 'fish', 'nuts', 'milk', 'egg'] as const
export const roster = [
  { name: 'Rafi', color: '#2461d8', symbol: '▲' },
  { name: 'Bruno', color: '#8544d4', symbol: '■' },
  { name: 'Zara', color: '#139957', symbol: '●' },
  { name: 'Maya', color: '#ffc21d', symbol: '◆' },
] as const
