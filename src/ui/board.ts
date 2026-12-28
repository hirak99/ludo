import { colors, inks, names, palette, star, type Game, type Move, type Theme } from '../engine/types'
import { pathSince, type TrailStep } from '../engine/trail'
// The artwork of the original Windows game, enlarged without smoothing.
import legacyBoard from './legacy/board.png'
import legacyRed from './legacy/red.png'
import legacyGreen from './legacy/green.png'
import legacyYellow from './legacy/yellow.png'
import legacyBlue from './legacy/blue.png'

import { fantasyBoard, fantasyPeg } from './fantasy'
import { inventionBoard, inventionPeg } from './invention'

const size = 408
const legacyFills = ['#f00', '#008000', '#ff0', '#00f']
const legacyPegs = [legacyRed, legacyGreen, legacyYellow, legacyBlue]
const ink = '#263552'
const paper = '#fff9eb'
const dark = ['#82312f', '#145741', '#865711', '#224d86']
const light = ['#f68a7a', '#63b994', '#ffd771', '#83aef0']
const starPath = 'M0-8 1.9-2.6 7.6-2.5 3.1 1 4.7 6.5 0 3.3-4.7 6.5-3.1 1-7.6-2.5-1.9-2.6Z'

interface Point { x: number; y: number }
interface Rect extends Point { w: number; h: number }
interface Peg { color: number; index: number }
interface Placement extends Point { radius: number; position: number }
// `points` are on the board; more than two means the peg hops square by square.
interface Path { points: Point[]; duration: number; delay: number }
interface Flight extends Path { mark: SVGGraphicsElement; animation: Animation }
interface BoardState {
  id: string
  svg: SVGSVGElement
  pegs: Map<string, Placement>
  flights: Map<string, Flight>
}

const boards = new WeakMap<HTMLElement, BoardState>()
let boardId = 0

function rotate(x: number, y: number, turns: number): Point {
  for (let i = 0; i < turns; i++) [x, y] = [size - y, x]
  return { x, y }
}

// GetRectFromPos in Pegs.cpp: 52 track squares, four 5-square lanes,
// four 81-unit yards and one shared finish. The same turns orient the artwork.
function positionRect(position: number): Rect {
  if (position === 76) return { x: 148, y: 148, w: 112, h: 112 }
  let x: number, y: number, w: number, h: number, turns: number
  if (position < 52) {
    const i = position % 13
    turns = Math.floor(position / 13)
    x = 4 + 24 * (i < 6 ? 5 - i : i === 6 ? 0 : i - 7)
    y = i < 6 ? 224 : i === 6 ? 186 : 148
    w = 22; h = 36
  } else if (position < 72) {
    turns = Math.floor((position - 52) / 5)
    x = 28 + 24 * ((position - 52) % 5)
    y = 186; w = 22; h = 36
  } else {
    turns = position - 72
    x = y = 33; w = h = 81
  }
  const a = rotate(x, y, turns)
  const b = rotate(x + w, y + h, turns)
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) }
}

const rects = Array.from({ length: 77 }, (_, position) => positionRect(position))

function center({ x, y, w, h }: Rect): Point { return { x: x + w / 2, y: y + h / 2 } }

function waypoint(position: number, color: number, index: number): Point {
  if (position === 76) return rotate(162, 204, color)
  return position >= 72 ? cup(position, index) : center(rects[position])
}

function rect({ x, y, w, h }: Rect, radius: number, attrs: string): string {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${radius}" ${attrs}/>`
}

function groupByPosition(game: Game): Peg[][] {
  const groups: Peg[][] = rects.map(() => [])
  game.pegs.forEach((pegs, color) => pegs.forEach((position, index) => {
    groups[position]?.push({ color, index }) // 255 is off the board.
  }))
  return groups
}

function cup(position: number, index: number): Point {
  const { x, y } = center(rects[position])
  const slot = 3 - index // Same order as SendToHome; empty cups stay put.
  return { x: x + (slot & 1 ? 18.5 : -18.5), y: y + (slot & 2 ? 18.5 : -18.5) }
}

function placements(groups: Peg[][]): Map<string, Placement> {
  const result = new Map<string, Placement>()
  groups.forEach((pegs, position) => {
    if (position === 76) {
      // Center each color independently, even when peg indices have gaps.
      // A 14-unit pitch overlaps 18.8-unit pegs without crowding adjacent lanes.
      for (const color of colors) {
        const row = pegs.filter(peg => peg.color === color)
        row.forEach(({ index }, slot) => {
          const offset = ((row.length - 1) / 2 - slot) * 14
          result.set(`${color}-${index}`, { ...rotate(162, 204 + offset, color), radius: 9.4, position })
        })
      }
      return
    }
    const { x, y } = center(rects[position])
    const across = rects[position].w > rects[position].h
    const radius = pegs.length <= 2 ? 9 : pegs.length <= 4 ? 8 : 7
    pegs.forEach(({ color, index }, i) => {
      let point: Point
      if (position >= 72) {
        point = cup(position, index)
      } else {
        const spread = pegs.length === 1 ? 0 : 16 * (i / (pegs.length - 1) - 0.5)
        point = { x: x + (across ? spread : 0), y: y + (across ? 0 : spread) }
      }
      result.set(`${color}-${index}`, { ...point, radius: position >= 72 ? 11 : radius, position })
    })
  })
  return result
}

function definitions(id: string): string {
  return `<defs>
    <linearGradient id="${id}-paper" x2="0.88" y2="1">
      <stop stop-color="#fffbf0"/><stop offset="1" stop-color="#eedcc0"/>
    </linearGradient>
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

function yard(id: string, color: number): string {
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

function track(id: string, game: Game): string {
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

// The old board paints every star, so fade the ones the rules have switched off.
function legacyStars(game: Game): string {
  return rects.slice(0, 52).map((area, position) => {
    const start = position % 13 === 8
    if ((!start && position % 13 !== 3) || star(game, position)) return ''
    return rect(area, 0, `fill="${start ? legacyFills[Math.floor(position / 13)] : '#fff'}" opacity=".7"`)
  }).join('')
}

function pieces(id: string, placed: Map<string, Placement>, theme: Theme): string {
  return Array.from(placed, ([key, { x, y, radius: r }]) => {
    const color = Number(key[0])
    // The light rim keeps a peg visible on the old board's solid squares of its own color.
    if (theme === 'legacy') return `<g transform="translate(${x} ${y})"><g data-peg="${key}">
      <circle r="${r * 1.12}" fill="#fff"/>
      <image href="${legacyPegs[color]}" x="${-r * 1.02}" y="${-r * 1.02}" width="${r * 2.04}" height="${r * 2.04}"/>
    </g></g>`
    if (theme === 'invention') return `<g transform="translate(${x} ${y})"><g data-peg="${key}">${inventionPeg(color, r)}</g></g>`
    if (theme === 'fantasy') return `<g transform="translate(${x} ${y})"><g data-peg="${key}">${fantasyPeg(color, r, id)}</g></g>`
    return `<g transform="translate(${x} ${y})"><g data-peg="${key}">
      <ellipse cx=".35" cy="${r * .34}" rx="${r * 1.04}" ry="${r * .82}" fill="#1b1620" opacity=".22"/>
      <circle cy="${r * .13}" r="${r}" fill="${dark[color]}"/>
      <circle r="${r}" fill="url(#${id}-peg-${color})" stroke="${dark[color]}" stroke-width=".75"/>
      <circle r="${r * .76}" fill="none" stroke="#fff9eb" stroke-opacity=".25" stroke-width=".7"/>
      <path d="M${-r * .57} ${-r * .34} Q${-r * .34} ${-r * .67} ${r * .05} ${-r * .67}" fill="none" stroke="#fff9eb" stroke-opacity=".65" stroke-width="1" stroke-linecap="round"/>
    </g></g>`
  }).join('')
}

function squareNumbers(): string {
  return rects.map(({ x, y }, position) =>
    `<text x="${x + 2.3}" y="${y + 7.8}" class="ludo-number">${position}</text>`).join('')
}

// Paths lie under the pegs, which mark where they end; capture marks go over them.
function trailPaths(trail: TrailStep[], halo: boolean): string {
  return trail.map(({ pegs, path }, i) => {
    const { color, index } = pegs[0]
    const points = path.map(p => waypoint(p, color, index))
    // A peg that moves twice leaves one joined path, marked only where it began.
    const joined = trail.slice(0, i).some(step => step.path.at(-1) === path[0] &&
      step.pegs.some(peg => peg.color === color && peg.index === index))
    const line = points.map(({ x, y }) => `${x},${y}`).join(' ')
    const under = halo
      ? `<polyline points="${line}" fill="none" stroke="#fff" stroke-width="4.6" stroke-dasharray="0 6" stroke-linecap="round" stroke-linejoin="round"/>`
      : ''
    return `<g opacity="${halo ? '.75' : '.5'}">${under}<polyline points="${line}" fill="none" stroke="${inks[color]}" stroke-width="3" stroke-dasharray="0 6" stroke-linecap="round" stroke-linejoin="round"/>
      ${joined ? '' : `<circle cx="${points[0].x}" cy="${points[0].y}" r="8" fill="${palette[color]}" fill-opacity=".18" stroke="${inks[color]}" stroke-width="1.5" stroke-dasharray="3 2.5"/>`}</g>`
  }).join('')
}

// Shows where a moving peg is headed; gone on arrival so it never peeks out of a stack.
function endDot(state: BoardState, color: number, index: number, position: number, animation: Animation): void {
  const { x, y } = waypoint(position, color, index)
  const dot = state.svg.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'circle')
  const halo = state.svg.classList.contains('legacy') ? { stroke: '#fff', 'stroke-width': 1.5, opacity: .8 } : {}
  const attributes = { cx: x, cy: y, r: 4, fill: inks[color], opacity: .5, ...halo }
  for (const [name, value] of Object.entries(attributes)) dot.setAttribute(name, String(value))
  state.svg.querySelector('.ludo-ends')!.append(dot)
  animation.onfinish = () => dot.remove()
}

function captureMarks(trail: TrailStep[], groups: Peg[][]): string {
  return trail.map(({ path, captured }) => {
    const to = path[path.length - 1]
    const { x, y, w } = rects[to]
    // The stack count already occupies the right corner of a shared square.
    const left = groups[to].length > 1
    return [...new Set(captured)].map((color, i) => {
      const count = captured.filter(c => c === color).length
      const half = count > 1 ? 10 : 6.5
      return `<g transform="translate(${left ? x + 2 : x + w - 2} ${y + 2 + i * 12})">
        <rect x="${-half}" y="-6.5" width="${half * 2}" height="13" rx="6.5" fill="${inks[color]}" stroke="${paper}"/>
        <path transform="translate(${count > 1 ? -4 : 0})" d="M-2.5-2.5 2.5 2.5M2.5-2.5-2.5 2.5" stroke="white" stroke-width="1.6" stroke-linecap="round"/>
        ${count > 1 ? `<text x="4.5" y="3" text-anchor="middle" class="ludo-count">${count}</text>` : ''}
      </g>`
    }).join('')
  }).join('')
}

function counts(groups: Peg[][]): string {
  return rects.map(({ x, y, w }, position) => {
    const count = groups[position].length
    return `${position < 72 && count > 1 ? `<g transform="translate(${x + w - 3} ${y + 4.5})">
        <rect x="${count > 9 ? -5.4 : -4.3}" y="-4.2" width="${count > 9 ? 10.8 : 8.6}" height="8.4" rx="4.2" fill="${ink}" stroke="${paper}" stroke-width=".75"/>
        <text y="2.25" text-anchor="middle" class="ludo-count">${count}</text>
      </g>` : ''}`
  }).join('')
}

function positionLabel(position: number, pegs: Peg[], action: string): string {
  const where = position === 76 ? 'Finish' : position >= 72 ? `${names[position - 72]} yard` : position >= 52
    ? `${names[Math.floor((position - 52) / 5)]} lane ${1 + (position - 52) % 5}`
    : position % 13 === 8 ? `${names[Math.floor(position / 13)]} start, space ${position}` : `Space ${position}`
  const occupants = colors.flatMap(c => {
    const count = pegs.filter(peg => peg.color === c).length
    return count ? [`${count} ${names[c].toLowerCase()} ${count === 1 ? 'peg' : 'pegs'}`] : []
  }).join(', ')
  return `${where}${occupants ? `, ${occupants}` : ''}${action}`
}

function rollBadge(area: Rect, rolls: number[], occupied: boolean): string {
  // Put two values along the long axis of a narrow track square.
  const vertical = area.w < area.h && rolls.length > 1
  const width = vertical || rolls.length === 1 ? 15 : 27
  const height = vertical ? 27 : 15
  const x = area.x + area.w / 2
  const y = area.y + (occupied ? area.h - height / 2 - 1 : area.h / 2)
  return `<g class="ludo-roll" transform="translate(${x} ${y})">
    <rect x="${-width / 2}" y="${-height / 2}" width="${width}" height="${height}" rx="5" fill="currentColor" stroke="${paper}"/>
    ${rolls.map((roll, i) => {
      const offset = rolls.length === 1 ? 0 : i * 12 - 6
      return `<text x="${vertical ? 0 : offset}" y="${4 + (vertical ? offset : 0)}" text-anchor="middle" fill="white">${roll}</text>`
    }).join('')}
  </g>`
}

function controls(groups: Peg[][], sources: Move[], selected: number | null, targets: Move[], turn: number): string {
  return rects.map((area, position) => {
    const outgoing = sources.filter(m => m.from === position)
    const incoming = targets.filter(m => m.to === position)
    const isSource = outgoing.length > 0
    const isSelected = selected === position
    const rolls = [...new Set(incoming.map(m => m.die))]
    const isTarget = rolls.length > 0
    const active = isSource || isSelected || isTarget
    // In doubles use the moving color, or the side's primary color for mixed or ambiguous moves.
    const moves = isSelected ? targets : isTarget ? incoming : outgoing
    const owners = new Set(moves.flatMap(m => m.colors))
    const color = owners.size === 1 ? moves[0].colors[0] : turn
    const attributes = active ? `role="button" tabindex="0" aria-label="${positionLabel(position, groups[position], isSelected ? ', selected source' : isTarget ? `, move here with ${rolls.join(' or ')}` : ', available source')}"` : 'aria-hidden="true"'
    const hit = position < 72 ? { x: area.x - 1, y: area.y - 1, w: area.w + 2, h: area.h + 2 } : area
    const focus = { x: area.x + 1, y: area.y + 1, w: area.w - 2, h: area.h - 2 }
    const radius = position >= 72 && position < 76 ? 10 : 3
    const state = isSelected ? 'selected' : isTarget ? 'target' : isSource ? 'source' : ''
    return `<g class="ludo-position ${active ? 'ludo-action' : ''}" data-position="${position}" color="${inks[color]}" ${attributes}>
      ${rect(hit, 0, 'fill="transparent" class="ludo-hit"')}
      ${state ? rect(focus, radius, `class="ludo-highlight ludo-${state}"`) : ''}
      ${isTarget ? rollBadge(area, rolls, groups[position].length > 0) : ''}
      ${active ? rect(focus, radius, 'class="ludo-focus"') : ''}
    </g>`
  }).join('')
}

const styles = `<style>
  .ludo-board .ludo-yard-name { font: 700 10px Georgia, serif; letter-spacing: 2px; text-transform: uppercase; }
  .ludo-board .ludo-number { fill: #263552; stroke: #fff9eb; stroke-width: 1.25; stroke-linejoin: round; paint-order: stroke; font: 700 6.7px system-ui, sans-serif; }
  .ludo-board .ludo-count { fill: #fff9eb; font: 700 6.4px system-ui, sans-serif; }
  .ludo-board .ludo-position { outline: none; }
  .ludo-board .ludo-action { cursor: pointer; }
  .ludo-board .ludo-hit { touch-action: manipulation; }
  .ludo-board .ludo-highlight, .ludo-board .ludo-focus, .ludo-board .ludo-roll { pointer-events: none; }
  .ludo-board .ludo-highlight { stroke-width: 1.8; }
  .ludo-board.legacy .ludo-highlight { filter: drop-shadow(0 0 .8px #fff) drop-shadow(0 0 .8px #fff); }
  .ludo-board .ludo-source { fill: currentColor; fill-opacity: .12; stroke: currentColor; }
  .ludo-board .ludo-target { fill: currentColor; fill-opacity: .17; stroke: currentColor; stroke-dasharray: 3 2; }
  .ludo-board .ludo-selected { fill: none; stroke: currentColor; stroke-width: 2.6; }
  .ludo-board .ludo-roll { font: 750 11px system-ui, sans-serif; }
  .ludo-board .ludo-focus { fill: none; stroke: currentColor; stroke-width: 1.6; opacity: 0; }
  @media (hover: hover) { .ludo-board .ludo-action:hover .ludo-focus { opacity: .65; } }
  .ludo-board .ludo-action:focus-visible .ludo-focus { opacity: 1; stroke: white; stroke-width: 2; filter: drop-shadow(0 0 .8px #12233e) drop-shadow(0 0 .8px #12233e); }
</style>`

function currentPlacements(state: BoardState): Map<string, Point> {
  // Sample mid-flight pegs so a move interrupted by another render does not snap.
  const positions = new Map<string, Point>(state.pegs)
  const inverse = state.flights.size ? state.svg.getCTM?.()?.inverse() : null
  if (inverse) state.flights.forEach(({ mark, animation }, key) => {
    if (animation.playState !== 'running') return
    const matrix = mark.getCTM()
    if (!matrix) return
    const local = inverse.multiply(matrix)
    positions.set(key, { x: local.e, y: local.f })
  })
  return positions
}

function fly(mark: SVGGraphicsElement, { points, duration, delay }: Path): Animation {
  const end = points[points.length - 1]
  const shift = (p: Point, lift = 0) => `translate(${p.x - end.x}px, ${p.y - end.y - lift}px)`
  const hops = points.length - 1
  if (hops === 1)
    return mark.animate([{ transform: shift(points[0]) }, { transform: shift(end) }],
      { duration, delay, fill: 'backwards', easing: 'cubic-bezier(.22,.75,.30,1)' })
  const frames = points.slice(0, -1).flatMap((p, i) => {
    const next = points[i + 1]
    const middle = { x: (p.x + next.x) / 2, y: (p.y + next.y) / 2 }
    // Lift, land, then rest on the square for the last part of the step.
    return [
      { offset: i / hops, transform: shift(p) },
      { offset: (i + .35) / hops, transform: shift(middle, 6) },
      { offset: (i + .7) / hops, transform: shift(next) },
    ]
  })
  return mark.animate([...frames, { offset: 1, transform: shift(end) }], { duration, delay, fill: 'backwards' })
}

function animatePieces(state: BoardState, previous: BoardState, positions: Map<string, Point>,
  trail: TrailStep[], slide: number): void {
  const paths: [string, SVGGraphicsElement, Path, number][] = []
  const captured: typeof paths = []
  let arrival = 0
  state.svg.querySelectorAll<SVGGraphicsElement>('[data-peg]').forEach(mark => {
    const key = mark.dataset.peg!
    const next = state.pegs.get(key)!
    const old = previous.pegs.get(key)
    const from = positions.get(key)
    if (!old || !from || typeof mark.animate !== 'function') return
    const flight = previous.flights.get(key)
    if (old.position === next.position && flight?.animation.playState === 'running') {
      // Redrawn mid-flight, say by another player's update: carry on along the same path.
      const points = [...flight.points.slice(0, -1), next]
      paths.push([key, mark, { points, duration: flight.duration, delay: flight.delay },
        Number(flight.animation.currentTime ?? 0)])
      return
    }
    if (Math.hypot(from.x - next.x, from.y - next.y) < .5) return
    const [color, index] = key.split('-').map(Number)
    const squares = old.position === next.position ? undefined
      : pathSince(trail, color, index, old.position, next.position)
    const points = [from, ...(squares?.slice(1, -1).map(p => waypoint(p, color, index)) ?? []), next]
    const hops = points.length - 1
    const duration = slide * (hops > 1
      ? Math.min(600, 100 * hops)
      : Math.min(410, 140 + Math.hypot(from.x - next.x, from.y - next.y)))
    const sentHome = old.position < 72 && next.position >= 72 && next.position < 76
    if (!sentHome) arrival = Math.max(arrival, duration)
    ;(sentHome ? captured : paths).push([key, mark, { points, duration, delay: 0 }, 0])
  })
  // A captured peg stays put until the capturing peg gets there.
  for (const [, , path] of captured) path.delay = arrival
  for (const [key, mark, path, elapsed] of [...paths, ...captured]) {
    const animation = fly(mark, path)
    animation.currentTime = elapsed
    state.flights.set(key, { mark, animation, ...path })
    const [color, index] = key.split('-').map(Number)
    const { position } = state.pegs.get(key)!
    const trailed = trail.some(step => step.path.at(-1) === position &&
      step.pegs[0].color === color && step.pegs[0].index === index)
    if (trailed) endDot(state, color, index, position, animation)
  }
}

export function renderBoard(
  host: HTMLElement, game: Game, sources: Move[], selected: number | null,
  targets: Move[], numbers: boolean, trail: TrailStep[], slide: number, onClick: (position: number) => void,
  theme: Theme = 'modern',
): void {
  const previous = boards.get(host)
  const id = previous?.id ?? `ludo-board-${++boardId}`
  const groups = groupByPosition(game)
  const pegs = placements(groups)
  const svg = host.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('class', `ludo-board ${theme}`)
  svg.setAttribute('style', 'display:block;width:100%;height:100%;user-select:none')
  svg.setAttribute('viewBox', '-5 -5 418 418')
  svg.setAttribute('role', 'group')
  svg.setAttribute('aria-label', 'Ludo board')
  svg.setAttribute('tabindex', '-1')
  svg.innerHTML = `${styles}${definitions(id)}
    <g aria-hidden="true" pointer-events="none">
      <rect x="-3.5" y="-1" width="415" height="413" rx="15" fill="${ink}" opacity=".21"/>
      <rect x="-3" y="-3" width="414" height="414" rx="14" fill="url(#${id}-paper)" stroke="${ink}" stroke-width="1.25"/>
      ${theme === 'invention' ? inventionBoard(id, game, rects) : theme === 'fantasy' ? fantasyBoard(id, game, rects) : theme === 'legacy' ? `<image href="${legacyBoard}" x="-.5" y="-.5" width="409" height="409"/>${legacyStars(game)}` : `<rect x="-2" y="-2" width="412" height="412" rx="13" fill="url(#${id}-print)"/>
      <rect x=".2" y=".2" width="407.6" height="407.6" rx="11" fill="none" stroke="${ink}" stroke-opacity=".28" stroke-width=".7"/>
      ${colors.map(c => yard(id, c)).join('')}${track(id, game)}${directions()}${finish()}`}
      ${numbers ? squareNumbers() : ''}${trailPaths(trail, theme === 'legacy')}<g class="ludo-ends"></g>${pieces(id, pegs, theme)}${captureMarks(trail, groups)}${counts(groups)}
    </g>
    ${controls(groups, sources, selected, targets, game.turn)}`

  const positionAt = (event: Event) => (event.target as Element | null)?.closest<SVGGElement>('g[data-position]')
  svg.addEventListener('click', event => {
    const position = positionAt(event)
    if (position) onClick(Number(position.dataset.position))
  })
  svg.addEventListener('keydown', event => {
    const position = positionAt(event)
    if (!position?.classList.contains('ludo-action') || (event.key !== 'Enter' && event.key !== ' ')) return
    event.preventDefault()
    if (!event.repeat) onClick(Number(position.dataset.position))
  })

  const active = host.ownerDocument.activeElement
  const hadFocus = previous?.svg.contains(active) ?? false
  const focused = hadFocus ? active?.getAttribute('data-position') : null
  const state: BoardState = { id, svg, pegs, flights: new Map() }
  const reduce = host.ownerDocument.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const from = previous && !reduce ? currentPlacements(previous) : null
  host.replaceChildren(svg)
  previous?.flights.forEach(flight => flight.animation.cancel())
  boards.set(host, state)
  if (from) animatePieces(state, previous!, from, trail, slide)
  if (hadFocus) {
    const nextFocus = (focused == null ? null : svg.querySelector<SVGGElement>(`.ludo-action[data-position="${focused}"]`))
      ?? svg.querySelector<SVGGElement>('.ludo-action') ?? svg
    nextFocus.focus({ preventScroll: true })
  }
}
