import { expect, test } from 'vitest'
import { defaults, over, seats } from '../src/engine/types'
import { newGame, pass, play, roll } from '../src/engine/game'
import { chooseMove, legalMoves } from '../src/engine/moves'
import { validateGame } from '../src/engine/persistence'

// Play to the final ranking, not merely the first winner. Cycle through all
// three partner arrangements and exercise both capture policies.
for (const gameType of [1, 2]) {
  for (const partner of [0, 1, 2, 3]) {
    test(`complete game: type ${gameType}, partner ${partner}`, () => {
      let seed = 42 + partner + gameType * 4
      function random() {
        seed = (1664525 * seed + 1013904223) >>> 0
        return seed / 2 ** 32
      }
      const rules = { ...defaults.rules, gameType, partner, doubles: partner !== 0 }
      let game = newGame({ ...defaults, rules, players: [2, 2, 2, 2] })
      for (let i = 0; i < 5000 && !over(game); ++i) {
        if (game.canRoll) game = roll(game, random)
        else if (!legalMoves(game).length) game = pass(game)
        else game = play(game, chooseMove(game, 0, random))
        validateGame(game)
      }
      expect([...game.winners].sort()).toEqual(seats(game))
    }, 15000)
  }
}
