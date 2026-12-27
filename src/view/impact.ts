import * as T from 'three'
import type { Power } from '../domain/model'

// A camera-facing flash and a local light share the contact position.
// Keep the light in the scene between hits to avoid recompiling lit materials.
export function impactFlash() {
  const light = new T.PointLight(0xffb143, 0, 4)
  const uniforms = { progress: { value: 0 }, radius: { value: 1 } }
  const flash = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      vertexShader: `
        varying vec2 offset;
        uniform float radius;
        void main() {
          offset = position.xy;
          vec4 center = modelViewMatrix * vec4(0., 0., 0., 1.);
          center.xy += offset * radius;
          gl_Position = projectionMatrix * center;
        }`,
      fragmentShader: `
        varying vec2 offset;
        uniform float progress;
        void main() {
          float r = length(offset);
          float angle = atan(offset.y, offset.x + 0.00001);
          float t = progress;
          float front = .24 + .67 * (1. - (1. - t) * (1. - t));
          float wave = 1. - smoothstep(.012, .06, abs(r - front));
          float rays = pow(.5 + .5 * cos(11. * angle + sin(4. * angle)), 5.);
          float spikes = .22 + .56 * rays * (.77 + .23 * cos(5. * angle));
          float star = 1. - smoothstep(spikes - .04, spikes + .04, r);
          float hot = 1. - smoothstep(.04, .34, r);
          float glare = 1. - smoothstep(0., .86, r);
          float burst = (1. - smoothstep(.02, .56, t)) * max(star, hot);
          float rim = wave * (1. - smoothstep(.12, 1., t));
          float opacity = max(max(burst, rim), .72 * glare * (1. - t));
          vec3 color = mix(vec3(1., .13, .008), vec3(1., .72, .036), .85 * star + .15 * glare);
          color = mix(color, vec3(1., 1., .9), max(hot, .55 * star) * burst);
          gl_FragColor = vec4(color, opacity);
          #include <colorspace_fragment>
        }`,
    }),
  )
  flash.name = 'Body impact'
  flash.frustumCulled = false
  flash.renderOrder = 3
  flash.visible = false
  function draw(at: T.Vector3, power: Power, seconds: number, lite: boolean, reduced: boolean) {
    const t = seconds / 0.34
    light.visible = !lite && !reduced
    flash.visible = !reduced && t >= 0 && t < 1
    light.intensity = 0
    if (!flash.visible) return
    flash.position.copy(at)
    light.position.copy(at)
    uniforms.progress.value = t
    uniforms.radius.value = 1.95 + power * 0.065
    if (light.visible) light.intensity = 13 * Math.pow(Math.max(0, 1 - 2 * t), 3)
  }
  return { flash, light, draw }
}
