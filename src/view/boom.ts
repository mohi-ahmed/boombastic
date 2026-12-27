// Render once per audio context. The upper partials keep the impact audible on small speakers.
export function renderBoom(samples: Float32Array, rate: number) {
  let phase = 0,
    rumble = 0,
    crack = 0
  const bassFilter = 1 - Math.exp((-2 * Math.PI * 280) / rate)
  const snapFilter = 1 - Math.exp((-2 * Math.PI * 2600) / rate)
  for (let i = 0; i < samples.length; i++) {
    const t = i / rate
    const noise = 2 * Math.random() - 1
    rumble += bassFilter * (noise - rumble)
    crack += snapFilter * (noise - crack)
    phase += (2 * Math.PI * (51 + 132 * Math.exp(-t * 36))) / rate
    const thump = Math.sin(phase) + 0.36 * Math.sin(2 * phase) + 0.17 * Math.sin(3 * phase)
    const body = 0.85 * thump * Math.exp(-t * 9)
    const burst = 1.65 * crack * Math.exp(-t * 39) + 3.2 * rumble * Math.exp(-t * 7)
    const envelope = Math.min(1, t / 0.002, (samples.length - 1 - i) / (rate * 0.05))
    samples[i] = envelope * 0.86 * Math.tanh(body + burst)
  }
}
