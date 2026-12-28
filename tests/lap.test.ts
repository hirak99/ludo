import { expect, it } from 'vitest'
import { newGame } from '../src/engine/game'
import { legalMoves, skipsLane } from '../src/engine/moves'
import { defaults } from '../src/engine/types'

it('flags another lap only when the same roll could enter the home lane', () => {
  const game = newGame({ ...defaults, players: [1, 0, 1, 0] })
  game.pegs[0] = [4, 20, 72, 72]
  Object.assign(game, { turn: 0, dice: [4], canRoll: false })
  const options = legalMoves(game)
  expect(options.filter((m) => skipsLane(m, options))).toEqual([expect.objectContaining({ from: 4, to: 8 })])

  // Without the capture this rule asks for, the lane is closed and there is nothing to confirm.
  game.rules = { ...game.rules, killForHome: true }
  game.pegs[0] = [4, 72, 72, 72]
  const forced = legalMoves(game)
  expect(forced.map((m) => m.to)).toEqual([8])
  expect(skipsLane(forced[0], forced)).toBe(false)
})
