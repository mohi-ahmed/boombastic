import * as T from 'three'
import { carrier, standings, type MatchEvent, type Match } from '../domain/model'
import { lift, shotY } from '../domain/pose'
import { roster, rules } from '../domain/rules'
import { add, delta, unit } from '../domain/math'
import { addIsland } from './island'
import { runner, shadow } from './runner'
import { pickups } from './pickups'
import { shotEffects } from './powers'
import { arrangeLabels } from './labels'
import { horizon, sandPuffs } from './scenery'

type ShotView = { intro?: number; results?: number }

export function createArena(canvas: HTMLCanvasElement, bounds: HTMLElement) {
  const context = canvas.getContext('webgl2', { antialias: true, alpha: false })
  if (!context)
    throw Error('WebGL 2 is unavailable. Enable graphics acceleration or try a different browser.')
  const renderer = new T.WebGLRenderer({ canvas, context, antialias: true })
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 300)
  const pitch = (46 * Math.PI) / 180
  camera.position.set(0, 1.2 + 70 * Math.sin(pitch), 70 * Math.cos(pitch))
  camera.lookAt(0, 1.2, 0)
  const tide = addIsland(scene)
  const sky = horizon(),
    sand = sandPuffs()
  const cinematic = new T.PerspectiveCamera(46, 1, 0.1, 150)
  scene.add(sky, sand.points)
  let lite = false,
    reduced = false
  const sphere = new T.SphereGeometry(1, 12, 9),
    ring = new T.RingGeometry(0.77, 0.85, 40)
  const cast = roster.map((_, id) => runner(id, sphere, ring))
  let players = cast
  players.forEach((p) => scene.add(p.root))
  const ball = new T.Mesh(
    new T.SphereGeometry(1, 18, 14),
    new T.MeshStandardMaterial({ color: '#ff1d0e', emissive: '#650303', roughness: 0.44 }),
  )
  const shade = shadow(0.38)
  const snacks = pickups(),
    effects = shotEffects()
  scene.add(ball, shade, snacks.root, effects.root)
  // Prepare these shared effects once while the first round's models load.
  const effectShaders = renderer.compileAsync(effects.root, camera)
  let width = 0,
    height = 0,
    scale = 1,
    resolution = 1,
    slowFrames = 0
  function resize() {
    const b = bounds.getBoundingClientRect()
    width = canvas.clientWidth
    height = canvas.clientHeight
    if (!width || !height) return
    const x = b.left + b.width / 2,
      y = b.top + b.height / 2
    scale = Math.max(
      1,
      Math.min(b.width / (rules.width + 3), b.height / (rules.depth * Math.sin(pitch) + 5.8)),
    )
    camera.left = -x / scale
    camera.right = (width - x) / scale
    camera.top = y / scale
    camera.bottom = -(height - y) / scale
    camera.updateProjectionMatrix()
    cinematic.aspect = width / height
    cinematic.updateProjectionMatrix()
    const ratio = Math.min(window.devicePixelRatio, lite ? 1 : 1.5) * resolution
    if (renderer.getPixelRatio() !== ratio) renderer.setPixelRatio(ratio)
    renderer.setSize(width, height, false)
    ball.scale.setScalar(Math.max(0.32, 6 / scale))
  }
  const observe = new ResizeObserver(resize)
  observe.observe(bounds)
  observe.observe(canvas)
  resize()
  const point = new T.Vector3()
  function project(el: HTMLElement, x: number, y: number, z: number) {
    point.set(x, y, z).project(camera)
    el.style.left = ((point.x + 1) * width * 0.5).toFixed(1) + 'px'
    el.style.top = ((1 - point.y) * height * 0.5).toFixed(1) + 'px'
  }
  function draw(m: Match, targets: HTMLElement[], items: HTMLElement[], view: ShotView = {}) {
    const b = m.ball,
      owner = carrier(b)
    const outro = view.results !== undefined,
      intro = view.intro !== undefined
    const winners = outro ? standings(m.players).winners : []
    const size = intro || outro ? 1 : T.MathUtils.clamp(21 / scale, 1.26, 1.59)
    sky.visible = intro || outro
    tide(reduced ? 0 : m.tick / rules.hz + (view.intro ?? 1) * 3 + (view.results ?? 0), lite)
    sand.update(m, !lite && !reduced && !sky.visible)
    m.players.forEach((p, id) => {
      const facing = owner === id ? delta(m.players[p.target].pos, p.pos) : p.vel
      players[id].update(
        p,
        m.tick,
        facing,
        owner === id,
        b.kind === 'windup' && b.owner === id,
        b.kind === 'held' && owner === 0 && m.players[0].target === id,
        m,
        outro ? { win: winners.includes(p), time: view.results! } : undefined,
        reduced,
        size,
      )
    })
    ball.scale.setScalar(intro ? 0.23 : Math.max(owner >= 0 ? 0.245 * size : 0.32, 5.5 / scale))
    let pos, y
    if (b.kind === 'held' || b.kind === 'windup') {
      const p = m.players[b.owner]
      pos = add(p.pos, unit(delta(m.players[p.target].pos, p.pos)), 0.74)
      y = b.kind === 'held' ? 1.32 : shotY(b.shot)
    } else {
      pos = b.pos
      y = b.kind === 'loose' ? ball.scale.x : shotY(b.shot)
    }
    ball.visible = shade.visible = !outro
    ball.position.set(pos.x, y, pos.z)
    if (owner >= 0 && players[owner].grip(ball.position, b.kind === 'held')) {
      if (b.kind === 'windup') {
        const t = Math.max(0, 1 - (b.release - m.tick) / 4)
        ball.position.lerp(point.set(pos.x, shotY(b.shot), pos.z), t)
      }
      pos = { x: ball.position.x, z: ball.position.z }
      y = ball.position.y
    }
    effects.root.visible = snacks.root.visible = !sky.visible
    effects.draw(m, ball, lite, reduced)
    shade.position.set(pos.x, 0.03, pos.z)
    if (sky.visible) {
      if (intro) {
        const t = view.intro!,
          ease = t * t * (3 - 2 * t)
        cinematic.position.set(-2.15 + ease * 3.4, 1.19 + ease * 7.6, 11.75 + ease * 8.3)
        cinematic.lookAt(0, 1.15, 8.6 - ease * 8.6)
      } else {
        const wide = height <= 520 && width > height
        const distance = Math.max(5.55, (wide ? 14.2 : 6.9) / cinematic.aspect)
        const center = wide ? distance * cinematic.aspect * 0.224 : 0
        cinematic.position.set(center, 1.7, distance)
        cinematic.lookAt(center, wide ? 0.95 : 1.02 - distance * 0.18, 0)
      }
      renderer.render(scene, cinematic)
      return
    }
    for (const p of m.players) {
      const tag = targets[p.id]
      const h = 1.95 * size + lift(p, m.tick)
      project(tag, p.pos.x, h, p.pos.z)
      const above = ((p.pos.z - pos.z) * Math.sin(pitch) + (y - h) * Math.cos(pitch)) * scale
      tag.classList.toggle(
        'clear-ball',
        Math.abs(p.pos.x - pos.x) * scale < 35 && above > 4 && above < 32,
      )
    }
    point.set(pos.x, y, pos.z).project(camera)
    arrangeLabels(targets, width, height, scale, {
      x: (point.x + 1) * width * 0.5,
      y: (1 - point.y) * height * 0.5,
      w: ball.scale.x * scale,
      h: ball.scale.x * scale,
    })
    for (let i = 0; i < items.length; i++) {
      const item = m.items[i]
      if (!item || item.respawn) {
        snacks.update(undefined, i, 0, scale, false, reduced)
        continue
      }
      const marker = items[item.id]
      project(marker, item.pos.x, 0.2, item.pos.z)
      const dx = (item.pos.x - pos.x) * scale
      const dy = ((item.pos.z - pos.z) * Math.sin(pitch) + (y - 0.2) * Math.cos(pitch)) * scale
      // Keep a flying shot readable through screen-space pickup labels.
      const overlap = m.players.some(
        (p) =>
          Math.abs(p.pos.x - item.pos.x) * scale < 19 &&
          Math.abs(p.pos.z - item.pos.z) * scale < 32,
      )
      const nearBall = Math.abs(dx) < 20 && dy > -18 && dy < 43
      marker.style.opacity = nearBall ? '0.08' : overlap ? '0.32' : '1'
      snacks.update(item, i, m.tick / rules.hz, scale, overlap || nearBall, reduced || lite)
    }
    renderer.render(scene, camera)
  }
  function dispose() {
    observe.disconnect()
    players.forEach((p) => p.dispose())
    scene.traverse((o) => {
      if (o instanceof T.InstancedMesh) o.dispose()
      if (o instanceof T.SkinnedMesh) o.skeleton.dispose()
      if (o instanceof T.Mesh || o instanceof T.Points) {
        o.geometry.dispose()
        if (Array.isArray(o.material)) o.material.forEach((mat: T.Material) => mat.dispose())
        else o.material.dispose()
      }
    })
    renderer.dispose()
  }
  return {
    assign(order: number[]) {
      players = order.map((id) => cast[id])
    },
    draw,
    resize,
    dispose,
    async load() {
      const results = await Promise.allSettled(players.map((p) => p.load()))
      await effectShaders
      return results.filter((r) => r.status === 'rejected').length
    },
    configure(low: boolean, reduce: boolean) {
      if (lite !== low) resolution = 1
      lite = low
      reduced = reduce
      resize()
    },
    adapt(frameMs: number) {
      // Only lower raster cost after sustained stalls. HUD, camera and physics stay in CSS/world units.
      slowFrames = frameMs > 48 && frameMs < 500 ? slowFrames + 1 : Math.max(0, slowFrames - 2)
      const floor = width < 960 ? 0.82 : 0.66
      if (slowFrames >= 12 && resolution > floor) {
        resolution = Math.max(floor, resolution - 0.18)
        slowFrames = 0
        resize()
      }
    },
    reset() {
      effects.reset()
      players.forEach((p, id) => p.reset(id))
    },
    notify(events: MatchEvent[], m: Match) {
      for (const e of events) {
        effects.notify(e, m)
        players.forEach((player, id) => player.notify(e, m.tick, id))
        if (e.kind === 'miss' && m.ball.kind === 'loose')
          sand.emit(m.ball.pos.x, m.ball.pos.z, m.tick, 14)
      }
    },
  }
}
