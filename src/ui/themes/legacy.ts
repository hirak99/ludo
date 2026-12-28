// The artwork of the original Windows game, enlarged without smoothing.
import { star, type Game } from '../../engine/types'
import boardArt from './legacy-art/board.png'
import dice from './legacy-art/dice.png'
import red from './legacy-art/red.png'
import green from './legacy-art/green.png'
import yellow from './legacy-art/yellow.png'
import blue from './legacy-art/blue.png'
import { rect } from './shared'
import type { BoardTheme, Rect } from './types'

const fills = ['#f00', '#008000', '#ff0', '#00f']
const pegs = [red, green, yellow, blue]

// The old board paints every star, so fade the ones the rules have switched off.
function fadedStars(game: Game, rects: Rect[]): string {
  return rects.slice(0, 52).map((area, position) => {
    const start = position % 13 === 8
    if ((!start && position % 13 !== 3) || star(game, position)) return ''
    return rect(area, 0, `fill="${start ? fills[Math.floor(position / 13)] : '#fff'}" opacity=".7"`)
  }).join('')
}

export const legacy: BoardTheme = {
  label: 'Legacy · 1999',
  board: ({ game, rects }) =>
    `<image href="${boardArt}" x="-.5" y="-.5" width="409" height="409"/>${fadedStars(game, rects)}`,
  // The 23-pixel artwork has a clear row and column at the top left, so its centre is at 12/23.
  peg: (color, r) => {
    const size = r * 2.2
    const offset = (-size * 12) / 23
    return `<image href="${pegs[color]}" x="${offset}" y="${offset}" width="${size}" height="${size}"/>`
  },
  halo: true,
  // As in the original: the faces change, and the die stays put.
  hold: { spin: false, jitter: 0, tilt: 0, stepMs: 90 },
  style: {
    '--die-face': 'transparent',
    '--die-shadow': 'none',
    '--pip-visibility': 'hidden',
    '--face-display': 'block',
    '--face-image': `url("${dice}")`,
  },
}
