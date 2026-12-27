import './style.css'
import './menu.css'
import { matchSetup } from './view/setup'
import { RoundStats } from './app/stats'
import { report } from './view/report'
import { MatchSession } from './app/session'
import { preferences, remember } from './app/preferences'
import { carrier } from './domain/model'
import { duration } from './domain/rules'
import { controls } from './input/controls'
import { createArena } from './view/arena'
import { buildHud, get } from './view/hud'
import { sound } from './view/audio'

type Phase =
  | 'home'
  | 'instructions'
  | 'settings'
  | 'loading'
  | 'fallback'
  | 'intro'
  | 'countdown'
  | 'playing'
  | 'paused'
  | 'finished'
const game = get('game'),
  canvas = game.querySelector('canvas')!
const hud = buildHud(),
  audio = sound(),
  prefs = preferences()
let session = new MatchSession(42)
let stats = new RoundStats()
const input = controls(game, togglePause, () => carrier(session.state.ball) === 0)
let arena: ReturnType<typeof createArena> | undefined
let phase: Phase = 'home',
  request = 0,
  lost = false
let deadline = 0,
  lastFrame = 0,
  remaining = 0,
  lastCount = 0,
  resultStart = 0,
  skipIntro = false
const primary = get<HTMLButtonElement>('primary')
const setup = matchSetup()

function configure() {
  document.body.dataset.quality = prefs.lite ? 'low' : 'full'
  document.body.dataset.motion = prefs.reduced ? 'reduced' : 'full'
  document.body.dataset.muted = String(prefs.mute)
  arena?.configure(prefs.lite, prefs.reduced)
}
for (const key of ['mute', 'lite', 'reduced'] as const) {
  const control = get<HTMLInputElement>(key)
  control.checked = prefs[key]
  control.onchange = () => {
    prefs[key] = control.checked
    remember(prefs)
    configure()
  }
}
function setPhase(next: Phase) {
  phase = next
  document.body.dataset.phase = next
  const home = ['home', 'instructions', 'settings'].includes(next)
  game.hidden = home
  get('home').hidden = !home
  get('overlay').hidden = ['home', 'intro', 'countdown', 'playing'].includes(next)
  get('results').hidden = next !== 'finished'
  get('report').hidden = next !== 'finished' && next !== 'paused'
  if (!get('report').hidden) report(session, stats, setup().order)
  get('instructions').hidden = next !== 'instructions'
  get('loading').hidden = next !== 'loading'
  get('preferences').hidden = next !== 'settings' && next !== 'paused'
  get('arrive').hidden = next !== 'intro'
  get('retry').hidden = get('fallback').hidden = next !== 'fallback'
  get('homeButton').hidden = next === 'settings' || next === 'loading'
  get('title').textContent =
    next === 'instructions'
      ? 'How to play'
      : next === 'settings'
        ? 'Settings'
        : next === 'loading'
          ? 'Loading island'
          : next === 'fallback'
            ? 'Use simple models?'
            : lost
              ? 'Restoring graphics…'
              : 'Paused'
  primary.hidden = next === 'loading'
  primary.disabled = lost && next !== 'settings'
  primary.textContent =
    next === 'finished'
      ? 'Rematch'
      : next === 'instructions'
        ? 'Play match'
        : next === 'settings'
          ? 'Done'
          : next === 'fallback'
            ? 'Continue'
            : 'Resume'
  if (next === 'finished') hud.showResults(session.state)
  input.setActive(['loading', 'intro', 'playing', 'countdown'].includes(next))
  session.clock.reset()
  lastFrame = 0
  audio.enable(
    !prefs.mute && ['loading', 'intro', 'countdown', 'playing', 'finished'].includes(next),
  )
  if (!get('overlay').hidden && !primary.hidden) primary.focus()
}
function draw(view?: Parameters<ReturnType<typeof createArena>['draw']>[3]) {
  if (!view) hud.refresh(session.state)
  arena?.draw(session.state, hud.targets, hud.items, view)
}
function countdown(ms = 3000) {
  lastCount = 0
  hud.refresh(session.state)
  get('status').textContent = String(Math.ceil(ms / 1000))
  deadline = performance.now() + ms
  setPhase('countdown')
}
function frame(now: number) {
  if (lost) return
  if (lastFrame && (phase === 'playing' || phase === 'countdown')) arena?.adapt(now - lastFrame)
  if (lastFrame && phase === 'playing') stats.frame(now - lastFrame)
  lastFrame = now
  if (phase === 'intro') {
    const t = Math.max(0, 1 - (deadline - now) / 3200)
    if (t >= 1) countdown()
    else draw({ intro: t })
  } else if (phase === 'countdown') {
    draw()
    const count = Math.ceil((deadline - now) / 1000)
    get('status').textContent = String(Math.max(1, count))
    if (count !== lastCount && count > 0) audio.countdown()
    lastCount = count
    if (count <= 0) setPhase('playing')
  } else if (phase === 'playing') {
    session.advance(now, input.sample, (state, events, previous, command) => {
      stats.record(previous, state, events, command)
      if (events.length) {
        hud.notify(events, state.tick)
        arena?.notify(events, state)
      }
      audio.effects(state, events)
    })
    draw()
    if (session.state.tick >= duration) {
      resultStart = now
      setPhase('finished')
    }
  } else if (phase === 'finished') {
    draw({ results: prefs.reduced ? 0.32 : (now - resultStart) / 1000 })
    if (prefs.reduced || now - resultStart > 4000) {
      audio.enable(false)
      return
    }
  } else return
  request = requestAnimationFrame(frame)
}
function start() {
  arena?.reset()
  hud.reset()
  audio.reset()
  if (!skipIntro && !prefs.reduced) {
    setPhase('intro')
    deadline = performance.now() + 3200
  } else countdown()
  if (lost || document.hidden) pause()
  else request = requestAnimationFrame(frame)
}
async function begin() {
  if (lost) return
  cancelAnimationFrame(request)
  skipIntro = phase === 'finished'
  setPhase('loading')
  get('error').hidden = true
  try {
    arena ??= createArena(canvas, get('bounds'))
    configure()
    const { level, order } = setup()
    stats = new RoundStats()
    session = new MatchSession(crypto.getRandomValues(new Uint32Array(1))[0], level)
    hud.assign(order)
    arena.assign(order)
    const failed = await arena.load()
    canvas.dataset.models = String(session.state.players.length - failed)
    if (failed) setPhase('fallback')
    else start()
  } catch (err) {
    setPhase('home')
    get('error').hidden = false
    get('error').textContent = err instanceof Error ? err.message : 'Unable to start 3D rendering.'
  }
}
function pause() {
  if (phase !== 'playing' && phase !== 'countdown' && phase !== 'intro') return
  remaining =
    phase === 'intro' ? 3000 : phase === 'countdown' ? Math.max(0, deadline - performance.now()) : 0
  cancelAnimationFrame(request)
  setPhase('paused')
}
function togglePause() {
  if (phase === 'paused' && !lost) {
    if (remaining > 0) countdown(remaining)
    else setPhase('playing')
    arena?.resize()
    request = requestAnimationFrame(frame)
  } else if (phase === 'settings' || phase === 'instructions') setPhase('home')
  else pause()
}
get('play').onclick = begin
get('help').onclick = () => setPhase('instructions')
get('options').onclick = () => setPhase('settings')
get('skip').onclick = () => countdown()
get('pause').onclick = pause
get('retry').onclick = begin
primary.onclick = () => {
  if (phase === 'paused' || phase === 'settings') togglePause()
  else if (phase === 'fallback') start()
  else void begin()
}
get('homeButton').onclick = () => {
  cancelAnimationFrame(request)
  setPhase('home')
}
window.addEventListener('blur', pause)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause()
})
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault()
  lost = true
  pause()
  primary.disabled = true
  get<HTMLButtonElement>('play').disabled = true
  if (phase === 'paused') get('title').textContent = 'Restoring graphics…'
})
canvas.addEventListener('webglcontextrestored', () => {
  lost = false
  primary.disabled = false
  get<HTMLButtonElement>('play').disabled = false
  // Three restores its internal buffers during the same event dispatch.
  requestAnimationFrame(() => {
    if (phase === 'paused') {
      get('title').textContent = 'Paused'
      arena?.resize()
      draw()
    } else if (phase === 'finished') draw({ results: 0.32 })
  })
})
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    cancelAnimationFrame(request)
    input.dispose()
    audio.dispose()
    arena?.dispose()
  })
configure()
setPhase('home')
