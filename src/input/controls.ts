import { idle, type Action, type Vec } from '../domain/model'
import { powers } from '../domain/rules'

const actions: Record<string, Action> = {
  KeyQ: { kind: 'cycle' },
  KeyJ: { kind: 'throw', shot: 'low' },
  KeyK: { kind: 'throw', shot: 'high' },
  Space: { kind: 'defend', move: 'jump' },
  KeyC: { kind: 'defend', move: 'prone' },
  KeyF: { kind: 'defend', move: 'block' },
}
powers.forEach((power, i) => {
  actions['Digit' + (i + 1)] = { kind: 'select', power }
})

export function controls(root: HTMLElement, onPause: () => void, hasBall: () => boolean) {
  const stick = root.querySelector<HTMLElement>('#stick')!
  const held = new Set<string>()
  const abort = new AbortController()
  const { signal } = abort
  let commands: Action[] = []
  let pad: Vec = { x: 0, z: 0 }
  let finger: number | undefined
  let collecting: number | undefined
  let enabled = false

  function deflect(x: number, z: number) {
    const r = Math.hypot(x, z)
    const gain = r < 0.12 ? 0 : 1 / Math.max(1, r)
    pad = { x: x * gain, z: z * gain }
    stick.style.setProperty('--dx', pad.x * 32 + '%')
    stick.style.setProperty('--dz', pad.z * 32 + '%')
  }

  function clear() {
    held.clear()
    commands = []
    finger = undefined
    collecting = undefined
    deflect(0, 0)
  }

  function drag(e: PointerEvent) {
    if (e.pointerId !== finger) return
    const r = stick.getBoundingClientRect()
    deflect(
      (e.clientX - r.left - r.width / 2) / (r.width * 0.38),
      (e.clientY - r.top - r.height / 2) / (r.height * 0.38),
    )
  }

  window.addEventListener(
    'keydown',
    (e) => {
      if (e.code === 'Escape' && !e.repeat) {
        onPause()
        return
      }
      if (!enabled || e.ctrlKey || e.metaKey || e.altKey) return
      if (!actions[e.code] && !/^(Arrow(Up|Down|Left|Right)|Key[WASDE])$/.test(e.code)) return
      e.preventDefault()
      if (e.repeat) return
      held.add(e.code)
      const key = e.code === 'Space' && hasBall() ? 'KeyJ' : e.code
      if (actions[key]) commands.push(actions[key])
    },
    { signal },
  )
  window.addEventListener('keyup', (e) => held.delete(e.code), { signal })
  window.addEventListener('blur', clear, { signal })
  root.addEventListener(
    'dblclick',
    (e) => {
      if (!enabled || e.button !== 0 || !hasBall() || !(e.target instanceof Element)) return
      // A rival's pointerdown already queued targeting. Ignore double-clicks on HUD controls.
      if (!e.target.closest('canvas, [data-target]')) return
      e.preventDefault()
      commands.push(actions.KeyJ)
    },
    { signal },
  )
  root.addEventListener(
    'pointerdown',
    (e) => {
      if (!enabled || e.button !== 0 || !(e.target instanceof Element)) return
      const el = e.target.closest<HTMLElement>('[data-key],#stick,[data-target]')
      if (!el || el.matches(':disabled')) return
      e.preventDefault()
      el.setPointerCapture(e.pointerId)
      const key = el.dataset.key
      if (el === stick && finger === undefined) {
        finger = e.pointerId
        drag(e)
      } else if (key === 'KeyE') collecting = e.pointerId
      else if (key && actions[key]) commands.push(actions[key])
      else if (el.dataset.target) commands.push({ kind: 'target', id: Number(el.dataset.target) })
    },
    { signal },
  )
  root.addEventListener('pointermove', drag, { signal })
  function release(e: PointerEvent) {
    if (e.pointerId === finger) {
      finger = undefined
      deflect(0, 0)
    }
    if (e.pointerId === collecting) collecting = undefined
  }
  for (const event of ['pointercancel', 'lostpointercapture', 'pointerup'] as const)
    root.addEventListener(event, release, { signal })
  const axis = (a: string, b: string) => Number(held.has(a) || held.has(b))
  return {
    setActive(active: boolean) {
      // Preserve steering held through the countdown, but discard early throw/defense taps.
      if (active && enabled) commands = []
      else clear()
      enabled = active
    },
    sample() {
      if (!enabled) return idle()
      const move =
        finger === undefined
          ? {
              x: axis('KeyD', 'ArrowRight') - axis('KeyA', 'ArrowLeft'),
              z: axis('KeyS', 'ArrowDown') - axis('KeyW', 'ArrowUp'),
            }
          : pad
      const input = {
        move,
        collectHeld: held.has('KeyE') || collecting !== undefined,
        actions: commands,
      }
      commands = []
      return input
    },
    dispose() {
      abort.abort()
    },
  }
}
