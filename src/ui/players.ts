// The list of players, one box per side.
import { inks, mate, names, palette, seats, type Game } from '../engine/types'
import type { Snapshot } from '../multiplayer/protocol'
import { dot, pairDot } from './setup'
import { award } from './standings'

export function renderPlayers(box: HTMLElement, game: Game, online?: Snapshot): void {
  const r = game.rules
  box.classList.toggle('doubles', r.doubles)
  box.innerHTML = seats(game)
    .map((c) => {
      const rank = game.winners.indexOf(c)
      const label = game.players[c] === 1 ? 'Human' : 'Computer'
      const placed = rank >= 0 && r.gameType === 1
      const result = placed ? award(rank) : rank >= 0 ? 'Finished' : ''
      const state = c === game.turn ? 'current' : placed ? `place-${rank + 1}` : ''
      const other = mate(game, c)
      const name = r.doubles
        ? [c, other]
            .map((i) => `<span style="color:${inks[i]}">${names[i]}</span>`)
            .join(`<span style="color:${inks[c]}"> + </span>`)
        : names[c]
      return `<div class="player ${r.doubles ? 'pair' : ''} ${state}" style="--color:${palette[c]}; --color2:${palette[other]}; --yard:${names[c]}">
        ${r.doubles ? pairDot(c, other) : dot(c)}<div><b>${name}</b><small>${label}</small></div>
        <div class="slot">${result}</div></div>`
    })
    .join('')
  if (online) labelPeople(box, game, online)
}

// Online, people's names replace the colours.
function labelPeople(box: HTMLElement, game: Game, state: Snapshot): void {
  const order = seats(game)
  box.querySelectorAll('.player').forEach((row, i) => {
    const c = order[i]
    const name = state.names[c]
    if (!name) return
    const heading = row.querySelector('b')!
    const colors = heading.textContent
    heading.textContent = name
    heading.title = name === colors ? name : `${name} · ${colors}`
    heading.style.color = inks[c]
    const label = row.querySelector('small')!
    const offline = state.offline.includes(c)
    label.classList.toggle('offline', offline)
    label.textContent = offline ? 'Offline' : state.seat === c ? 'You' : 'Human'
  })
}
