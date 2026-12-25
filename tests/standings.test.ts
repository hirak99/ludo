import { expect, it } from 'vitest'
import { newGame, play } from '../src/engine/game'
import { parseSave } from '../src/engine/persistence'
import { defaults, over, standings } from '../src/engine/types'

const fourSeats = { ...defaults, players: [1, 2, 2, 2] }

it('shows settled Classic places without finishing the last player', () => {
  const g = newGame(fourSeats)
  g.winners = [2, 0]
  g.pegs[2].fill(76)
  g.pegs[0].fill(76)
  g.turn = 3
  g.pegs[3] = [76, 76, 76, 71]
  g.dice = [1]
  g.canRoll = false
  expect(standings(g)).toBeNull()
  const next = play(g, { from: 71, to: 76, die: 1, colors: [3] })
  expect(standings(next)).toEqual([2, 0, 3, 1])
  expect(next.winners).toEqual([2, 0, 3])
  expect(over(next)).toBe(false)
  expect(next.pegs[1]).toEqual(g.pegs[1])
  expect(next.turn).toBe(1)
})

it('remembers Continue across a save and shows the podium again on completion', () => {
  const game = newGame({ ...defaults, players: [1, 0, 1, 0] })
  game.winners = [2]
  game.pegs[2].fill(76)
  game.pegs[0] = [76, 76, 76, 56]
  game.canRoll = false
  game.dice = [1]
  expect(standings(game)).toEqual([2, 0])
  const saved = new TextEncoder().encode(JSON.stringify({ ...game, continued: true }))
  const restored = parseSave(saved)
  expect(standings(restored)).toBeNull()
  const end = play(restored, { from: 56, to: 76, die: 1, colors: [0] })
  expect(over(end)).toBe(true)
  expect(standings(end)).toEqual([2, 0])
  expect(standings(newGame(end))).toBeNull()
})

it('counts doubles sides, not individual colors', () => {
  const game = newGame({ ...fourSeats, rules: { ...defaults.rules, doubles: true, partner: 1 } })
  expect(standings({ ...game, winners: [0], turn: 2 })).toEqual([0, 2])
})

it('waits for the last Elimination score', () => {
  const game = newGame({ ...fourSeats, rules: { ...defaults.rules, gameType: 2 } })
  expect(standings({ ...game, winners: [2, 1, 3] })).toBeNull()
  expect(standings({ ...game, winners: [0, 2, 1, 3] })).toEqual([0, 2, 1, 3])
})
