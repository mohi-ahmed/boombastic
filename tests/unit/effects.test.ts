import { ConeGeometry, Mesh, MeshBasicMaterial, PointLight, TorusGeometry } from 'three'
import { expect, it } from 'vitest'
import { foods, rules, ticks } from '../../src/domain/rules'
import { shotY } from '../../src/domain/pose'
import { newMatch, step } from '../../src/sim/match'
import { renderBoom } from '../../src/view/boom'
import { sculpt } from '../../src/view/pickups'
import { shotEffects, powerColors } from '../../src/view/powers'

it('builds eight coloured pickup meshes with valid positions and normals', () => {
  for (const name of [...foods, 'radish'] as const) {
    const geo = sculpt(name)
    const { position, color, normal } = geo.attributes
    expect(position.count).toBeGreaterThan(0)
    for (const a of [position, color, normal]) {
      expect(a.count).toBe(position.count)
      expect(a.array.every(Number.isFinite)).toBe(true)
    }
    geo.dispose()
  }
})

it('keeps power visible when motion is reduced and limits trails on low graphics', () => {
  const fx = shotEffects(),
    match = newMatch(),
    ball = new Mesh()
  const count = () =>
    fx.root.children.filter(
      (child) => child.visible && child instanceof Mesh && child.geometry instanceof ConeGeometry,
    ).length
  const halo = fx.root.children.find(
    (child) => child instanceof Mesh && child.geometry instanceof TorusGeometry,
  ) as Mesh<TorusGeometry, MeshBasicMaterial>
  for (const power of [2, 3, 5, 10] as const) {
    match.ball = {
      kind: 'flying',
      owner: 0,
      target: 1,
      shot: 'high',
      power,
      pos: { x: 2, z: 0 },
      vel: { x: 24, z: 0 },
    }
    fx.draw(match, ball, false, false)
    expect(count()).toBe(power)
    fx.draw(match, ball, true, false)
    expect(count()).toBe(Math.min(power, 3))
    fx.draw(match, ball, false, true)
    expect(count()).toBe(0)
    expect(halo.visible).toBe(true)
    expect('#' + halo.material.color.getHexString()).toBe(powerColors[power])
  }
  match.ball = { kind: 'held', owner: 0, since: 0 }
  fx.draw(match, ball, false, false)
  expect(halo.visible).toBe(false)
})

it.each(['low', 'high'] as const)(
  'flashes once at the %s shot contact, including interceptions',
  (shot) => {
    const m = newMatch()
    m.players[1].pos = { x: 0, z: 0 }
    m.ball = {
      kind: 'flying',
      owner: 0,
      target: shot === 'low' ? 1 : 2,
      power: 1,
      shot,
      pos: { x: -0.8, z: 0 },
      vel: { x: rules.shotSpeed, z: 0 },
    }
    const { state, events } = step(m, [])
    expect(events).toHaveLength(1)
    expect(events[0]).toMatchObject({ kind: 'hit', victim: 1, points: shot === 'low' ? 10 : 0 })
    const fx = shotEffects(),
      ball = new Mesh()
    const light = fx.root.children.find((o) => o instanceof PointLight)!
    const flash = fx.root.getObjectByName('Body impact')!
    fx.notify(events[0], state)
    fx.draw(state, ball, false, false)
    expect(flash.visible).toBe(true)
    expect(flash.position.x).toBeCloseTo(-rules.playerRadius - rules.ballRadius)
    expect(flash.position.y).toBeCloseTo(shotY(shot))
    expect(light.intensity).toBeGreaterThan(0)
    expect(light.position.equals(flash.position)).toBe(true)
    fx.draw(state, ball, true, false)
    expect(flash.visible).toBe(true)
    expect(light.visible).toBe(false)
    fx.draw(state, ball, false, true)
    expect(flash.visible).toBe(false)
    expect(light.intensity).toBe(0)
    fx.draw({ ...state, tick: state.tick + ticks(0.4) }, ball, false, false)
    expect(flash.visible).toBe(false)
    expect(light.intensity).toBe(0)
    fx.reset()
    fx.draw(state, ball, false, false)
    expect(flash.visible).toBe(false)
  },
)

it('keeps misses and radish blocks free of body flashes', () => {
  const fx = shotEffects(),
    m = newMatch()
  for (const event of [{ kind: 'miss' }, { kind: 'blocked', id: 1 }] as const) {
    fx.notify(event, m)
    fx.draw(m, new Mesh(), false, false)
    expect(fx.root.getObjectByName('Body impact')!.visible).toBe(false)
    expect(fx.root.children.find((o) => o instanceof PointLight)!.intensity).toBe(0)
  }
})

it('renders a strong boom that fades to silence without clipping', () => {
  const rate = 48000,
    samples = new Float32Array(rate * 0.55)
  renderBoom(samples, rate)
  expect(Math.abs(samples[0])).toBe(0)
  expect(Math.abs(samples[samples.length - 1])).toBe(0)
  expect(samples.every((sample) => Math.abs(sample) < 1)).toBe(true)
  const energy = (start: number) =>
    samples.subarray(start, start + 4800).reduce((sum, s) => sum + s * s, 0)
  expect(energy(0)).toBeGreaterThan(100)
  expect(energy(samples.length - 4800)).toBeLessThan(energy(0) * 0.01)
})
