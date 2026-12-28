import type { Theme } from '../../engine/types'
import { fantasy } from './fantasy'
import { invention } from './invention'
import { legacy } from './legacy'
import { modern } from './modern'
import type { BoardTheme, StyleName } from './types'

export const boardThemes: Record<Theme, BoardTheme> = { modern, legacy, fantasy, invention }

let applied: string[] = []

/** Restyles the dice and the page for a theme. */
export function applyStyle(theme: Theme): void {
  const root = document.documentElement.style
  for (const name of applied) root.removeProperty(name)
  applied = Object.keys(boardThemes[theme].style)
  for (const name of applied) root.setProperty(name, boardThemes[theme].style[name as StyleName]!)
}
