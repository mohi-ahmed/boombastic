import type { Match, MatchEvent } from '../domain/model'
import { duration, rules, ticks } from '../domain/rules'
import { length } from '../domain/math'
import { renderBoom } from './boom'

// All sounds are short effects synthesized locally after a player gesture.
function engine(ctx: AudioContext) {
  const bus = ctx.createGain()
  bus.gain.value = 0
  bus.connect(ctx.destination)
  const buffer = ctx.createBuffer(1, 3 * ctx.sampleRate, ctx.sampleRate)
  const samples = buffer.getChannelData(0)
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
  const boom = ctx.createBuffer(1, Math.round(0.55 * ctx.sampleRate), ctx.sampleRate)
  renderBoom(boom.getChannelData(0), ctx.sampleRate)

  function hiss(hz: number, vol: number, seconds?: number) {
    const source = ctx.createBufferSource()
    source.buffer = buffer
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = hz
    filter.Q.value = 0.62
    const volume = ctx.createGain()
    const t = ctx.currentTime
    volume.gain.value = vol
    source.connect(filter).connect(volume).connect(bus)
    if (seconds) {
      volume.gain.exponentialRampToValueAtTime(0.0001, t + seconds)
      source.start(t, Math.random() * 2)
      source.stop(t + seconds)
    } else {
      const swell = ctx.createOscillator(),
        depth = ctx.createGain()
      swell.frequency.value = 0.18
      depth.gain.value = vol * 0.64
      swell.connect(depth).connect(volume.gain)
      swell.start()
      source.loop = true
      source.start()
    }
  }
  hiss(620, 0.083)
  hiss(3200, 0.014)
  function chirp(
    start: number,
    finish: number,
    vol: number,
    duration: number,
    wave: OscillatorType = 'sine',
  ) {
    const source = ctx.createOscillator(),
      volume = ctx.createGain(),
      now = ctx.currentTime
    source.type = wave
    source.frequency.setValueAtTime(start, now)
    source.frequency.exponentialRampToValueAtTime(finish, now + duration)
    volume.gain.setValueAtTime(0.0001, now)
    volume.gain.linearRampToValueAtTime(vol, now + 0.008)
    volume.gain.exponentialRampToValueAtTime(0.0001, now + duration)
    source.connect(volume).connect(bus)
    source.start()
    source.stop(now + duration)
  }
  let lastStep = -100
  function effects(state: Match, events: MatchEvent[]) {
    const { tick, ball } = state,
      p = state.players[0]
    if (!p.pose && length(p.vel) > 2 && tick - lastStep >= ticks(0.265)) {
      lastStep = tick
      hiss(770, 0.15, 0.13)
    }
    if (
      ball.kind === 'windup' &&
      ball.target === 0 &&
      ball.release - tick === ticks(rules.windupSeconds) - 1
    )
      chirp(510, ball.shot === 'high' ? 1300 : 170, 0.15, 0.24)
    for (const event of events) {
      switch (event.kind) {
        case 'release':
          hiss(event.shot === 'high' ? 2900 : 1300, 0.3, 0.26)
          break
        case 'miss':
          hiss(540, 0.27, 0.24)
          break
        case 'hit': {
          const impact = ctx.createBufferSource()
          impact.buffer = boom
          impact.connect(bus)
          impact.start()
          break
        }
        case 'blocked':
          chirp(132, 42, 0.17, 0.49, 'sawtooth')
          hiss(350, 0.41, 0.32)
          break
        case 'collect':
          if (!event.id) chirp(440, 1480, 0.16, 0.24)
          break
        case 'lost':
          if (!event.id) chirp(360, 100, 0.14, 0.22)
          break
      }
    }
    if (tick === duration) chirp(950, 550, 0.24, 0.8, 'triangle')
    else if (duration - tick <= ticks(10) && tick % rules.hz === 0) chirp(790, 660, 0.12, 0.12)
  }
  return {
    reset() {
      lastStep = -100
    },
    countdown() {
      chirp(560, 480, 0.16, 0.2)
    },
    effects,
    gate(open: boolean) {
      bus.gain.setTargetAtTime(open ? 0.72 : 0, ctx.currentTime, 0.012)
      if (open && ctx.state === 'suspended') void ctx.resume().catch(() => {})
    },
    close() {
      void ctx.close().catch(() => {})
    },
  }
}

export function sound() {
  let device: ReturnType<typeof engine> | undefined
  let open = false
  return {
    enable(active: boolean) {
      if (active && !device) {
        try {
          device = engine(new AudioContext())
        } catch {
          return
        }
      }
      open = active
      device?.gate(active)
    },
    countdown() {
      if (open) device?.countdown()
    },
    effects(state: Match, events: MatchEvent[]) {
      if (open) device?.effects(state, events)
    },
    reset() {
      device?.reset()
    },
    dispose() {
      device?.close()
    },
  }
}
