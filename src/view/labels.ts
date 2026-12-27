type Box = { x: number; y: number; w: number; h: number }
const touches = (a: Box, b: Box) =>
  Math.abs(a.x - b.x) < a.w + b.w + 2 && Math.abs(a.y - b.y) < a.h + b.h + 2

// Keep touch hit areas anchored to the body while only the badge moves out of a cluster.
export function arrangeLabels(
  targets: HTMLElement[],
  width: number,
  height: number,
  scale: number,
  ball: Box,
) {
  const points = targets.map((el) => ({
    x: parseFloat(el.style.left),
    y: parseFloat(el.style.top),
  }))
  const avoid = [
    ball,
    ...points.map(({ x, y }) => ({
      x,
      y: y + scale * 0.69,
      w: Math.max(5, scale * 0.44),
      h: scale * 0.77,
    })),
  ]
  const top = width > 930 ? 63 : 48
  avoid.push({ x: width / 2, y: top + 14, w: width > 930 ? 103 : 80, h: 16 })
  const order = [0, 1, 2, 3].sort(
    (a, b) =>
      Number(targets[b].classList.contains('targeted')) -
      Number(targets[a].classList.contains('targeted')),
  )
  for (const id of order) {
    const tag = targets[id],
      point = points[id],
      size = tag.textContent?.length ?? 0
    const w = size === 1 ? 10 : size === 3 ? 17 : 31
    let chosen: Box | undefined,
      best = Infinity
    for (const [dx, dy] of [
      [0, -17],
      [-w - 10, -12],
      [w + 10, -12],
      [0, -39],
      [-w - 10, 10],
      [w + 10, 10],
      [-w - 16, -35],
      [w + 16, -35],
    ]) {
      const box = {
        x: Math.max(w + 2, Math.min(width - w - 2, point.x + dx)),
        y: Math.max(top + 10, Math.min(height - 12, point.y + dy)),
        w,
        h: 9,
      }
      const score = avoid.reduce((sum, other) => sum + (touches(other, box) ? 100 : 0), 0)
      if (score < best) {
        best = score
        chosen = box
      }
      if (score === 0) break
    }
    if (!chosen) continue
    avoid.push(chosen)
    tag.style.setProperty('--label-x', (chosen.x - point.x).toFixed(1) + 'px')
    tag.style.setProperty('--label-y', (chosen.y - point.y + 17).toFixed(1) + 'px')
  }
}
