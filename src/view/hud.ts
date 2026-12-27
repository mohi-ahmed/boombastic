import { carrier, standings, type Match, type MatchEvent } from '../domain/model'
import { duration, powers, roster, rules, ticks } from '../domain/rules'
import { distance } from '../domain/math'

import type { Lineup } from './setup'
import { powerColors } from './powers'
function label(el: Element, value: string) {
  if (el.textContent !== value) el.textContent = value
}
export function get<T extends HTMLElement = HTMLElement>(id: string) {
  const el = document.getElementById(id)
  if (!el) throw Error('Missing UI element ' + id)
  return el as T
}

export function buildHud() {
  let team: Lineup = roster
  const scores = get('scores')
  const scoreTags = roster.map(({ name, color, symbol }, id) => {
    const el = document.createElement('div')
    el.className = 'score'
    el.innerHTML = `<i style="color:${color}">${symbol}</i><span>${id === 0 ? 'You' : name}</span><b>0</b>`
    scores.append(el)
    return el
  })
  const timer = document.createElement('strong')
  timer.id = 'timer'
  scores.insertBefore(timer, scoreTags[2])
  const targets = roster.map(({ name, symbol, color }, id) => {
    const el = document.createElement('button')
    el.className = 'marker'
    el.setAttribute('aria-label', name)
    el.style.setProperty('--team', color)
    if (id !== 0) el.dataset.target = String(id)
    el.innerHTML = `<span>${id === 0 ? 'YOU' : symbol}</span>`
    get('markers').append(el)
    return el
  })
  const items = Array.from({ length: rules.foodCount + 1 }, () => {
    const el = document.createElement('div')
    el.className = 'food'
    get('pickups').append(el)
    return el
  })
  const slots = powers.map((value, i) => {
    const el = document.createElement('button')
    el.style.setProperty('--power', powerColors[value])
    el.dataset.key = 'Digit' + (i + 1)
    el.innerHTML = `<kbd>${i + 1}</kbd> ${value}× <small></small>`
    get('powers').append(el)
    return el
  })
  let notice = '',
    expires = 0
  const show = (msg: string, tick: number) => {
    notice = msg
    expires = tick + ticks(1.1)
  }
  function notify(events: MatchEvent[], tick: number) {
    for (const e of events) {
      if (e.kind === 'hit') {
        if (e.points) show(team[e.thrower].name + ' +' + e.points, tick)
        else show('Intercepted', tick)
      }
      if (e.kind === 'lost' && e.id === 0) show('Pickup lost', tick)
      if (e.kind === 'collect' && e.id === 0) show('Power collected', tick)
      if (e.kind === 'blocked') show('Blocked!', tick)
    }
  }
  function refresh(m: Match) {
    const me = m.players[0],
      b = m.ball,
      owner = carrier(b)
    const mine = owner === 0
    const seconds = Math.ceil((duration - m.tick) / rules.hz)
    label(timer, Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0'))
    timer.classList.toggle('urgent', seconds <= 10)
    for (const p of m.players) {
      label(scoreTags[p.id].querySelector('b')!, String(p.score))
      scoreTags[p.id].classList.toggle('owner', p.id === owner)
      const tag = targets[p.id]
      const active = mine && p.id === me.target
      tag.classList.toggle('targeted', active)
      tag.classList.toggle('owner', p.id === owner)
      tag.dataset.x = p.pos.x.toFixed(2)
      tag.dataset.z = p.pos.z.toFixed(2)
      const shot = (b.kind === 'windup' || b.kind === 'flying') && b.owner === p.id ? b.shot : null
      label(
        tag.querySelector('span')!,
        shot
          ? shot === 'low'
            ? '↓ LOW'
            : '↑ HIGH'
          : active
            ? '◎ ' + team[p.id].name
            : p.id === 0
              ? 'YOU'
              : team[p.id].symbol,
      )
    }
    for (const [i, el] of items.entries()) {
      const item = m.items[i]
      el.hidden = !item || item.respawn > 0
      if (el.hidden) continue
      const key = item.food + item.power
      if (el.dataset.item !== key) {
        el.dataset.item = key
        el.dataset.food = item.food
        el.style.setProperty('--power', item.power ? powerColors[item.power] : '#adff71')
        el.innerHTML = `<span>${item.power ? item.power + '×' : 'Block'}</span>`
        el.setAttribute('aria-label', item.food + ' ' + (item.power ? item.power + '×' : 'Block'))
      }
      const claimant = m.players.find((p) => p.claim === item.id)
      el.style.setProperty(
        '--fill',
        ((claimant?.progress ?? 0) / ticks(rules.collectSeconds)) * 360 + 'deg',
      )
    }
    get('attack').hidden = !mine
    get('defend').hidden = mine
    get<HTMLButtonElement>('block').disabled = !me.radish
    const nearby = m.items.some((i) => !i.respawn && distance(me.pos, i.pos) <= rules.foodRadius)
    get('collect').classList.toggle('near', nearby)
    slots.forEach((slot, i) => {
      const power = powers[i]
      label(slot.querySelector('small')!, power === 1 ? '∞' : String(me.stock[power]))
      slot.disabled = !mine || b.kind === 'windup' || (power !== 1 && me.stock[power] === 0)
      slot.classList.toggle('selected', mine && me.selected === power)
    })
    let text = m.tick < expires ? notice : ''
    if (!text && b.kind === 'loose') text = 'Chase the ball'
    if (me.claim !== null)
      text = 'Collecting ' + Math.round((me.progress / ticks(rules.collectSeconds)) * 100) + '%'
    else if (nearby && !mine && !text) text = 'Stop & hold Collect'
    if (b.kind === 'held' && mine)
      text =
        'Throw  ·  ' + Math.ceil((b.since + ticks(rules.holdSeconds) - m.tick) / rules.hz) + 's'
    if ((b.kind === 'windup' || b.kind === 'flying') && b.target === 0)
      text = b.shot === 'low' ? 'LOW  ↑  Jump!' : 'HIGH  ↓  Dive!'
    if ((b.kind === 'windup' || b.kind === 'flying') && b.owner === 0)
      text =
        (b.shot === 'high' ? 'High ↑' : 'Low ↓') +
        '  ·  ' +
        b.power +
        '×  ·  ' +
        team[b.target].name
    const status = get('status')
    if (status.textContent !== text) status.textContent = text
    status.hidden = !text
  }
  return {
    items,
    targets,
    refresh,
    notify,
    assign(order: number[]) {
      team = order.map((id) => roster[id])
      team.forEach(({ name, color, symbol }, id) => {
        const tag = targets[id],
          score = scoreTags[id]
        tag.setAttribute('aria-label', name)
        tag.style.setProperty('--team', color)
        score.style.setProperty('--team', color)
        score.querySelector('i')!.style.color = color
        label(score.querySelector('i')!, symbol)
        label(score.querySelector('span')!, id === 0 ? 'You' : name)
      })
    },
    showResults: (m: Match) => showResults(m, team),
    reset() {
      expires = 0
    },
  }
}

function showResults(m: Match, team: Lineup) {
  const { sorted, winners } = standings(m.players)
  get('title').textContent =
    winners.length > 1
      ? 'Shared victory'
      : winners[0].id === 0
        ? 'You win!'
        : team[winners[0].id].name + ' wins'
  get('results').innerHTML =
    `<table><thead><tr><th>Player</th><th>Points</th><th>Hits taken</th></tr></thead>
 <tbody>${sorted.map((p) => `<tr><td>${winners.includes(p) ? '★ ' : ''}${team[p.id].name}${p.id === 0 ? ' (you)' : ''}</td><td>${p.score}</td><td>${p.hits}</td></tr>`).join('')}</tbody></table>`
  if (sorted[0].score === sorted[1].score)
    get('results').insertAdjacentHTML(
      'beforeend',
      winners.length > 1
        ? '<p>Points and hits taken are tied.</p>'
        : '<p>Equal points are settled by fewer hits taken.</p>',
    )
}
