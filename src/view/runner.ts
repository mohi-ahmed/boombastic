import * as T from 'three'
import type { Player, Vec, Match, MatchEvent } from '../domain/model'
import { loadAthlete } from './performer'
import { length } from '../domain/math'
import { roster, rules } from '../domain/rules'
import { lift } from '../domain/pose'

export function shadow(radius: number) {
  const mesh = new T.Mesh(
    new T.CircleGeometry(radius, 24),
    new T.MeshBasicMaterial({
      color: 0x603710,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
    }),
  )
  mesh.rotation.x = -Math.PI / 2
  mesh.position.y = 0.018
  return mesh
}

export function runner(id: number, sphere: T.SphereGeometry, ringGeometry: T.RingGeometry) {
  let skin: Awaited<ReturnType<typeof loadAthlete>> | undefined
  async function load() {
    if (skin) return
    skin = await loadAthlete(roster[id].name)
    root.add(skin.scene)
    body.visible = false
  }
  const root = new T.Group(),
    body = new T.Group()
  const skinColor = ['#bb7045', '#945436', '#9c5334', '#d78d59'][id]
  const shirt = roster[id].color,
    hair = '#231924'
  const mat = new Map<string, T.MeshStandardMaterial>()
  function part(
    parent: T.Group,
    color: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) {
    if (!mat.has(color)) mat.set(color, new T.MeshStandardMaterial({ color }))
    const mesh = new T.Mesh(sphere, mat.get(color))
    mesh.position.set(x, y, z)
    mesh.scale.set(w, h, d)
    parent.add(mesh)
    return mesh
  }
  const foot = shadow(0.62)
  root.add(body, foot)
  part(body, shirt, 0, 1.07, 0, 0.45, 0.51, 0.33)
  part(body, '#20294b', 0, 0.7, 0, 0.39, 0.25, 0.29)
  part(body, '#fff8ed', 0, 1.17, 0, 0.458, 0.063, 0.345)
  part(body, skinColor, 0, 1.72, 0, 0.44, 0.48, 0.42)
  part(body, hair, 0, 1.97, -0.06, 0.47, 0.31, 0.47)
  part(body, shirt, 0, 1.96, 0, 0.48, 0.094, 0.47)
  if (id === 1) part(body, hair, 0, 1.5, 0.19, 0.39, 0.21, 0.25)
  if (id === 2)
    for (let k = 0; k < 8; k++)
      part(body, hair, Math.sin(k * 0.79) * 0.36, 2.07, Math.cos(k * 0.79) * 0.33, 0.18, 0.2, 0.18)
  if (id === 3) part(body, hair, 0, 2.04, -0.49, 0.24, 0.25, 0.38)
  const limbs = [-1, 1].map((side) => {
    part(body, hair, side * 0.17, 1.78, 0.39, 0.046, 0.066, 0.045)
    const arm = new T.Group(),
      leg = new T.Group()
    arm.position.set(side * 0.43, 1.3, 0)
    leg.position.set(side * 0.19, 0.66, 0)
    arm.rotation.z = side * 0.22
    body.add(arm, leg)
    part(arm, shirt, 0, -0.14, 0, 0.155, 0.21, 0.17)
    part(arm, skinColor, 0, -0.4, 0, 0.13, 0.26, 0.13)
    part(leg, skinColor, 0, -0.32, 0, 0.134, 0.24, 0.15)
    part(leg, '#20294b', 0, -0.12, 0, 0.19, 0.2, 0.21)
    part(leg, '#fffdf3', 0, -0.56, 0.07, 0.17, 0.115, 0.25)
    part(leg, shirt, 0, -0.53, 0.12, 0.175, 0.09, 0.215)
    return { arm, leg, side }
  })
  const ring = new T.Mesh(
    ringGeometry,
    new T.MeshBasicMaterial({ color: 0x1ed6ff, side: T.DoubleSide }),
  )
  ring.rotation.x = -Math.PI / 2
  ring.position.y = 0.036
  root.add(ring)
  const gas = new T.Group()
  for (let i = 0; i < 6; i++)
    part(
      gas,
      '#9dea46',
      Math.cos(i * 1.05),
      0.75 + Math.sin(i * 3) * 0.3,
      Math.sin(i * 1.05),
      0.53,
      0.53,
      0.53,
    )
  root.add(gas)
  function update(
    p: Player,
    tick: number,
    face: Vec,
    owned: boolean,
    windup: boolean,
    targeted: boolean,
    m: Match,
    end?: { win: boolean; time: number },
    reduced = false,
    size = 1,
  ) {
    const speed = length(p.vel) / rules.speed,
      time = tick / rules.hz
    const jump = lift(p, tick)
    const stride = Math.sin(time * 15) * speed
    root.position.set(p.pos.x, 0, p.pos.z)
    if (length(face) > 0.02) body.rotation.y = Math.atan2(face.x, face.z)
    skin?.update(m, p, body.rotation.y, end)
    skin?.scene.scale.setScalar(size)
    if (!skin) {
      body.rotation.order = 'YXZ'
      body.rotation.x = p.pose === 'prone' ? Math.PI / 2 : 0.11 * speed
      body.position.y = p.pose === 'prone' ? 0.4 : jump + Math.abs(stride) * 0.08
      if (p.pose === 'prone') body.position.z = -0.8 * Math.cos(body.rotation.y)
      else body.position.z = 0
      body.position.x = p.pose === 'prone' ? -0.8 * Math.sin(body.rotation.y) : 0
      for (const { arm, leg, side } of limbs) {
        leg.rotation.x = jump > 0 ? -0.99 : stride * side * 0.93
        arm.rotation.x = windup ? -2.3 : owned ? -1.48 : jump > 0 ? -0.4 : -stride * side * 0.82
        arm.rotation.z = side * (jump > 0 ? 1.63 : 0.21)
      }
    }
    ring.visible = !end && (targeted || p.id === 0 || owned)
    ring.material.color.set(targeted ? '#ff792e' : owned ? '#fffefa' : '#03beff')
    foot.scale.set((1.04 - jump * 0.24) * size, 0.74 * size, 1)
    ring.scale.setScalar(size)
    gas.visible = p.pose === 'block' && !end
    gas.rotation.y = reduced ? 0 : time * 4
    if (end) root.position.set((p.id - 1.5) * 1.37, 0, 0)
  }
  return {
    root,
    update,
    load,
    grip: (pos: T.Vector3, both: boolean) => skin?.grip(pos, both),
    notify: (event: MatchEvent, tick: number, slot: number) => skin?.notify(event, tick, slot),
    reset(slot: number) {
      skin?.reset()
      body.rotation.y = [Math.PI, Math.PI / 2, 0, -Math.PI / 2][slot]
    },
    dispose() {
      skin?.dispose()
    },
  }
}
