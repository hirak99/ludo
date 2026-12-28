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
  // The light rim keeps a peg visible on the old board's solid squares of its own color.
  peg: (color, r) => `<circle r="${r * 1.12}" fill="#fff"/>
    <image href="${pegs[color]}" x="${-r * 1.02}" y="${-r * 1.02}" width="${r * 2.04}" height="${r * 2.04}"/>`,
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
