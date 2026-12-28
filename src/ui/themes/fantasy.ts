// The Unicorns & Dragons board. Red and yellow are dragons, green and blue unicorns,
// so that diagonal partners share a creature.
import { colors, names, star, type Game } from '../../engine/types'
import { dragon, unicorn, wings } from './creatures'
import clouds from './clouds.svg'
import type { BoardContext, BoardTheme, Rect } from './types'


const gems = ['#e0457a', '#17a589', '#eea21c', '#5570e6']
const deep = ['#7a1745', '#0a5347', '#7c4a06', '#24307e']
const pale = ['#ffd3e2', '#c4f2e4', '#ffeab3', '#d5dcff']
const manes = ['#ffd84d', '#ff9fd0', '#ff7a59', '#ffa8e0']
const plum = '#4b2a73'
const starPath = 'M-1.1 -7.5Q0.0 -9.4 1.1 -7.5L2.4 -5.2Q3.1 -4.2 4.2 -3.9L6.8 -3.4Q8.9 -2.9 7.5 -1.3L5.7 0.7Q4.9 1.6 5.1 2.8L5.3 5.4Q5.5 7.6 3.5 6.7L1.1 5.7Q0.0 5.2 -1.1 5.7L-3.5 6.7Q-5.5 7.6 -5.3 5.4L-5.1 2.8Q-4.9 1.6 -5.7 0.7L-7.5 -1.3Q-8.9 -2.9 -6.8 -3.4L-4.2 -3.9Q-3.1 -4.2 -2.4 -5.2Z'
const sparkle = (x: number, y: number, s: number, fill = '#fff', opacity = .9) =>
  `<path transform="translate(${x} ${y}) scale(${s})" d="M0-6Q.8-.8 6 0 .8.8 0 6-.8.8-6 0-.8-.8 0-6Z" fill="${fill}" opacity="${opacity}"/>`
const heart = (x: number, y: number, s: number, fill: string, opacity = 1) =>
  `<path transform="translate(${x} ${y}) scale(${s})" d="M0 5C-9-1-6-7-2.5-6-1-5.600 0-4 0-3 0-4 1-5.600 2.5-6 6-7 9-1 0 5Z" fill="${fill}" opacity="${opacity}"/>`

const creature = (color: number) => (color % 2 ? unicorn : dragon)

// Spread behind the cloud, so only the wing tips and tail show around it.
function body(color: number, cx: number, cy: number): string {
  const kind = color % 2 ? 'unicorn' : 'dragon'
  const wing = `<path d="${wings[kind]}" fill="#fff" fill-opacity=".5" stroke="${deep[color]}" stroke-opacity=".55" stroke-width="1.1"/>
    <path d="${wings[`${kind}Bones`]}" fill="none" stroke="${deep[color]}" stroke-opacity=".35"/>`
  const tail = kind === 'dragon'
    ? `<path d="M-22 40C-34 62-66 62-61 34" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="6" stroke-linecap="round"/>
       <path d="M-62 22-54 37-62 34-69 39Z" fill="#fff" fill-opacity=".8" stroke="${deep[color]}" stroke-opacity=".5"/>`
    : [0, 5, 10].map((d, i) =>
        `<path d="M-22 ${38 + d / 2}C${-40 - d} ${66 - d} ${-70 + d} ${54 - d} ${-58 + d} ${26 + d}" fill="none" stroke="${i === 1 ? manes[color] : '#fff'}" stroke-opacity=".75" stroke-width="3.500" stroke-linecap="round"/>`).join('')
  return `<g transform="translate(${cx} ${cy})" stroke-linejoin="round">${wing}<g transform="scale(-1 1)">${wing}</g>${tail}</g>`
}

const fur = ['#ff8fb4', '#72d6bd', '#ffc94a', '#97a9ff']

// Faded, so it is never mistaken for one of the pegs parked below it.
function crest(color: number, x: number, y: number, scale: number): string {
  const c = creature(color)
  return `<g transform="translate(${x} ${y}) scale(${scale})" fill="#fff" fill-opacity=".42">
    <path d="${c.mane}"/><path d="${c.head}"/><path d="${c.horn}"/><path d="${c.eye}" fill="${deep[color]}" fill-opacity=".3"/></g>`
}

function peg(color: number, r: number, id: string): string {
  const c = creature(color)
  const size = r * 1.08
  return `<ellipse cy="${size * .5}" rx="${size * 1.12}" ry="${size * .85}" fill="#2a1246" opacity=".35"/>
    <circle r="${size * 1.18}" fill="${deep[color]}"/>
    <circle r="${size * 1.01}" fill="#fff"/>
    <circle r="${size * .86}" fill="${gems[color]}"/>
    <g transform="scale(${size / 16})"><path d="${c.mane}" fill="#ffe14d"/>
    <path d="${c.head}" fill="url(#${id}-fur-${color})" stroke="${deep[color]}" stroke-width="1.6" paint-order="stroke"/>
    <path d="${c.horn}" fill="#ffd21f" stroke="${deep[color]}" stroke-width="1.2" paint-order="stroke"/><path d="${c.eye}" fill="${deep[color]}"/></g>
    <path d="M${-size * .68} ${-size * .18}A${size * .7} ${size * .7} 0 0 1 ${size * .05} ${-size * .7}" fill="none" stroke="#fff" stroke-width="${size * .2}" stroke-linecap="round" opacity=".9"/>`
}

function definitions(id: string): string {
  return `<defs>
    <linearGradient id="${id}-dream" x2="1" y2="1">
      <stop stop-color="#e5d6ff"/><stop offset=".5" stop-color="#ffdcee"/><stop offset="1" stop-color="#cdf1fb"/>
    </linearGradient>
    <linearGradient id="${id}-pearl" x2=".6" y2="1">
      <stop stop-color="#fff"/><stop offset="1" stop-color="#f4eaff"/>
    </linearGradient>
    <linearGradient id="${id}-night" x2="0" y2="1">
      <stop stop-color="#8f79d8"/><stop offset=".6" stop-color="#e7a9d8"/><stop offset="1" stop-color="#ffd7c2"/>
    </linearGradient>
    ${colors.map(c => `<radialGradient id="${id}-fur-${c}" cx="38%" cy="32%" r="72%">
      <stop stop-color="#fff"/><stop offset=".35" stop-color="${pale[c]}"/><stop offset="1" stop-color="${fur[c]}"/>
    </radialGradient>`).join('')}
    ${colors.map(c => `<linearGradient id="${id}-realm-${c}" x2="0" y2="1">
      <stop stop-color="${gems[c]}" stop-opacity=".92"/><stop offset="1" stop-color="${pale[c]}"/>
    </linearGradient>
    <radialGradient id="${id}-gem-${c}" cx="35%" cy="25%" r="85%">
      <stop stop-color="${pale[c]}"/><stop offset=".45" stop-color="${gems[c]}"/><stop offset="1" stop-color="${deep[c]}"/>
    </radialGradient>`).join('')}
  </defs>`
}

function yard(id: string, color: number, outer: Rect): string {
  const x = outer.x - 29, y = outer.y - 29
  const cx = outer.x + outer.w / 2
  const cups = [22, 59].flatMap(i => [22, 59].map(j => `
    <circle cx="${outer.x + i}" cy="${outer.y + j}" r="13.500" fill="${pale[color]}" stroke="${gems[color]}" stroke-width="1.4" stroke-dasharray="1 3" stroke-linecap="round"/>
    ${sparkle(outer.x + i, outer.y + j, .75, gems[color], .55)}`)).join('')
  // A fluffy cloud to nest in.
  const puffs = [[8, 20], [6, 44], [9, 66], [72, 20], [75, 44], [72, 66], [24, 74], [44, 77], [62, 74], [24, 10], [62, 10]]
    .map(([dx, dy]) => `<circle cx="${outer.x + dx}" cy="${outer.y + dy}" r="12" fill="#fff"/>`).join('')
  return `<rect x="${x}" y="${y}" width="139" height="139" rx="16" fill="url(#${id}-realm-${color})" stroke="${deep[color]}" stroke-width="1.2"/>
    <path d="M${x + 2} ${y + 118}q30-26 62-6t73-10v24q0 11-12 11H${x + 14}q-12 0-12-11Z" fill="${deep[color]}" opacity=".22"/>
    ${[[14, 16, 1], [124, 22, .8], [12, 78, .7], [128, 70, 1], [30, 34, .5], [112, 46, .5], [20, 122, .8], [120, 120, .9]]
      .map(([dx, dy, s]) => sparkle(x + dx, y + dy, s)).join('')}
    ${body(color, cx, outer.y + outer.h / 2)}
    ${puffs}<rect x="${outer.x + 6}" y="${outer.y + 10}" width="69" height="67" rx="16" fill="#fff"/>
    ${cups}
    ${crest(color, cx, y + 20, 1.18)}
    <text x="${cx}" y="${y + 133}" class="ludo-yard-name" fill="${deep[color]}" text-anchor="middle">${names[color]}</text>`
}

function track(id: string, game: Game, rects: Rect[]): string {
  return rects.slice(0, 72).map(({ x, y, w, h }, position) => {
    const cx = x + w / 2, cy = y + h / 2
    const start = position < 52 && position % 13 === 8
    const safety = position < 52 && position % 13 === 3
    const lane = position >= 52
    const color = Math.floor(lane ? (position - 52) / 5 : position / 13)
    const fill = start ? gems[color] : lane ? pale[color] : `url(#${id}-pearl)`
    const line = start || lane ? gems[color] : '#a98bd6'
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="7" fill="${fill}" fill-opacity="${start ? .7 : 1}" stroke="${line}" stroke-width=".9"/>
      ${lane ? heart(cx, cy, .8, gems[color], .5) : ''}
      ${start || safety
        ? `<path d="${starPath}" transform="translate(${cx} ${cy})" fill="${start ? '#fff' : gems[color]}" stroke="${deep[color]}" stroke-width=".7" stroke-linejoin="round" opacity="${star(game, position) ? 1 : .3}"/>`
        : ''}`
  }).join('')
}

function directions(): string {
  return colors.map(c => `<g transform="rotate(${90 * c} 204 204)">
    <g fill="none" stroke="${gems[c]}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
      <path d="M84 166h37m-5-4 5 4-5 4"/>
      <path d="M44 244C23 244 10 234 11 219S24 203 40 204m-4-3.200 4 3.200-4.400 2.500" stroke-dasharray="7 2"/>
    </g>${sparkle(82, 166, .9, gems[c], 1)}${sparkle(48, 244, .9, gems[c], 1)}</g>`).join('')
}

// A castle on a cloud under a rainbow, ringed by the four finishing paths.
function castle(id: string): string {
  const rainbow = ['#ff6f91', '#ffb84d', '#ffe45c', '#66d9a0', '#62b6ff', '#a887ff']
    .map((stroke, i) => `<path d="M${174 + i * 2.6} 214a${30 - i * 2.6} ${30 - i * 2.6} 0 0 1 ${60 - i * 5.2} 0" fill="none" stroke="${stroke}" stroke-width="2.7"/>`)
    .join('')
  const tower = (x: number, y: number, w: number, h: number, roof: string) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fff" stroke="${plum}" stroke-width=".8"/>
     <path d="M${x - 2} ${y}L${x + w / 2} ${y - w * 1.35}L${x + w + 2} ${y}Z" fill="${roof}" stroke="${plum}" stroke-width=".8" stroke-linejoin="round"/>
     <path d="M${x + w / 2} ${y - w * 1.35}v-6l6 2.200-6 2.200" fill="#ffd34d" stroke="${plum}" stroke-width=".6"/>`
  return `<rect x="148" y="148" width="112" height="112" rx="10" fill="url(#${id}-night)"/>
    ${colors.map(c => `<path d="M149 149 204 204 149 259Z" transform="rotate(${90 * c} 204 204)" fill="${gems[c]}" fill-opacity=".3"/>`).join('')}
    <rect x="148" y="148" width="112" height="112" rx="10" fill="none" stroke="${plum}" stroke-width="1.2"/>
    ${[[160, 166, .8], [248, 164, 1], [164, 244, .9], [246, 246, .7], [188, 156, .5], [224, 253, .5]]
      .map(([x, y, s]) => sparkle(x, y, s)).join('')}
    ${rainbow}
    ${tower(186, 199, 9, 19, '#e0457a')}${tower(213, 199, 9, 19, '#5570e6')}${tower(198, 193, 12, 25, '#8a5cd6')}
    <path d="M200 218v-8a4 4 0 0 1 8 0v8Z" fill="${plum}"/>
    <g fill="#fff">${[[184, 220, 8], [194, 224, 9], [207, 225, 10], [219, 222, 9], [227, 219, 6]]
      .map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}</g>
    ${heart(204, 204, .55, '#e0457a')}`
}

function board({ id, game, rects }: BoardContext): string {
  return `${definitions(id)}
    <rect x="-3" y="-3" width="414" height="414" rx="18" fill="url(#${id}-dream)" stroke="${plum}" stroke-width="1.4"/>
    ${colors.map(c => yard(id, c, rects[72 + c])).join('')}${track(id, game, rects)}${directions()}${castle(id)}`
}

export const fantasy: BoardTheme = {
  label: 'Unicorns & Dragons',
  board,
  peg,
  halo: false,
  hold: { spin: true, jitter: 14, tilt: 0, stepMs: 90 },
  style: {
    '--die-face': 'linear-gradient(150deg, #fff, #ecdcff 55%, #ffd3ea)',
    '--pip': '#6b3fb0',
    '--pip-six': '#e8408a',
    '--page': `url("${clouds}") 0 0 / 480px 420px, linear-gradient(160deg, #e6dafc, #fbe0ee 50%, #d9f0fa) fixed`,
  },
}
