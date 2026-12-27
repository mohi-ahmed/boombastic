import type { MatchSession } from '../app/session'
import type { RoundStats } from '../app/stats'
import { roster, rules } from '../domain/rules'
import { get } from './hud'

export function report(session: MatchSession, stats: RoundStats, order: number[]) {
  const details = get<HTMLDetailsElement>('report')
  details.open = false
  const summary = stats.summary()
  const settings = document.body.dataset
  const data = {
    level: session.difficulty,
    seed: session.seed,
    seconds: Math.round(session.state.tick / rules.hz),
    character: settings.hero,
    browser: navigator.userAgent,
    viewport: [innerWidth, innerHeight],
    quality: settings.quality,
    ...summary,
    scores: session.state.players.map((p) => ({
      name: roster[order[p.id]].name,
      points: p.score,
      hits: p.hits,
      inventory: p.stock,
    })),
  }
  const seconds = (v?: number) => (v === undefined ? '—' : v + 's')
  const first = summary.firstSeconds
  get('performance').textContent =
    `${summary.onTarget} hits / ${summary.throws} shots  ·  ${summary.pickups} pickups
First run ${seconds(first.run)}  ·  Target change ${seconds(first.targetChange)}  ·  Throw ${seconds(first.shot)}
Median ${summary.medianMs ?? '—'} ms  ·  p95 ${summary.p95Ms ?? '—'} ms`
  const link = get<HTMLAnchorElement>('saveReport')
  link.href =
    'data:application/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(data, null, 2))
  link.download = 'Coconut-Cove-' + session.seed + '.json'
}
