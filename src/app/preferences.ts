const key = 'boombastic.settings.v1'
export function preferences() {
  const fallback = {
    mute: false,
    reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
    lite: matchMedia('(pointer: coarse)').matches || navigator.hardwareConcurrency <= 4,
  }
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? '{}')
    for (const prop of Object.keys(fallback) as (keyof typeof fallback)[])
      if (typeof value[prop] === 'boolean') fallback[prop] = value[prop]
  } catch {
    /* A private window can deny persistent storage. */
  }
  return fallback
}
export function remember(values: ReturnType<typeof preferences>) {
  try {
    localStorage.setItem(key, JSON.stringify(values))
  } catch {
    /* Keep the in-memory settings. */
  }
}
