import type { Game } from '../../engine/types'

export interface Rect { x: number; y: number; w: number; h: number }

export interface BoardContext {
  // Prefix for gradient and pattern ids, unique to each board on the page.
  id: string
  game: Game
  // Where each position is drawn, on a 408-unit board.
  rects: Rect[]
}

// CSS variables read by style.css for the dice and the page behind the board.
export type StyleName =
  | '--die-face' | '--die-hover' | '--die-shadow' | '--face-display' | '--face-image'
  | '--die-edge' | '--die-filter' | '--die-glow' | '--mini-padding' | '--mini-shadow'
  | '--pip' | '--pip-six' | '--pip-radius' | '--pip-shadow' | '--pip-shadow-mini' | '--pip-visibility'
  | '--page'

export interface BoardTheme {
  label: string
  // Everything under the pegs.
  board(context: BoardContext): string
  // One peg, centered on the origin.
  peg(color: number, radius: number, id: string): string
  // Outline trails and highlights in white, to stay visible on solid colours.
  halo: boolean
  // How the die moves while held: whether it turns, how far it wanders (px),
  // how widely it rocks (degrees) and how often it moves (ms).
  // Only a die that turns also tumbles when it lands.
  hold: { spin: boolean; jitter: number; tilt: number; stepMs: number }
  style: Partial<Record<StyleName, string>>
}
