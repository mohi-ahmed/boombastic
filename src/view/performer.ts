import * as T from 'three'
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { length } from '../domain/math'
import { carrier, type Match, type MatchEvent, type Player } from '../domain/model'
import { lift, poseTicks } from '../domain/pose'
import { rules, ticks } from '../domain/rules'

const loader = new GLTFLoader()
export async function loadAthlete(name: string) {
  const response = await fetch(import.meta.env.BASE_URL + 'models/' + name + '.glb', {
    signal: AbortSignal.timeout(12000),
  })
  if (!response.ok) throw Error('Could not load ' + name)
  const model = await loader.parseAsync(await response.arrayBuffer(), '')
  return performer(model)
}

export function performer({ scene, animations }: GLTF) {
  const mixer = new T.AnimationMixer(scene)
  const left = scene.getObjectByName('HandL'),
    right = scene.getObjectByName('HandR')
  if (!left || !right) throw Error('Missing hands')
  const actions = new Map<string, T.AnimationAction>()
  for (const clip of animations) {
    // A carrier's upper body aims independently while the legs keep running.
    if (['Hold', 'ThrowHigh', 'ThrowLow'].includes(clip.name)) {
      const arms = clip.tracks.filter((t) =>
        /^(Spine|Head|Upper|Elbow|Hand|Smile|Brows|Eyes)/.test(t.name),
      )
      if (!arms.length) throw Error('Invalid arm tracks')
      actions.set(
        clip.name + 'Moving',
        mixer.clipAction(new T.AnimationClip(clip.name + 'Moving', clip.duration, arms)),
      )
    }
    actions.set(clip.name, mixer.clipAction(clip))
  }
  for (const key of [
    'Idle',
    'Run',
    'StrafeLeft',
    'StrafeRight',
    'Hold',
    'ThrowLow',
    'ThrowHigh',
    'Jump',
    'Dive',
    'GetUp',
    'Collect',
    'Hit',
    'RadishBlock',
    'Victory',
    'Defeat',
  ]) {
    if (!actions.has(key)) throw Error('Missing ' + key)
  }
  scene.traverse((o) => {
    if (o instanceof T.SkinnedMesh) o.frustumCulled = false
  })
  let stride = 0,
    lastTick = 0,
    hit = -Infinity,
    released = -Infinity,
    follow = '',
    stand = -Infinity
  let wasProne = false
  function reset() {
    mixer.stopAllAction()
    stride = lastTick = 0
    hit = released = stand = -Infinity
    wasProne = false
    scene.rotation.y = 0
  }
  function notify(e: MatchEvent, tick: number, id: number) {
    if (e.kind === 'hit' && e.victim === id) hit = tick
    if (e.kind === 'release' && e.owner === id) {
      released = tick
      follow = e.shot === 'high' ? 'ThrowHigh' : 'ThrowLow'
    }
  }
  const wrist = new T.Vector3()
  function grip(pos: T.Vector3, both: boolean) {
    right!.getWorldPosition(pos)
    if (both) pos.lerp(left!.getWorldPosition(wrist), 0.5)
    return pos
  }
  function show(name: string, t: number, weight = 1, loop = false) {
    const action = actions.get(name)!
    const d = action.getClip().duration
    action.enabled = true
    action.paused = true
    action.time = loop ? t % d : Math.min(t, d - 1e-6)
    action.setEffectiveWeight(weight).play()
  }
  function update(m: Match, p: Player, yaw: number, end?: { win: boolean; time: number }) {
    const tick = m.tick,
      b = m.ball,
      owned = carrier(b) === p.id
    const speed = length(p.vel) / rules.speed
    const dt = Math.max(0, tick - lastTick) / rules.hz
    stride += dt * speed
    lastTick = tick
    if (wasProne && p.pose !== 'prone') stand = p.poseStart + poseTicks.prone
    wasProne = p.pose === 'prone'
    if (tick - released > ticks(0.24) || owned) {
      const delta = yaw - scene.rotation.y
      const turn = Math.atan2(Math.sin(delta), Math.cos(delta))
      if (owned || tick === 0) scene.rotation.y = yaw
      else scene.rotation.y += turn * (1 - Math.exp(-dt * 20))
    }
    scene.position.y = end ? 0 : lift(p, tick)
    const time = tick / rules.hz
    const elapsed = (tick - p.poseStart) / rules.hz
    for (const action of actions.values()) action.enabled = false
    if (end) {
      scene.rotation.y = 0
      show(end.win ? 'Victory' : 'Defeat', end.time, 1, true)
    } else if (p.pose)
      show(p.pose === 'jump' ? 'Jump' : p.pose === 'prone' ? 'Dive' : 'RadishBlock', elapsed)
    else if (owned && b.kind === 'windup')
      aim(
        b.shot === 'high' ? 'ThrowHigh' : 'ThrowLow',
        rules.windupSeconds - (b.release - tick) / rules.hz,
      )
    else if (tick - hit < ticks(0.25)) show('Hit', (tick - hit) / rules.hz)
    else if (!owned && tick - released < ticks(0.26))
      aim(follow, rules.windupSeconds + (tick - released) / rules.hz)
    else if (owned) aim('Hold', time % 1)
    else if (p.claim !== null) show('Collect', p.progress / rules.hz)
    else if (tick - stand < ticks(0.33)) show('GetUp', (tick - stand) / rules.hz)
    else {
      show('Idle', time, 1 - speed, true)
      if (speed > 0) show('Run', stride, speed, true)
    }
    mixer.update(0)
    function aim(name: string, t: number) {
      if (speed < 0.05) return show(name, t)
      const lateral = (p.vel.x * Math.cos(yaw) - p.vel.z * Math.sin(yaw)) / rules.speed
      const backwards = p.vel.x * Math.sin(yaw) + p.vel.z * Math.cos(yaw) < 0
      const locomotion =
        Math.abs(lateral) > 0.27 ? (lateral > 0 ? 'StrafeLeft' : 'StrafeRight') : 'Run'
      const base = actions.get(locomotion)!.getClip()
      const key = locomotion + 'Legs'
      if (!actions.has(key)) {
        const tracks = base.tracks.filter((t) => /^(Hip|Knee|Thigh|Foot)/.test(t.name))
        actions.set(key, mixer.clipAction(new T.AnimationClip(key, base.duration, tracks)))
      }
      show(
        key,
        backwards && locomotion === 'Run' ? base.duration - (stride % base.duration) : stride,
        1,
        true,
      )
      show(name + 'Moving', t)
    }
  }
  return {
    scene,
    update,
    notify,
    grip,
    reset,
    dispose() {
      mixer.stopAllAction()
      mixer.uncacheRoot(scene)
    },
  }
}
