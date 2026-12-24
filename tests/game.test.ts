import { expect, test } from 'vitest'
import { newGame, pass, play, roll } from '../src/engine/game'
import { validateGame } from '../src/engine/persistence'
import { defaults, over } from '../src/engine/types'
import type { Rules } from '../src/engine/types'

function setup(rules: Partial<Rules> = {}, players = [1, 2, 0, 0]) {
  return newGame({ ...defaults, players, rules: { ...defaults.rules, ...rules } })
}

test('starts on the first assigned color with the original peg layout', () => {
  const g = setup({ totalPegs: 3, pegsOnStart: 2 }, [0, 1, 0, 2])
  expect(g).toMatchObject({ turn: 1, canRoll: true, firstMove: true, dice: [], lastRoll: 0 })
  expect(g.pegs).toEqual([
    [255, 255, 255, 255], [255, 21, 21, 73],
    [255, 255, 255, 255], [255, 47, 47, 75],
  ])
  expect(() => setup({}, [0, 0, 0, 0])).toThrow()
})

test('three consecutive sixes discard the run, not the turn or older dice', () => {
  const g = { ...setup(), dice: [4] }
  const first = roll(g, () => 0)
  const discarded = roll(roll(first, () => 0), () => 0)
  expect(first).toMatchObject({ dice: [4, 6], sixes: 1, canRoll: true, lastRoll: 6 })
  expect(discarded).toMatchObject({ dice: [4], sixes: 0, canRoll: true, turn: 0, lastRoll: 6 })
  const samples = [20 / 120, 0.45]
  expect(roll(discarded, () => samples.shift()!)).toMatchObject({ dice: [4, 3], canRoll: false, lastRoll: 3 })
  expect(g.dice).toEqual([4])
  expect(roll(setup({ extraThrows: 0 }), () => 0)).toMatchObject({ dice: [6], sixes: 0, canRoll: false })
})

test('empty-hand bonus rolls survive a save and clear on the next throw', () => {
  const six = () => 0
  const discarded = roll(roll(roll(setup(), six), six), six)
  const retry = pass({ ...setup({ extraThrows: 8 }), dice: [2], canRoll: false, lastRoll: 2 })
  expect(validateGame(discarded)).toMatchObject({ dice: [], reroll: 'discard' })
  expect(validateGame(retry)).toMatchObject({ dice: [], reroll: 'retry' })
  for (const game of [discarded, retry]) expect(roll(game, () => .5).reroll).toBeUndefined()
})

test('validates action phase and move, then consumes only one equal die', () => {
  const start = setup()
  const move = { from: 72, to: 8, die: 6, colors: [0] }
  expect(() => play(start, move)).toThrow()
  expect(() => pass(start)).toThrow()
  const ready = { ...start, dice: [6, 6, 2], canRoll: false }
  expect(() => roll(ready)).toThrow()
  expect(() => pass(ready)).toThrow()
  expect(() => play(ready, { ...move, to: 7 })).toThrow()
  const next = play(ready, move)
  expect(next).toMatchObject({ dice: [6, 2], firstMove: false, canRoll: false, turn: 0 })
  expect(next.pegs[0]).toEqual([8, 72, 72, 72])
  expect(ready.pegs[0]).toEqual([72, 72, 72, 72])
  expect(ready.dice).toEqual([6, 6, 2])
})

test('no-move bonus repeats the first throw, but not after a move', () => {
  const g = { ...setup({ extraThrows: 8 }), dice: [2], canRoll: false, lastRoll: 2 }
  expect(pass(g)).toMatchObject({ turn: 0, dice: [], canRoll: true, firstMove: true, lastRoll: 2 })
  expect(pass({ ...g, firstMove: false })).toMatchObject({ turn: 1, dice: [], canRoll: true, firstMove: true })
  expect(pass({ ...g, rules: { ...g.rules, extraThrows: 0 } }).turn).toBe(1)
})

test('mixed doubles capture a pair, share kill credit, and keep unspent dice', () => {
  const g = {
    ...setup({ partner: 2, doubles: true, extraThrows: 2 }, [1, 2, 1, 2]),
    pegs: [[9, 72, 72, 72], [10, 73, 73, 73], [9, 74, 74, 74], [10, 75, 75, 75]],
    dice: [2, 5], canRoll: false,
  }
  const next = play(g, { from: 9, to: 10, die: 2, colors: [2, 0] })
  expect(next).toMatchObject({ kills: [1, 0, 1, 0], dice: [5], canRoll: true, turn: 0 })
  expect(next.pegs.map(row => row[0])).toEqual([10, 73, 10, 75])
  expect(g.pegs.map(row => row[0])).toEqual([9, 10, 9, 10])
})

test.each([
  { name: 'a star is safe', from: 7, to: 8, partner: 0, targets: [8], captured: false },
  { name: 'a partner is safe', from: 9, to: 10, partner: 1, targets: [10], captured: false },
  { name: 'an unmatched stack is safe', from: 9, to: 10, partner: 0, targets: [10, 10], captured: false },
  { name: 'a single opponent is captured', from: 9, to: 10, partner: 0, targets: [10], captured: true },
])('$name', ({ from, to, partner, targets, captured }) => {
  const g = {
    ...setup({ partner, extraThrows: 2 }),
    pegs: [[from, 72, 72, 72], [...targets, ...Array(4 - targets.length).fill(73)],
      [255, 255, 255, 255], [255, 255, 255, 255]],
    dice: [1], canRoll: false,
  }
  const next = play(g, { from, to, die: 1, colors: [0] })
  expect(next.pegs[1].slice(0, targets.length)).toEqual(captured ? [73] : targets)
  expect(next.kills[0]).toBe(Number(captured))
  expect(next.turn).toBe(captured ? 0 : 1)
})

test('a finish bonus keeps the hand, but winning discards it and skips finished players', () => {
  const g = {
    ...setup({ extraThrows: 4 }, [1, 2, 0, 2]),
    pegs: [[56, 56, 76, 76], [61, 76, 76, 76], [255, 255, 255, 255], [71, 76, 76, 76]],
    dice: [1, 1], canRoll: false,
  }
  const move = { from: 56, to: 76, die: 1, colors: [0] }
  const bonus = play(g, move)
  expect(bonus).toMatchObject({ turn: 0, canRoll: true, dice: [1], winners: [] })
  const redWon = play({ ...bonus, canRoll: false, dice: [1, 5] }, move)
  expect(redWon).toMatchObject({ turn: 1, canRoll: true, dice: [], winners: [0], players: g.players })
  const greenWon = play({ ...redWon, canRoll: false, dice: [1] }, { ...move, from: 61, colors: [1] })
  expect(greenWon).toMatchObject({ turn: 3, winners: [0, 1] })
  const blueRoll = { ...greenWon, canRoll: false, dice: [1] }
  const done = play(blueRoll, { ...move, from: 71, colors: [3] })
  expect(over(done)).toBe(true)
  expect(done).toMatchObject({ canRoll: false, dice: [], winners: [0, 1, 3], players: g.players })
  expect(() => roll(done)).toThrow()
  expect(() => play(done, move)).toThrow()
  expect(() => pass(done)).toThrow()
})

test('doubles require both colors to finish and register the lower color', () => {
  const g = {
    ...setup({ partner: 1, doubles: true, extraThrows: 0 }, [1, 1, 2, 2]),
    pegs: [[56, 76, 76, 76], [61, 76, 76, 76], [74, 74, 74, 74], [75, 75, 75, 75]],
    dice: [1, 1], canRoll: false,
  }
  const first = play(g, { from: 56, to: 76, die: 1, colors: [0] })
  expect(first).toMatchObject({ turn: 0, winners: [] })
  const won = play(first, { from: 61, to: 76, die: 1, colors: [1] })
  expect(won).toMatchObject({ turn: 2, winners: [0], players: g.players })
  // With no legal moves, the remaining side wraps to its own next turn.
  expect(pass({ ...won, dice: [1], canRoll: false }).turn).toBe(2)
})

test('elimination removes pegs and ranks promoted counts, favoring later zeroes', () => {
  const g = {
    ...setup({ gameType: 2, extraThrows: 2 }, [1, 2, 2, 2]),
    pegs: [[9, 72, 72, 72], [10, 255, 255, 255], [11, 76, 255, 255], [12, 255, 255, 255]],
    dice: [1, 1, 1], canRoll: false,
  }
  const capture = (state: typeof g, from: number) => play({ ...state, canRoll: false }, { from, to: from + 1, die: 1, colors: [0] })
  const first = capture(g, 9)
  expect(first.winners).toEqual([1])
  expect(first.pegs[1]).toEqual([255, 255, 255, 255])
  const second = capture(first, 10)
  expect(second.winners).toEqual([2, 1])
  const third = capture(second, 11)
  expect(third.winners).toEqual([2, 3, 1])
  expect(third.players).toEqual(g.players)
})

test('doubles elimination registers the side only after both colors are done', () => {
  const g = {
    ...setup({ gameType: 2, partner: 3, doubles: true, extraThrows: 0 }, [1, 2, 2, 1]),
    pegs: [[9, 72, 72, 72], [10, 255, 255, 255], [11, 76, 255, 255], [75, 75, 75, 75]],
    dice: [1, 1], canRoll: false,
  }
  const first = play(g, { from: 9, to: 10, die: 1, colors: [0] })
  expect(first.winners).toEqual([])
  expect(first.pegs[1]).toEqual([255, 255, 255, 255])
  const second = play(first, { from: 10, to: 11, die: 1, colors: [0] })
  expect(second).toMatchObject({ turn: 0, winners: [1], players: g.players })
  expect(second.pegs[2]).toEqual([255, 76, 255, 255])
})
