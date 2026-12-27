import type { Game, Move } from './types'

export interface PegId {
  color: number
  index: number
}
export interface TrailStep {
  pegs: PegId[] // the one or two pegs that moved
  path: number[] // every position from the source to the destination
  captured: number[] // color of each captured peg
}

/** List the positions a peg of this color passes through, including both ends. */
export function route(from: number, to: number, color: number): number[] {
  const path = [from]
  if (from >= 72) return [from, to] // The yard opens straight onto the start.
  const gate = 6 + 13 * color
  const lane = 52 + 5 * color
  for (let p = from; p !== to; path.push(p)) {
    if (p >= 52) p = p === lane + 4 ? 76 : p + 1
    else p = p === gate && to >= 52 ? lane : (p + 1) % 52
  }
  return path
}

/** Describe a move by comparing the pegs before and after it. */
export function traceMove(before: Game, after: Game, move: Move): TrailStep {
  const pegs: PegId[] = []
  const captured: number[] = []
  before.pegs.forEach((row, color) =>
    row.forEach((old, index) => {
      const now = after.pegs[color][index]
      if (old === now) return
      if (old === move.from && now === move.to) pegs.push({ color, index })
      else if (old === move.to) captured.push(color)
    }),
  )
  return { pegs, path: route(move.from, move.to, move.colors[0]), captured }
}
