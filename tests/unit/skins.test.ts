import { readFileSync } from 'node:fs'
import { it, expect } from 'vitest'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { AnimationMixer, Box3, SkinnedMesh, Vector3, Vector4 } from 'three'
import { roster } from '../../src/domain/rules'
import { performer } from '../../src/view/performer'
import { newMatch } from '../../src/sim/match'

it.each(roster)('loads the complete weighted rig for $name', async ({ name }) => {
  const bytes = readFileSync('public/models/' + name + '.glb')
  const { scene, animations } = await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer, '')
  const mesh = scene.getObjectByName(name)
  if (!(mesh instanceof SkinnedMesh)) throw Error('Expected skin')
  expect(mesh.skeleton.bones).toHaveLength(18)
  const { skinWeight, position, color } = mesh.geometry.attributes
  expect(color.count).toBe(position.count)
  const w = new Vector4()
  let maxError = 0,
    blended = 0
  for (let i = 0; i < position.count; i++) {
    w.fromBufferAttribute(skinWeight, i)
    maxError = Math.max(maxError, Math.abs(w.x + w.y + w.z + w.w - 1))
    if (w.y > 0) blended++
  }
  expect(maxError).toBeLessThan(0.001)
  expect(blended).toBeGreaterThan(20)
  expect(animations.map((c) => c.name).sort()).toEqual([
    'Collect',
    'Defeat',
    'Dive',
    'GetUp',
    'Hit',
    'Hold',
    'Idle',
    'Jump',
    'RadishBlock',
    'Run',
    'StrafeLeft',
    'StrafeRight',
    'ThrowHigh',
    'ThrowLow',
    'Victory',
  ])
  const mixer = new AnimationMixer(scene)
  for (const clip of animations) {
    mixer.stopAllAction()
    mixer.clipAction(clip).play()
    mixer.update(clip.name.startsWith('Throw') ? 0.3 : clip.duration * 0.88)
    scene.updateMatrixWorld(true)
    const size = new Box3().setFromObject(scene, true).getSize(new Vector3())
    expect(size.length()).toBeLessThan(3.6)
    if (clip.name === 'Idle') expect(size.y).toBeGreaterThan(1.72)
    if (clip.name === 'Dive') expect(size.y).toBeLessThan(0.88)
    if (clip.name === 'Hold') {
      const hand = (side: string) =>
        scene.getObjectByName('Hand' + side)!.getWorldPosition(new Vector3())
      const left = hand('L'),
        right = hand('R')
      expect(left.distanceTo(right)).toBeLessThan(0.72)
      expect(left.z).toBeGreaterThan(0.25)
    }
  }
})

it('keeps the carrier’s hands in place when strafing and releases from the snapshot after skipped frames', async () => {
  const bytes = readFileSync('public/models/Rafi.glb')
  const rig = performer(await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer, ''))
  const match = newMatch(75),
    p = match.players[0]
  match.ball = { kind: 'held', owner: 0, since: 0 }
  rig.update(match, p, 0)
  const grip = rig.grip(new Vector3(), true)
  expect(grip.z).toBeGreaterThan(0.3)
  for (const x of [-6, 6]) {
    p.vel = { x, z: 0 }
    match.tick += 5
    rig.update(match, p, 0)
    expect(grip.distanceTo(rig.grip(new Vector3(), true))).toBeLessThan(0.14)
  }
  match.ball = { kind: 'windup', target: 1, owner: 0, shot: 'low', power: 1, release: 28 }
  match.tick = 26
  rig.update(match, p, 0)
  const snapshot = structuredClone(match)
  rig.notify({ kind: 'release', owner: 0, shot: 'low', power: 1 }, 29, 0)
  expect(match).toEqual(snapshot)
  match.ball = {
    kind: 'flying',
    owner: 0,
    target: 1,
    power: 1,
    shot: 'low',
    pos: { x: 0, z: 4 },
    vel: { x: 0, z: -24 },
  }
  match.tick = 35
  const after = structuredClone(match)
  rig.update(match, p, 0)
  expect(match).toEqual(after)
  rig.reset()
  rig.dispose()
})
