// The Age of Invention board: a riveted machine for each corner, on drafting paper.
import { colors, names, star, type Game } from '../../engine/types'
import drafting from './drafting.svg'
import plate from './invention-die.svg'
import type { BoardContext, BoardTheme, Rect } from './types'


const enamel = ['#c2382f', '#1c7a5b', '#d99413', '#2b62b3']
const steel = ['#6e1712', '#0b4433', '#724a05', '#132f66']
const tint = ['#f2d3ca', '#cde6da', '#f7e5bb', '#d1ddf2']
const paper = '#f4eedc'
const line = '#3d4a57'
const brass = '#b98b3c'
const starPath = 'M0-8 1.9-2.6 7.6-2.5 3.1 1 4.7 6.5 0 3.3-4.7 6.5-3.1 1-7.6-2.5-1.9-2.6Z'

function gear(cx: number, cy: number, r: number, teeth: number, attrs: string): string {
  const d = Array.from({ length: teeth * 4 }, (_, i) => {
    const a = ((i - 0.5) / (teeth * 4)) * 2 * Math.PI
    const radius = i % 4 < 2 ? r : r * 0.8
    return `${(cx + radius * Math.cos(a)).toFixed(1)} ${(cy + radius * Math.sin(a)).toFixed(1)}`
  })
  return `<path d="M${d.join('L')}Z" stroke-linejoin="round" ${attrs}/>`
}

const rivet = (x: number, y: number, r = 1.9) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="#efe3c2" stroke="#3a2f1c" stroke-width=".6"/>
   <circle cx="${x - r * .3}" cy="${y - r * .3}" r="${r * .35}" fill="#fff"/>`

// Rocket, steam engine, balloon and aeroplane, drawn in a box of -16..16.
function machine(color: number, main: string, trim: string, hole: string): string {
  if (color === 0) return `<g transform="rotate(40)">
    <path d="M-5 1-11 12-4 9ZM5 1 11 12 4 9Z" fill="${trim}"/>
    <path d="M0-16C7-10 7.500-2 5 9H-5C-7.500-2-7-10 0-16Z" fill="${main}"/>
    <path d="M-3.500 10.500H3.500L0 17Z" fill="${trim}"/><circle cy="-4" r="3" fill="${hole}"/></g>`
  if (color === 1) return `<g>
    <path d="M-14-3H2V7H-14ZM2-10H13V7H2ZM-12-13H-5L-6.500-3H-10.500ZM-14 5-17 11H-11Z" fill="${main}"/>
    <path d="M0-13.500H15V-10H0ZM-4-6H-.5V-3H-4Z" fill="${trim}"/><path d="M4.500-7H10.500V-1.500H4.500Z" fill="${hole}"/>
    ${[[-9, 9, 4], [0, 9, 4], [9, 8.5, 4.800]].map(([x, y, r]) =>
      `<circle cx="${x}" cy="${y}" r="${r}" fill="${main}" stroke="${hole}" stroke-width="1"/><circle cx="${x}" cy="${y}" r="1.400" fill="${hole}"/>`).join('')}</g>`
  if (color === 2) return `<g>
    <path d="M0-16C8-16 13-10 13-4.500 13 2 6 6 3.500 8.500H-3.500C-6 6-13 2-13-4.500-13-10-8-16 0-16Z" fill="${main}"/>
    <path d="M0-16C-6-12-6 2-2 8.500H2C6 2 6-12 0-16Z" fill="${trim}"/>
    <path d="M-3 8.500-2.500 12M3 8.500 2.500 12" stroke="${main}" stroke-width="1.200"/>
    <path d="M-4 11.500H4L3 16.500H-3Z" fill="${main}"/></g>`
  return `<g>
    <path d="M0-13C2.500-13 3.500-10.500 3.500-8V-6L16-3V2.500L3.500 1.500 2 9 7.500 11.500V15L0 13.500-7.500 15V11.500L-2 9-3.500 1.500-16 2.500V-3L-3.500-6V-8C-3.500-10.500-2.500-13 0-13Z" fill="${main}"/>
    <path d="M-7.500-14.500H7.500" stroke="${trim}" stroke-width="2.200" stroke-linecap="round"/>
    <circle cy="-6" r="1.800" fill="${hole}"/></g>`
}

function peg(color: number, r: number): string {
  const size = r * 1.08
  const studs = Array.from({ length: 8 }, (_, i) => {
    const a = (i + .5) * Math.PI / 4
    return `<circle cx="${(Math.cos(a) * size).toFixed(2)}" cy="${(Math.sin(a) * size).toFixed(2)}" r="${size * .09}" fill="#fff4cf"/>`
  }).join('')
  return `<circle cx="${size * .11}" cy="${size * .14}" r="${size * 1.18}" fill="#1b1a17" opacity=".35"/>
    <circle r="${size * 1.18}" fill="${steel[color]}"/>
    <circle r="${size}" fill="#e9c772"/>${studs}
    <circle r="${size * .84}" fill="${enamel[color]}" stroke="${steel[color]}" stroke-width=".6"/>
    <g transform="scale(${size / 22})">${machine(color, '#fff', '#ffdd6b', steel[color])}</g>`
}

function definitions(id: string): string {
  return `<defs>
    <pattern id="${id}-grid" width="12" height="12" patternUnits="userSpaceOnUse">
      <path d="M12 0H0V12" fill="none" stroke="#5b7fa6" stroke-opacity=".22" stroke-width=".6"/>
    </pattern>
    <linearGradient id="${id}-brass" x2="1" y2="1">
      <stop stop-color="#f3dda0"/><stop offset=".35" stop-color="#b98b3c"/><stop offset=".6" stop-color="#e8cb83"/><stop offset="1" stop-color="#7d5a22"/>
    </linearGradient>
    ${colors.map(c => `<linearGradient id="${id}-plate-${c}" x2=".7" y2="1">
      <stop stop-color="${enamel[c]}"/><stop offset="1" stop-color="${steel[c]}"/>
    </linearGradient>`).join('')}
  </defs>`
}

// Light falls from the top left.
const bevel = ({ x, y, w, h }: Rect, depth: number) =>
  `<path d="M${x} ${y + h}V${y}H${x + w}L${x + w - depth} ${y + depth}H${x + depth}V${y + h - depth}Z" fill="#fff" opacity=".55"/>
   <path d="M${x + w} ${y}V${y + h}H${x}L${x + depth} ${y + h - depth}H${x + w - depth}V${y + depth}Z" fill="#000" opacity=".18"/>`

function yard(id: string, color: number, outer: Rect): string {
  const x = outer.x - 29, y = outer.y - 29
  const cx = outer.x + outer.w / 2
  const plate = { x, y, w: 139, h: 139 }
  const cups = [22, 59].flatMap(i => [22, 59].map(j => `
    <circle cx="${outer.x + i}" cy="${outer.y + j}" r="14" fill="url(#${id}-brass)"/>
    <circle cx="${outer.x + i}" cy="${outer.y + j}" r="11.500" fill="${tint[color]}" stroke="${steel[color]}" stroke-width=".8"/>
    <path d="M${outer.x + i - 6} ${outer.y + j}h12m-6-6v12" stroke="${steel[color]}" stroke-width=".6" opacity=".5"/>`)).join('')
  const l = outer.x, t = outer.y + 1, s = 81, k = 11
  const panel = `M${l + k} ${t}H${l + s - k}L${l + s} ${t + k}V${t + s - k}L${l + s - k} ${t + s}H${l + k}L${l} ${t + s - k}V${t + k}Z`
  return `<rect x="${x}" y="${y}" width="139" height="139" rx="7" fill="url(#${id}-plate-${color})" stroke="#2a2418" stroke-width="1"/>
    ${bevel(plate, 4)}
    ${gear(x + 14, y + 112, 17, 10, 'fill="#fff" opacity=".13"')}${gear(x + 128, y + 30, 13, 9, 'fill="#fff" opacity=".13"')}
    ${[9, 39, 100, 130].flatMap(d => [rivet(x + d, y + 8.500), rivet(x + d, y + 130.500)]).join('')}
    ${[39, 69.500, 100].flatMap(d => [rivet(x + 8.500, y + d), rivet(x + 130.500, y + d)]).join('')}
    <g transform="translate(${cx} ${y + 18}) scale(.96)" opacity=".5">${machine(color, '#fff', '#fff', enamel[color])}</g>
    <path d="${panel}" fill="${paper}" stroke="url(#${id}-brass)" stroke-width="3.500" stroke-linejoin="round"/>
    <path d="${panel}" fill="url(#${id}-grid)"/>
    ${cups}
    <text x="${cx}" y="${y + 126}" class="ludo-yard-name" fill="#fff6da" text-anchor="middle">${names[color]}</text>`
}

// Each home lane suits its machine: launch chevrons, rails, mooring rings, runway.
function laneMark(color: number, cx: number, cy: number): string {
  const turn = `transform="translate(${cx} ${cy}) rotate(${90 * color})" fill="none" stroke="${enamel[color]}" stroke-width="1.400"`
  const d = [
    'M-5-5 1 0-5 5M1-5 7 0 1 5',
    'M-11-6H11M-11 6H11M-7-9V9M0-9V9M7-9V9',
    'M-4 0a4 4 0 1 0 8 0a4 4 0 1 0-8 0M0-9V-4M0 4V9',
    'M0-9V-5M0-2V2M0 5V9',
  ][color]
  // Red and yellow lanes run sideways before turning; green and blue run downwards.
  return `<path d="${d}" ${turn} opacity=".75"/>`
}

function track(game: Game, rects: Rect[]): string {
  return rects.slice(0, 72).map((area, position) => {
    const { x, y, w, h } = area
    const cx = x + w / 2, cy = y + h / 2
    const start = position < 52 && position % 13 === 8
    const safety = position < 52 && position % 13 === 3
    const lane = position >= 52
    const color = Math.floor(lane ? (position - 52) / 5 : position / 13)
    const fill = start ? enamel[color] : lane ? tint[color] : '#fbf7ea'
    const on = start || safety ? (star(game, position) ? 1 : .3) : 0
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1.500" fill="${fill}" stroke="${line}" stroke-width=".8"/>
      ${bevel({ x: x + .4, y: y + .4, w: w - .8, h: h - .8 }, 2)}
      ${lane ? laneMark(color, cx, cy) : ''}
      ${on ? `<g opacity="${on}">${gear(cx, cy, 10.500, 10, `fill="${start ? '#e9c772' : brass}" stroke="#4a3814" stroke-width=".6"`)}
        <path d="${starPath}" transform="translate(${cx} ${cy}) scale(.72)" fill="${start ? steel[color] : enamel[color]}" stroke="#fff6da" stroke-width=".9"/></g>` : ''}`
  }).join('')
}

function directions(): string {
  return colors.map(c => `<g transform="rotate(${90 * c} 204 204)" stroke="${steel[c]}" stroke-width="1.300">
    <g fill="none"><path d="M84 166h37"/><path d="M44 244C23 244 10 234 11 219S24 203 40 204"/></g>
    <g fill="${enamel[c]}"><path d="M126 166l-8-3.500v7ZM45 203.500l-8.500-3v7Z"/><circle cx="83" cy="166" r="2.400"/><circle cx="46" cy="244" r="2.400"/></g></g>`).join('')
}

// An observatory on a great brass gear, ringed by the four finishing paths.
function observatory(id: string): string {
  return `<rect x="148" y="148" width="112" height="112" rx="3" fill="${paper}"/>
    <rect x="148" y="148" width="112" height="112" rx="3" fill="url(#${id}-grid)"/>
    ${colors.map(c => `<path d="M149 149 204 204 149 259Z" transform="rotate(${90 * c} 204 204)" fill="${enamel[c]}" fill-opacity=".3" stroke="${steel[c]}" stroke-width=".8"/>`).join('')}
    ${gear(204, 204, 33, 18, `fill="url(#${id}-brass)" stroke="#4a3814" stroke-width=".9"`)}
    <circle cx="204" cy="204" r="23" fill="#24405e" stroke="#4a3814" stroke-width="1.200"/>
    <g fill="#fff6da"><circle cx="190" cy="196" r=".9"/><circle cx="217" cy="192" r="1.100"/><circle cx="212" cy="186" r=".7"/></g>
    <path d="M191 214V206a13 13 0 0 1 26 0v8Z" fill="#efe3c2" stroke="#4a3814" stroke-width=".9"/>
    <path d="M200 206 217 188 222 193 205 210Z" fill="url(#${id}-brass)" stroke="#4a3814" stroke-width=".8"/>
    <path d="M188 214H220V219H188Z" fill="url(#${id}-brass)" stroke="#4a3814" stroke-width=".8"/>
    <path d="M201 214v-5h6v5Z" fill="#4a3814"/>
    ${[[155, 155], [253, 155], [155, 253], [253, 253]].map(([x, y]) => rivet(x, y, 2.4)).join('')}
    <rect x="148" y="148" width="112" height="112" rx="3" fill="none" stroke="${line}" stroke-width="1.200"/>`
}

function board({ id, game, rects }: BoardContext): string {
  return `${definitions(id)}
    <rect x="-3" y="-3" width="414" height="414" rx="10" fill="url(#${id}-brass)" stroke="#3a2c10" stroke-width="1.200"/>
    <rect x="1" y="1" width="406" height="406" rx="7" fill="${paper}"/><rect x="1" y="1" width="406" height="406" rx="7" fill="url(#${id}-grid)"/>
    ${colors.map(c => yard(id, c, rects[72 + c])).join('')}${track(game, rects)}${directions()}${observatory(id)}`
}

export const invention: BoardTheme = {
  label: 'Age of Invention',
  board,
  peg,
  halo: false,
  // A mechanical rattle: the die shakes and rocks without turning over.
  hold: { spin: false, jitter: 14, tilt: 30, stepMs: 50 },
  style: {
    // The plate has its own outline, so the box's edge and shadow give way to ones following it.
    '--die-face': `url("${plate}") center / 100% 100% no-repeat border-box`,
    '--die-edge': 'transparent',
    '--die-shadow': 'none',
    '--die-filter': 'drop-shadow(1px 2px 2px #0005)',
    '--die-glow': '4px',
    '--mini-padding': '4px',
    '--mini-shadow': 'none',
    '--pip': 'linear-gradient(135deg, #3d464f, #77818b 55%, #525c66)',
    '--pip-six': 'linear-gradient(135deg, #6e3218, #d08054 50%, #8f4524)',
    // Square holes, shaded on the top left and lit on the bottom right.
    '--pip-radius': '1px',
    '--pip-shadow': 'inset 1.5px 1.5px 2px #000a, 1px 1px 0 #fff',
    '--pip-shadow-mini': 'inset 0.5px 0.5px 1px #000a, 0.5px 0.5px 0 #fff',
    '--page': `url("${drafting}") 0 0 / 480px 420px, #ece6d5 fixed`,
  },
}
