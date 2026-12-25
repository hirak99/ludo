import { mate, names, side, type Game } from '../engine/types'
import { dot, pairDot } from './setup'

const trophy = `<svg class="award cup" aria-hidden="true" viewBox="0 0 48 48" fill="none" stroke="#86520c" stroke-width="1.4" stroke-linejoin="round">
  <path d="M14 10H4Q4 25 17 25M34 10H44Q44 25 31 25" stroke="#ba7719" stroke-width="3"/>
  <path d="M21 26h6v9l5 3H16l5-3Z" fill="#edb643"/>
  <path d="M11 7H37Q36 29 24 30Q12 29 11 7Z" fill="#f2b934"/>
  <path d="M14 9Q15 23 22 26" stroke="#ffeb94" stroke-width="2.6"/>
  <path d="M24 11l2 4 4.6.8-3.3 3.3.6 4.5-3.9-2-4 2 .7-4.5-3.3-3.3 4.6-.8Z" fill="#fff4ba" stroke="#bb7610"/>
  <rect x="9" y="5" width="30" height="4" rx="2" fill="#ffdb69"/>
  <rect x="13" y="38" width="22" height="5" rx="1" fill="#704020"/>
</svg>`

export function award(rank: number): string {
  if (rank === 0) return `${trophy}Winner`
  const silver = rank === 1
  return `<svg class="award" aria-hidden="true" viewBox="0 0 42 50">
    <path d="M11 24L6 47l9-5 5 7 3-21M31 24l5 23-9-5-5 7-3-21" fill="${silver ? '#44688d' : '#8a4931'}"/>
    <circle cx="21" cy="19" r="18" fill="${silver ? '#dbe1ea' : '#e8a46d'}" stroke="currentColor"/>
    <circle cx="21" cy="19" r="14.5" fill="none" stroke="white" stroke-width="1.5"/>
    <text x="21" y="26" text-anchor="middle" style="font:bold 21px Georgia;fill:currentColor">${rank + 1}</text>
  </svg>${silver ? '2nd' : '3rd'}`
}

export function playerName(g: Game, c: number) {
  return names.filter((_, i) => side(g, i) === c).join(' + ')
}

export function podium(g: Game, places: number[], finished: boolean) {
  const label = (c: number) => `<b>${g.rules.doubles ? pairDot(c, mate(g, c)) : dot(c)}${playerName(g, c)}</b>`
  const blocks = places
    .slice(0, 3)
    .map(
      (c, i) => `
    <div class="step place-${i + 1}">
      ${i === 0 ? trophy : ''}${label(c)}
      <div class="plinth">${i + 1}<sup>${['st', 'nd', 'rd'][i]}</sup></div>
    </div>`,
    )
    .join('')
  return `<div class="result-title">✦　${finished ? 'Game over' : 'Final standings'}　✦</div>
    <h2 id="champion">${playerName(g, places[0])} ${g.rules.doubles ? 'win' : 'wins'}!</h2>
    <div class="steps">${blocks}</div>
    ${places.length === 4 ? `<div class="fourth">4th　${label(places[3])}</div>` : ''}`
}
