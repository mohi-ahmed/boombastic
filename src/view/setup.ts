import { roster } from '../domain/rules'
import { isDifficulty, levels, type Difficulty } from '../bots/difficulty'

const storageKey = 'boombastic.match.v1'
const hints = {
  easy: 'Slower bots with up to 2× power.',
  medium: 'Quick rallies and a mix of dodges.',
  hard: 'Fast throws, sharper aim and timed blocks.',
}
export type Lineup = readonly (typeof roster)[number][]

export function orderFor(hero: number) {
  const order = roster.map((_, id) => id)
  if (Number.isInteger(hero) && hero > 0 && hero < order.length) {
    order[0] = hero
    order[hero] = 0
  }
  return order
}

export function matchSetup() {
  let level: Difficulty = 'medium',
    hero = 0
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? '{}')
    if (isDifficulty(saved.level)) level = saved.level
    if (Number.isInteger(saved.hero) && roster[saved.hero]) hero = saved.hero
  } catch {
    /* Optional preferences. */
  }
  const choices = document.getElementById('athletes')!
  const difficulty = document.getElementById('levels')!
  choices.innerHTML = roster
    .map(
      ({ name, color }, id) =>
        `<label style="--jersey:${color}"><input type="radio" name="athlete" value="${id}" aria-label="${name}"><span><img src="${import.meta.env.BASE_URL}portraits/${name}.png" alt="" draggable="false"><b>${name}</b></span></label>`,
    )
    .join('')
  difficulty.innerHTML = levels
    .map(
      (key, i) =>
        `<label><input type="radio" name="difficulty" value="${key}" aria-label="${key[0].toUpperCase() + key.slice(1)}"><span><i aria-hidden="true">${'<b></b>'.repeat(i + 1)}</i>${key[0].toUpperCase() + key.slice(1)}</span></label>`,
    )
    .join('')
  function refresh() {
    document.body.dataset.difficulty = level
    document.body.dataset.hero = roster[hero].name
    document.getElementById('levelHint')!.textContent = hints[level]
    document.getElementById('yourPick')!.textContent = roster[hero].name
    document.getElementById('matchInfo')!.textContent = roster[hero].name + '  /  ' + level
  }
  for (const el of document.querySelectorAll<HTMLInputElement>('#setup input')) {
    el.checked = el.value === (el.name === 'athlete' ? String(hero) : level)
    el.onchange = () => {
      if (!el.checked) return
      if (isDifficulty(el.value)) level = el.value
      else hero = Number(el.value)
      refresh()
      try {
        localStorage.setItem(storageKey, JSON.stringify({ hero, level }))
      } catch {
        /* Settings remain in memory. */
      }
    }
  }
  refresh()
  return () => ({ level, order: orderFor(hero) })
}
