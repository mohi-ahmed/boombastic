import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { roster } from '../src/domain/rules'

const files = await Promise.all(
  roster.map((r) => new GLTFLoader().loadAsync('/models/' + r.name + '.glb')),
)
const stage = new T.Scene()
stage.background = new T.Color(0xe6edf2)
const key = new T.DirectionalLight(0xffeedc, 2.2)
key.position.set(3, 5, 4)
stage.add(key, new T.HemisphereLight(0xe5f4ff, 0xffca9d, 2.1))
const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
document.body.append(renderer.domElement)
const mode = location.search.slice(1)
const solo = ['front', 'side', 'back'].indexOf(mode)
const lineup = mode === 'lineup'
const portrait = roster.findIndex((r) => r.name === mode)
const shots =
  solo >= 0 || portrait >= 0
    ? ['Idle']
    : lineup
      ? ['Idle', 'Idle', 'Idle', 'Idle']
      : ['Hold', 'ThrowLow', 'ThrowHigh', 'Run', 'Dive', 'Jump', 'Victory', 'RadishBlock']
const width = solo >= 0 ? 1.44 : lineup ? 4.5 : 8
const height = solo >= 0 || lineup ? 2.12 : 4.32
renderer.setSize(Math.round(width * 240), Math.round(height * 240))
const camera = new T.OrthographicCamera(-width / 2, width / 2, height / 2, -height / 2, 0.1, 100)
camera.position.set(0, 0.95, 5)
if (portrait >= 0) {
  stage.background = null
  camera.position.y = 1.6
  camera.left = camera.bottom = -0.32
  camera.right = camera.top = 0.32
  camera.updateProjectionMatrix()
  renderer.setSize(192, 192)
  const rim = new T.DirectionalLight(0x90eeff, 3)
  rim.position.set(-3, 2, -4)
  stage.add(rim)
}
shots.forEach((name, i) => {
  const model = files[portrait >= 0 ? portrait : lineup ? i : 0]
  const avatar = clone(model.scene)
  const mixer = new T.AnimationMixer(avatar)
  const clip = T.AnimationClip.findByName(model.animations, name)
  if (!clip) throw Error('Missing clip ' + name)
  mixer.clipAction(clip).play()
  mixer.update(
    name === 'Dive'
      ? 0.161
      : name.startsWith('Throw')
        ? 0.3
        : name === 'Run'
          ? 0.12
          : clip.duration * 0.5,
  )
  avatar.position.set(
    solo >= 0 ? 0 : (((i % 4) - 1.5) * width) / 4,
    lineup || solo >= 0 ? 0 : i < 4 ? 1.06 : -1.06,
    0,
  )
  avatar.rotation.y =
    solo >= 0 ? (solo * Math.PI) / 2 : lineup ? -0.23 : name === 'Dive' ? Math.PI / 2 : 0.91
  if (portrait >= 0) {
    avatar.position.set(0, 0, 0)
    avatar.rotation.y = 0.28
  }
  stage.add(avatar)
  if (name === 'Hold') {
    const hand = (s: string) =>
      avatar.getObjectByName('Hand' + s)!.getWorldPosition(new T.Vector3())
    const ball = new T.Mesh(
      new T.SphereGeometry(0.24),
      new T.MeshStandardMaterial({ color: 0xff2013 }),
    )
    ball.position.lerpVectors(hand('L'), hand('R'), 0.5)
    stage.add(ball)
  }
})
renderer.render(stage, camera)
document.body.dataset.ready = 'yes'
