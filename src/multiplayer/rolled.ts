import type { Game } from '../engine/types'

// A roll leaves the turn where it is, but changes what is in hand or how it got there.
const thrown = (g: Game) => JSON.stringify([g.dice, g.sixes, g.reroll, g.canRoll])

/** Whether the step between two successive positions was a roll. */
export function rolled(before: Game, after: Game): boolean {
  return before.canRoll && after.turn === before.turn && thrown(after) !== thrown(before)
}
