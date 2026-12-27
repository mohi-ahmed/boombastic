import * as T from 'three'
import type { Match, MatchEvent, Power } from '../domain/model'
import { rules } from '../domain/rules'
import { shotY } from '../domain/pose'
import { impactFlash } from './impact'

export const powerColors = {
  1: '#fff7d7',
  2: '#65fcff',
  3: '#baff51',
  5: '#ce8dff',
  10: '#ffb926',
} as const
const streaks = { 1: 1, 2: 2, 3: 3, 5: 5, 10: 10 }

// One shared set of meshes for the whole match, including all rematches.
export function shotEffects() {
  const root = new T.Group()
  const streak = new T.ConeGeometry(1, 1, 8)
  const axis = new T.Vector3(0, 1, 0),
    back = new T.Vector3()
  const trails = Array.from({ length: 10 }, (_, i) => {
    const piece = new T.Mesh(
      streak,
      new T.MeshBasicMaterial({
        transparent: true,
        opacity: i === 0 ? 0.89 : 0.73,
        depthWrite: false,
      }),
    )
    root.add(piece)
    return piece
  })
  const halo = new T.Mesh(
    new T.TorusGeometry(1, 0.067, 7, 36),
    new T.MeshBasicMaterial({ transparent: true, depthWrite: false }),
  )
  root.add(halo)
  const sparkShape = new T.OctahedronGeometry(0.1)
  const sparks = new T.InstancedMesh(sparkShape, new T.MeshBasicMaterial(), 30)
  sparks.frustumCulled = false
  const blast = impactFlash()
  root.add(sparks, blast.flash, blast.light)
  const at = new T.Vector3(),
    temp = new T.Object3D()
  let impact = -100,
    bodyHit = false,
    power: Power = 1,
    charged: Power = 1
  function notify(event: MatchEvent, m: Match) {
    if (event.kind === 'release') charged = event.power
    if (event.kind !== 'hit' && event.kind !== 'blocked') return
    impact = m.tick
    bodyHit = event.kind === 'hit'
    if (event.kind === 'hit') at.set(event.pos.x, shotY(event.shot), event.pos.z)
    else {
      const { pos } = m.players[event.id]
      at.set(pos.x, 0.63, pos.z)
    }
    power = charged
    sparks.material.color.set(event.kind === 'blocked' ? '#80ff6b' : powerColors[power])
  }
  function draw(m: Match, ball: T.Mesh, lite: boolean, reduced: boolean) {
    const b = m.ball
    const current =
      b.kind === 'windup' || b.kind === 'flying'
        ? b.power
        : b.kind === 'held'
          ? m.players[b.owner].selected
          : 1
    const t = m.tick / rules.hz
    const color = powerColors[current]
    halo.visible = current > 1
    if (halo.visible) {
      halo.material.color.set(color)
      halo.material.opacity = 0.95
      halo.position.copy(ball.position)
      halo.rotation.x = -0.7
      halo.scale.setScalar(ball.scale.x * (1.48 + (reduced ? 0 : 0.09 * Math.sin(t * 12))))
    }
    if (b.kind === 'flying') back.set(-b.vel.x, 0, -b.vel.z).normalize()
    const count = lite ? Math.min(3, streaks[current]) : streaks[current]
    trails.forEach((trail, i) => {
      trail.visible = b.kind === 'flying' && !reduced && i < count
      if (!trail.visible || b.kind !== 'flying') return
      const a = (i * 6.283) / (count - 1 || 1) + t * (current === 10 ? 15 : 6)
      const spread = i === 0 ? 0 : 0.22 + current * 0.015
      const len = (1.55 + 0.27 * current) * (i === 0 ? 1 : 0.74 + 0.16 * Math.cos(a))
      const width = i === 0 ? 0.14 : 0.05
      trail.scale.set(width, len, width)
      trail.quaternion.setFromUnitVectors(axis, back)
      trail.material.color.set(i === 0 ? '#fffbe1' : color)
      trail.position.copy(ball.position).addScaledVector(back, len / 2 + 0.13)
      trail.position.x -= back.z * spread * Math.cos(a)
      trail.position.z += back.x * spread * Math.cos(a)
      trail.position.y = Math.max(0.085, shotY(b.shot) + spread * Math.sin(a))
    })
    const seconds = (m.tick - impact) / rules.hz
    blast.draw(at, power, bodyHit ? seconds : -1, lite, reduced)
    const progress = seconds / 0.4
    sparks.visible = progress >= 0 && progress < 1 && !reduced
    if (!sparks.visible) return
    sparks.count = lite ? 6 : Math.min(30, 6 + power * 3)
    for (let i = 0; i < sparks.count; i++) {
      const a = i * 2.4
      const r = (0.3 + progress * (1.2 + 0.13 * power)) * (0.75 + 0.25 * Math.sin(8 * i))
      temp.position.set(
        at.x + Math.sin(a) * r,
        at.y + progress * (3 + Math.sin(i * 5) - 3 * progress),
        at.z + Math.cos(a) * r,
      )
      temp.rotation.set(a, progress * 8, a + progress * 5)
      temp.scale.setScalar((1 - progress) * 1.5)
      temp.updateMatrix()
      sparks.setMatrixAt(i, temp.matrix)
    }
    sparks.instanceMatrix.needsUpdate = true
  }
  return {
    root,
    draw,
    notify,
    reset() {
      impact = -100
      bodyHit = false
      charged = 1
    },
  }
}
