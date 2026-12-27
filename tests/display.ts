import * as T from 'three'
import { shotEffects, powerColors } from '../src/view/powers'
import { sculpt } from '../src/view/pickups'
import { newMatch } from '../src/sim/match'
import { foods } from '../src/domain/rules'

const match = newMatch()
function sceneFor(element: HTMLElement, w: number, h: number, zoom: number, background: number) {
  const scene = new T.Scene()
  scene.background = new T.Color(background)
  const renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
  renderer.setSize(w, h)
  element.append(renderer.domElement)
  const camera = new T.OrthographicCamera(-w / zoom, w / zoom, h / zoom, -h / zoom, 0.01, 150)
  camera.position.set(0, 1.25, 8)
  const light = new T.DirectionalLight(0xffe9bb, 2.7)
  light.position.set(-2, 5, 4)
  scene.add(light, new T.HemisphereLight(0xffffff, 0xffcfad, 1.78))
  return {
    scene,
    render() {
      renderer.render(scene, camera)
    },
  }
}
for (const power of [2, 3, 5, 10] as const) {
  const div = document.createElement('div')
  document.querySelector('main')!.append(div)
  const { scene, render } = sceneFor(div, 683, 266, 182, 0x093d53)
  const ball = new T.Mesh(new T.SphereGeometry(1), new T.MeshStandardMaterial({ color: '#ff1d0e' }))
  ball.scale.setScalar(0.32)
  ball.position.set(1.95, 1.25, 0)
  const effects = shotEffects()
  match.tick = 164
  match.ball = {
    kind: 'flying',
    owner: 0,
    target: 2,
    shot: 'high',
    power,
    pos: { x: 1.95, z: 0 },
    vel: { x: 24, z: 0 },
  }
  effects.draw(match, ball, false, false)
  scene.add(ball, effects.root)
  const span = document.createElement('span')
  span.textContent = power + '×'
  span.style.color = powerColors[power]
  div.append(span)
  render()
}
const view = sceneFor(document.querySelector('section')!, 1366, 236, 251, 0x052b3f)
;([...foods, 'radish'] as const).forEach((type, i) => {
  const mesh = new T.Mesh(sculpt(type), new T.MeshStandardMaterial({ vertexColors: true }))
  mesh.position.set((i - 3.5) * 1.35, 1.28, 0)
  mesh.rotation.set(0.09, -0.29, type === 'chicken' || type === 'veg' ? 0.62 : 0)
  view.scene.add(mesh)
})
view.render()
document.body.dataset.ready = 'yes'
