import { colors, names, palette, star, type Game } from '../../engine/types'
import { center, rect, starPath } from './shared'
import type { BoardTheme, Rect } from './types'

const ink = '#263552'
const paper = '#fff9eb'
const dark = ['#82312f', '#145741', '#865711', '#224d86']
const light = ['#f68a7a', '#63b994', '#ffd771', '#83aef0']

function definitions(id: string): string {
  return `<defs>
    <linearGradient id="${id}-tile" x2="0.5" y2="1">
      <stop stop-color="#fffcf1"/><stop offset="1" stop-color="#f4e7ce"/>
    </linearGradient>
    <pattern id="${id}-print" width="4" height="4" patternUnits="userSpaceOnUse">
      <circle cx=".6" cy=".8" r=".32" fill="${ink}" opacity=".25"/>
      <circle cx="2.8" cy="2.7" r=".43" fill="white" opacity=".42"/>
    </pattern>
    ${colors.map(c => `<linearGradient id="${id}-yard-${c}" x2="0.9" y2="1">
      <stop stop-color="${palette[c]}" stop-opacity=".16"/>
      <stop offset="1" stop-color="${palette[c]}" stop-opacity=".37"/>
    </linearGradient>
    <radialGradient id="${id}-peg-${c}" cx="34%" cy="25%" r="76%">
      <stop stop-color="${light[c]}"/><stop offset=".44" stop-color="${palette[c]}"/>
      <stop offset="1" stop-color="${dark[c]}"/>
    </radialGradient>`).join('')}
  </defs>`
}

function yard(id: string, color: number, rects: Rect[]): string {
  const outer = rects[72 + color]
  const { x, y } = outer
  const panel = { x: x - 29, y: y - 29, w: 139, h: 139 }
  const { x: cx } = center(outer)
  const cups = [22, 59].flatMap(i => [22, 59].map(j => `
    <circle cx="${x + i}" cy="${y + j}" r="14.1" fill="${dark[color]}" fill-opacity=".11" stroke="${dark[color]}" stroke-opacity=".38" stroke-width=".85"/>
    <circle cx="${x + i}" cy="${y + j + .8}" r="11.7" fill="none" stroke="#fff9ed" stroke-opacity=".85" stroke-width=".7"/>`)).join('')
  return `${rect(panel, 10, `fill="url(#${id}-yard-${color})" stroke="${dark[color]}" stroke-opacity=".72"`)}
    ${rect({ x: panel.x + 4, y: panel.y + 4, w: 131, h: 131 }, 7, `fill="none" stroke="${dark[color]}" stroke-opacity=".23"`)}
    ${rect(outer, 12, `fill="${paper}" stroke="${dark[color]}" stroke-opacity=".62" stroke-width="1"`)}
    ${cups}
    <text x="${cx}" y="${y - 9}" class="ludo-yard-name" fill="${dark[color]}" text-anchor="middle">${names[color]}</text>
    <path d="M${cx - 14} ${y + 94}h9m10 0h9m-14 -2.4 2.4 2.4-2.4 2.4-2.4-2.4Z" fill="none" stroke="${dark[color]}" stroke-linecap="round" opacity=".7"/>`
}

function track(id: string, game: Game, rects: Rect[]): string {
  return rects.slice(0, 72).map((area, position) => {
    const { x, y } = center(area)
    const start = position < 52 && position % 13 === 8
    const safety = position < 52 && position % 13 === 3
    const lane = position >= 52
    const color = Math.floor(lane ? (position - 52) / 5 : position / 13)
    const fill = start ? palette[color] : `url(#${id}-tile)`
    const line = lane || start ? dark[color] : ink
    const starFill = start && color !== 2 ? '#fff8e9' : dark[color]
    return `${rect(area, 2.6, `fill="${fill}" stroke="${line}" stroke-opacity=".56" stroke-width=".8"`)}
      ${lane ? rect(area, 2.6, `fill="${palette[color]}" opacity=".23"`) : ''}
      ${start || safety ? `<path d="${starPath}" transform="translate(${x} ${y})" fill="${starFill}" opacity="${star(game, position) ? '.95' : '.3'}"/>` : ''}`
  }).join('')
}

function directions(): string {
  // Exit arrows and the curved approach into each lane echo BOARD.BMP.
  return colors.map(c => `<g transform="rotate(${90 * c} 204 204)" fill="none" stroke="${dark[c]}" stroke-opacity=".55" stroke-width="1.15" stroke-linecap="round" stroke-linejoin="round">
    <path d="M84 166h37m-4-3 4 3-4 3m-27-6 4 3-4 3"/>
    <path d="M44 244C23 244 10 234 11 219S24 203 40 204m-4-3.2 4 3.2-4.4 2.5"/>
  </g>`).join('')
}

function finish(): string {
  return `<rect x="148" y="148" width="112" height="112" rx="4" fill="${paper}"/>
    ${colors.map(c => `<path d="M149 149 204 204 149 259Z" transform="rotate(${90 * c} 204 204)" fill="${palette[c]}" fill-opacity=".34" stroke="${dark[c]}" stroke-opacity=".38" stroke-width=".8"/>`).join('')}
    <rect x="148" y="148" width="112" height="112" rx="4" fill="none" stroke="${ink}" stroke-opacity=".7"/>
    <circle cx="204" cy="204" r="16" fill="${paper}" stroke="${ink}" stroke-width="1"/>
    <circle cx="204" cy="204" r="13" fill="none" stroke="${ink}" stroke-opacity=".42" stroke-width=".65"/>
    <path d="${starPath}" transform="translate(204 204)" fill="${ink}"/>`
}

function peg(color: number, r: number, id: string): string {
  return `<ellipse cx=".35" cy="${r * .34}" rx="${r * 1.04}" ry="${r * .82}" fill="#1b1620" opacity=".22"/>
      <circle cy="${r * .13}" r="${r}" fill="${dark[color]}"/>
      <circle r="${r}" fill="url(#${id}-peg-${color})" stroke="${dark[color]}" stroke-width=".75"/>
      <circle r="${r * .76}" fill="none" stroke="#fff9eb" stroke-opacity=".25" stroke-width=".7"/>
      <path d="M${-r * .57} ${-r * .34} Q${-r * .34} ${-r * .67} ${r * .05} ${-r * .67}" fill="none" stroke="#fff9eb" stroke-opacity=".65" stroke-width="1" stroke-linecap="round"/>
    `
}

export const modern: BoardTheme = {
  label: 'Modern',
  board: ({ id, game, rects }) => `${definitions(id)}
      <rect x="-2" y="-2" width="412" height="412" rx="13" fill="url(#${id}-print)"/>
      <rect x=".2" y=".2" width="407.6" height="407.6" rx="11" fill="none" stroke="${ink}" stroke-opacity=".28" stroke-width=".7"/>
      ${colors.map(c => yard(id, c, rects)).join('')}${track(id, game, rects)}${directions()}${finish()}`,
  peg,
  halo: false,
  hold: { spin: true, jitter: 14, tilt: 0, stepMs: 90 },
  style: { '--die-hover': 'white' },
}
