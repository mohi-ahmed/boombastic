import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Match } from '../domain/model'
import { length } from '../domain/math'
import { rules } from '../domain/rules'

export function horizon() {
  const group = new T.Group()
  const dome = new T.Mesh(
    new T.SphereGeometry(105, 32, 16),
    new T.ShaderMaterial({
      side: T.BackSide,
      vertexShader: `varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec3 v;
    void main(){
      vec3 dir=normalize(v);
      float glow=max(0.,dot(dir,normalize(vec3(-.63,.35,-1.))));
      vec3 sky=mix(vec3(.55,.88,.99),vec3(.011,.285,.79),smoothstep(-.028,.32,dir.y));
      sky+=vec3(1.,.77,.46)*(pow(glow,38.)*.38+pow(glow,1190.)*1.6);
      gl_FragColor=vec4(sky,1.);
      #include <colorspace_fragment>
    }`,
    }),
  )
  group.add(dome)
  const banks: T.BufferGeometry[] = [],
    islets: T.BufferGeometry[] = []
  for (let i = 0; i < 9; i++) {
    const x = (i - 4) * 19,
      y = 7 + Math.cos(i * 5) * 4
    for (let j = 0; j < 7; j++) {
      const size = 2 + 2 * Math.sin(j * 0.51)
      banks.push(
        new T.SphereGeometry(size, 14, 10)
          .scale(1.55, 0.6 + Math.sin(i * 21 + j) * 0.28, 1)
          .translate(x + (j - 3) * 2, y + Math.sin(j * 3 + i) * 1.3, -62 - (i % 2) * 7),
      )
    }
  }
  for (const side of [-1, 1])
    for (let i = 0; i < 9; i++) {
      const size = 1.8 + 4 * Math.sin(i * 0.4)
      islets.push(
        new T.DodecahedronGeometry(size, 0)
          .rotateY(i * 1.7)
          .scale(1.26, 0.86 + 0.54 * Math.sin(i * 15), 1)
          .translate(side * (11 + i * 3), -0.45, -47 - 2 * Math.cos(i)),
      )
    }
  for (const parts of [banks, islets]) {
    const geo = mergeGeometries(parts)
    parts.forEach((g) => g.dispose())
    group.add(
      new T.Mesh(
        geo,
        new T.MeshLambertMaterial({
          color: parts === banks ? 0xf3f7ff : 0x548b77,
          emissive: parts === banks ? 0x557694 : 0x265469,
        }),
      ),
    )
  }
  return group
}

export function sandPuffs() {
  const count = 80
  const positions = new Float32Array(count * 3)
  const origins = Array.from({ length: count }, () => ({ x: 0, z: 0, t: -100 }))
  let cursor = 0,
    last = -1
  const geo = new T.BufferGeometry()
  const attribute = new T.BufferAttribute(positions, 3)
  geo.setAttribute('position', attribute)
  const points = new T.Points(
    geo,
    new T.PointsMaterial({
      size: 2.4,
      sizeAttenuation: false,
      color: 0xffe6a8,
      transparent: true,
      opacity: 0.74,
      depthWrite: false,
    }),
  )
  points.frustumCulled = false
  function emit(x: number, z: number, t: number, n: number) {
    for (let i = 0; i < n; i++) origins[cursor++ % count] = { x, z, t }
  }
  function update(m: Match, enabled: boolean) {
    points.visible = enabled
    if (!enabled) return
    if (last > m.tick) for (const p of origins) p.t = -100
    if (m.tick - last >= 4 || last > m.tick) {
      for (const p of m.players)
        if (!p.pose && length(p.vel) > 3)
          emit(p.pos.x - p.vel.x * 0.04, p.pos.z - p.vel.z * 0.04, m.tick, 3)
      last = m.tick
    }
    origins.forEach((p, i) => {
      const dt = (m.tick - p.t) / rules.hz
      attribute.setXYZ(
        i,
        p.x + dt * Math.sin(i * 21),
        dt < 0 || dt > 0.32 ? -4 : 0.03 + 3 * dt * (1 - dt / 0.32),
        p.z + dt * Math.cos(i * 27),
      )
    })
    attribute.needsUpdate = true
  }
  return { points, update, emit }
}
