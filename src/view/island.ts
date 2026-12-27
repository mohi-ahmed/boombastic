import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { radiusX, radiusZ, randomStep } from '../domain/math'

// The sand, chalk and tide all use the same court-space coordinates as the simulation.
function shore() {
  const material = new T.ShaderMaterial({
    uniforms: {
      axes: { value: new T.Vector2(radiusX, radiusZ) },
      time: { value: 0 },
      simple: { value: false },
    },
    vertexShader: `varying vec2 beach;
    void main(){
      beach=vec2(position.x,-position.y);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
    fragmentShader: `varying vec2 beach;
    uniform vec2 axes;
    uniform float time;
    uniform bool simple;
    float hash(vec2 p){
      vec3 p3=fract(vec3(p.xyx)*.1031);
      p3+=dot(p3,p3.yzx+33.33);
      return fract((p3.x+p3.y)*p3.z);
    }
    float noise(vec2 p){
      vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
                 mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
    }
    void main(){
      vec2 p=beach;
      float r=length(p/axes);
      float grain=hash(floor(p*27.))-.5;
      float swell=noise(p*.18);
      float drift=noise(p*.7);
      float shore=(r-1.14)*15.+(swell-.5)*1.65+.21*(drift-.5);
      float wet=shore+.2*sin(time*1.3+p.x*.4);
      vec3 sand=mix(vec3(.81,.5,.218),vec3(1.,.86,.61),.30+.43*swell+.24*drift);
      sand+=grain*.078;
      if(!simple){
        float dunes=sin(p.x*4.+p.y*7.+swell*22.+drift*5.);
        sand+=(noise(p*3.)-.5)*.055+.021*dunes;
        sand*=1.-.08*smoothstep(.55,.89,noise(p*.14+time*.06))*smoothstep(.55,1.,r);
      }
      float shallows=smoothstep(-1.29,.1,wet);
      sand=mix(sand,sand*vec3(.63,.65,.72)+vec3(.08,.055,.045),shallows);
      sand+=.12*shallows*pow(max(0.,sin(p.x*2.+drift*6.-time*.8)),8.);
      float chalk=1.-smoothstep(.0025,.003+fwidth(r),abs(r-1.+grain*.002));
      sand=mix(sand,vec3(1.,.98,.84),chalk*.95);
      if(shore<-.6){
         gl_FragColor=vec4(sand,1.);
         #include <colorspace_fragment>
         return;
      }
      float wobble=simple?drift:noise(p*.75+time*.22);
      float ridge=sin(shore*4.1+time*1.63+2.6*wobble);
      vec3 water=mix(vec3(.045,.76,.69),vec3(.004,.205,.39),smoothstep(.1,8.,wet+swell*1.6));
      water+=(drift-.5)*.08+smoothstep(.90,1.,ridge)*.13*wobble;
      if(!simple){
        vec2 uv=p*vec2(1.5,4.8);
        float caustic=noise(uv+time*.56)+noise(uv*.56-time*.32);
        float lace=1.-smoothstep(.015,.115,abs(caustic-1.));
        water+=lace*vec3(.08,.17,.15)*exp(-max(wet,0.)*.24);
        float reflection=pow(smoothstep(1.21,1.93,caustic),4.);
        water+=vec3(1.,.93,.72)*reflection*(.4+max(0.,-p.x*.047));
        float breaker=sin(shore*3.6+time*2.4+wobble*4.);
        water+=.23*smoothstep(.79,1.,breaker)*exp(-max(wet,0.)*.43)*drift;
        water+=.14*noise(vec2(p.x*.21,p.y*.27)+time*.042)*vec3(.18,.56,.86);
      }
      water=mix(water,vec3(.32,.73,.86),smoothstep(24.,72.,length(p)));
      float foam=1.-smoothstep(.04,.32,abs(wet+.42*(wobble-.5)));
      foam=max(foam,.72*smoothstep(.69,.85,wobble+grain*.28)*exp(-1.4*abs(wet-.42)));
      vec3 color=mix(sand,water,smoothstep(-.03,.24,wet));
      color=mix(color,vec3(.96,1.,.94),foam*.85);
      gl_FragColor=vec4(color,1.);
      #include <colorspace_fragment>
    }`,
  })
  const mesh = new T.Mesh(new T.PlaneGeometry(250, 250), material)
  mesh.rotation.x = -Math.PI / 2
  return mesh
}

function greenery() {
  const parts: T.BufferGeometry[] = []
  let seed = 903
  const roll = () => {
    seed = randomStep(seed)
    return seed / 4294967296
  }
  function add(geo: T.BufferGeometry, color: string, at: T.Vector3) {
    const shape = geo.index ? geo.toNonIndexed() : geo
    shape.deleteAttribute('uv')
    shape.translate(at.x, at.y, at.z)
    shape.computeVertexNormals()
    const colors = new Float32Array(shape.attributes.position.count * 3)
    const rgb = new T.Color(color)
    for (let i = 0; i < colors.length; i += 3) rgb.toArray(colors, i)
    shape.setAttribute('color', new T.BufferAttribute(colors, 3))
    parts.push(shape)
  }
  function leaf(at: T.Vector3, angle: number, size: number, rise: number, color: string) {
    const verts: number[] = []
    const point = (u: number, side: number) => {
      const w = Math.sin(u * Math.PI) * size * 0.15 * side
      const h = size * (Math.sin(u * Math.PI) * 0.26 + u * rise) - Math.abs(w) * 0.45
      return [
        Math.cos(angle) * u * size - Math.sin(angle) * w,
        h,
        Math.sin(angle) * u * size + Math.cos(angle) * w,
      ]
    }
    for (const side of [-1, 1])
      for (let i = 0; i < 12; i++) {
        const u = i / 12,
          v = (i + 1) / 12
        const tip = Math.min(1, v + 0.052)
        verts.push(
          ...point(u, 0),
          ...point(u + 0.045, side * (0.63 + 0.31 * roll())),
          ...point(tip, side),
          ...point(tip, side),
          ...point(v, 0),
          ...point(u, 0),
        )
      }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(verts, 3))
    add(geo, color, at)
  }
  for (let i = 0; i < 36; i++) {
    const a = ((i + 0.22) * Math.PI) / 18
    if (Math.abs(Math.cos(a)) < 0.32 || Math.abs(Math.sin(a)) < 0.27) continue
    const root = new T.Vector3(Math.cos(a) * radiusX * 1.115, 0, Math.sin(a) * radiusZ * 1.115)
    for (let j = 0; j < 5; j++) {
      const point = root.clone().add(new T.Vector3(roll() - 0.5, 0, roll() - 0.5))
      add(
        new T.DodecahedronGeometry(0.28 + roll() * 0.48).scale(1, 0.76, 1),
        j % 2 ? '#9a8870' : '#c1aa8b',
        point,
      )
      leaf(point, roll() * 6.28, 1 + roll() * 0.72, 0.44, j % 2 ? '#82bd3e' : '#409344')
      if (j % 2 === 0) leaf(point, roll() * 6.28, 0.86, 0.63, '#a8cd3b')
      for (let n = 0; n < 3; n++) {
        const pebble = point.clone().add(new T.Vector3(roll() * 2 - 1, 0.025, roll() * 2 - 1))
        add(
          new T.IcosahedronGeometry(0.045 + roll() * 0.117).scale(1, 0.64, 0.77),
          n === 1 ? '#fff0c1' : '#bb9875',
          pebble,
        )
      }
    }
    // Leave the near edge clear so a runner cannot disappear behind a palm.
    if (root.z > 0 || (i % 3 !== 1 && i % 9 !== 6)) continue
    const h = 3.3 + roll() * 1.6
    const bend = Math.sign(root.x) * 0.12
    for (let j = 0; j < 9; j++) {
      const at = root.clone().add(new T.Vector3((bend * h * (j + 0.5)) / 9, (h * (j + 0.5)) / 9, 0))
      add(
        new T.CylinderGeometry(0.21 - j * 0.008, 0.27 - j * 0.008, h / 8, 7).rotateZ(-bend),
        '#926039',
        at,
      )
    }
    const top = root.clone().add(new T.Vector3(h * bend, h, 0))
    for (let j = 0; j < 11; j++) {
      leaf(
        top,
        j * 2.4,
        2.9 + roll() * 0.8,
        j < 6 ? -0.42 : -0.05,
        ['#369542', '#87c939', '#29a563', '#5fb532'][j % 4],
      )
    }
    for (let j = 0; j < 3; j++)
      add(
        new T.IcosahedronGeometry(0.27, 1),
        '#986224',
        top.clone().add(new T.Vector3((j - 1) * 0.33, -0.24, 0.24)),
      )
  }
  const geo = mergeGeometries(parts)
  parts.forEach((g) => g.dispose())
  return new T.Mesh(geo, new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide }))
}

export function addIsland(scene: T.Scene) {
  const ground = shore()
  const palms = greenery()
  const wind = { value: 0 }
  palms.material.onBeforeCompile = (shader) => {
    shader.uniforms.wind = wind
    shader.vertexShader =
      'uniform float wind;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
    transformed.x+=smoothstep(2.,5.,position.y)*.17*sin(wind*1.8+position.z*.9+position.x*.7);`,
      )
  }
  const shade = new T.Mesh(
    palms.geometry,
    new T.MeshBasicMaterial({
      color: 0x342938,
      transparent: true,
      opacity: 0.19,
      side: T.DoubleSide,
      depthWrite: false,
    }),
  )
  shade.matrixAutoUpdate = false
  shade.matrix.set(1, 0.46, 0, 0, 0, 0, 0, 0.013, 0, -0.23, 1, 0, 0, 0, 0, 1)
  const sun = new T.DirectionalLight(0xffebc8, 2.29)
  const rim = new T.DirectionalLight(0xb6f4ff, 1.1)
  rim.position.set(4, 3, -12)
  sun.position.set(-8, 15, 6)
  scene.add(ground, palms, shade, new T.HemisphereLight(0xfff9f1, 0xffce98, 1.55), sun, rim)
  return (t: number, simple: boolean) => {
    shade.visible = !simple
    wind.value = simple ? 0 : t
    ground.material.uniforms.simple.value = simple
    ground.material.uniforms.time.value = t
  }
}
