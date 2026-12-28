import { expect, it } from 'vitest'
import { newGame, play } from '../src/engine/game'
import { pathSince, route, traceMove } from '../src/engine/trail'
import { defaults, type Game, type Move, type Rules } from '../src/engine/types'

function trace(pegs: number[][], move: Move, rules: Partial<Rules> = {}) {
  const game: Game = {
    ...newGame({ ...defaults, players: [1, 2, 2, 2], rules: { ...defaults.rules, ...rules } }),
    pegs, canRoll: false, dice: [move.die], turn: move.colors[0],
  }
  return traceMove(game, play(game, move), move)
}
const home = [[72, 72, 72, 72], [73, 73, 73, 73], [74, 74, 74, 74], [75, 75, 75, 75]]
const withPegs = (rows: Record<number, number[]>) => home.map((row, c) => rows[c] ?? row)

it('routes around the track, into lanes and home', () => {
  expect(route(50, 2, 3)).toEqual([50, 51, 0, 1, 2])
  expect(route(5, 53, 0)).toEqual([5, 6, 52, 53])
  expect(route(5, 8, 0)).toEqual([5, 6, 7, 8])
  expect(route(70, 76, 3)).toEqual([70, 71, 76])
  expect(route(45, 76, 3)).toEqual([45, 67, 68, 69, 70, 71, 76])
  expect(route(74, 34, 2)).toEqual([74, 34])
})
it('traces a peg leaving the yard', () => {
  const step = trace(home, { from: 73, to: 21, die: 6, colors: [1] })
  expect(step).toEqual({ pegs: [{ color: 1, index: 0 }], path: [73, 21], captured: [] })
})
it('traces a capture by color', () => {
  const step = trace(withPegs({ 0: [72, 72, 72, 41], 2: [74, 74, 74, 36] }), { from: 36, to: 41, die: 5, colors: [2] })
  expect(step.pegs).toEqual([{ color: 2, index: 3 }])
  expect(step.captured).toEqual([0])
  expect(step.path).toEqual([36, 37, 38, 39, 40, 41])
})
it('traces a pair capturing a pair, including in Elimination', () => {
  const pegs = withPegs({ 0: [72, 72, 24, 24], 1: [73, 73, 22, 22] })
  for (const gameType of [1, 2]) {
    const step = trace(pegs, { from: 22, to: 24, die: 4, colors: [1, 1] }, { gameType })
    expect(step.pegs).toEqual([{ color: 1, index: 2 }, { color: 1, index: 3 }])
    expect(step.captured).toEqual([0, 0])
    expect(step.path).toEqual([22, 23, 24])
  }
})
it('finds the squares a peg crossed since it was last drawn', () => {
  const peg = [{ color: 0, index: 0 }]
  const trail = [
    { pegs: peg, path: [3, 4, 5], captured: [] },
    { pegs: peg, path: [5, 6, 52], captured: [] },
  ]
  expect(pathSince(trail, 0, 0, 5, 52)).toEqual([5, 6, 52])
  expect(pathSince(trail, 0, 0, 3, 52)).toEqual([3, 4, 5, 6, 52])
  // Undo and loading move pegs in ways the trail does not describe.
  expect(pathSince(trail, 0, 0, 52, 3)).toBeUndefined()
  expect(pathSince([], 0, 0, 3, 5)).toBeUndefined()
  expect(pathSince(trail, 0, 1, 3, 52)).toBeUndefined()
})
