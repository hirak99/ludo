import { describe, expect, it } from 'vitest'
import { chooseMove, legalMoves } from '../src/engine/moves'
import { defaults, type Game, type Move, type Rules } from '../src/engine/types'

function game(pegs: number[][], dice: number[], rules: Partial<Rules> = {}): Game {
  return {
    ...defaults,
    rules: { ...defaults.rules, killForHome: false, ...rules },
    pegs: Array.from({ length: 4 }, (_, c) => Array.from({ length: 4 }, (_, i) => pegs[c]?.[i] ?? 255)),
    dice, kills: [0, 0, 0, 0], turn: 0, winners: [], canRoll: false,
    sixes: 0, firstMove: true, lastRoll: 0,
  }
}

const move = (from: number, to: number, die: number, ...colors: number[]): Move => ({ from, to, die, colors })
const first = () => 0

describe('legalMoves', () => {
  it('launches one peg on six, dedupes sources and dice, and ignores canRoll', () => {
    const g = game([[72, 72, 76], [73]], [3, 6, 6, 0, 7, 2.5])
    g.canRoll = true
    expect(legalMoves(g)).toEqual([move(72, 8, 6, 0)])
    g.dice = [1, 2, 4]
    expect(legalMoves(g)).toEqual([])
  })

  it('blocks singles crossing an enemy team stack but permits landing, pairs and jumping', () => {
    const g = game([[50, 50], [51], [], [51]], [1, 2, 4], { partner: 2 })
    expect(legalMoves(g)).toEqual([
      move(50, 51, 1, 0), move(50, 51, 2, 0, 0), move(50, 0, 4, 0, 0),
    ])
    g.rules.jumpDouble = true
    expect(legalMoves(g)).toContainEqual(move(50, 0, 2, 0))
  })

  it('skips stacks on enabled stars and never blocks on teammates', () => {
    const g = game([[0], [3, 3]], [4])
    expect(legalMoves(g)).toEqual([move(0, 4, 4, 0)])
    g.rules.ignoreStars = 1
    expect(legalMoves(g)).toEqual([])
    g.rules.partner = 1
    expect(legalMoves(g)).toEqual([move(0, 4, 4, 0)])
  })

  it('offers a further lap and a lane entry, checking the junction for the latter', () => {
    const g = game([[4], [6, 6]], [3])
    expect(legalMoves(g)).toEqual([])
    g.pegs[1] = [7, 7, 255, 255]
    expect(legalMoves(g)).toEqual([move(4, 7, 3, 0), move(4, 52, 3, 0)])
  })

  it('requires a kill only for the last track peg, not the last peg outside the finish', () => {
    const g = game([[6, 72, 76], [73]], [6], { killForHome: true })
    expect(legalMoves(g)).toEqual([move(6, 12, 6, 0), move(72, 8, 6, 0)])
    g.kills[0] = 1
    expect(legalMoves(g)).toContainEqual(move(6, 76, 6, 0))
    g.kills[0] = 0
    g.pegs[0][2] = 8
    expect(legalMoves(g)).toContainEqual(move(6, 76, 6, 0))
  })

  it('waives capture when all opponents are permanently beyond reach', () => {
    const g = game([[6], [57, 76]], [6], { killForHome: true })
    expect(legalMoves(g)).toContainEqual(move(6, 76, 6, 0))
  })

  it('emits doubles singles, same-color pairs and mixed pairs, with color-specific lanes', () => {
    const g = game([[4, 4], [], [4, 4]], [6], { doubles: true, partner: 2 })
    expect(legalMoves(g)).toEqual([
      move(4, 10, 6, 0), move(4, 10, 6, 2), move(4, 55, 6, 0),
      move(4, 7, 6, 0, 0), move(4, 7, 6, 2, 2), move(4, 7, 6, 0, 2), move(4, 52, 6, 0, 0),
    ])
    g.pegs[0] = [30, 30, 255, 255]
    g.pegs[2] = [30, 74, 255, 255]
    const moves = legalMoves(g)
    expect(moves).toContainEqual(move(30, 65, 6, 2))
    expect(moves).toContainEqual(move(74, 34, 6, 2))
    expect(moves.filter(m => m.to >= 52)).toEqual([move(30, 65, 6, 2)])
    g.rules.killForHome = true
    expect(legalMoves(g)).toContainEqual(move(30, 65, 6, 2))
  })

  it('finishes exactly from both lanes, including a same-color pair', () => {
    const g = game([[56, 56], [], [66]], [1, 2, 3], { doubles: true, partner: 2 })
    expect(legalMoves(g)).toEqual([move(56, 76, 1, 0), move(56, 76, 2, 0, 0), move(66, 76, 1, 2)])
  })
})

describe('chooseMove', () => {
  it('prioritizes captures, and blunder admits lower-scoring alternatives', () => {
    const g = game([[10, 20], [12]], [2])
    const capture = move(10, 12, 2, 0)
    expect(chooseMove(g, 0, () => 0.99)).toEqual(capture)
    expect(chooseMove(g, 1_000_000, first)).toEqual(capture)
    expect(chooseMove(g, 1_000_000, () => 0.99)).toEqual(move(20, 22, 2, 0))
  })

  it('uses the supplied random function among equally scored hints', () => {
    const g = game([[10, 22]], [1])
    expect(chooseMove(g, 0, first)).toEqual(move(10, 11, 1, 0))
    expect(chooseMove(g, 0, () => 0.99)).toEqual(move(22, 23, 1, 0))
  })

  it('looks ahead to exact finish using another die, without modifying the game', () => {
    const g = game([[5]], [6], { totalPegs: 1 })
    expect(chooseMove(g, 0, first)).toEqual(move(5, 56, 6, 0))
    g.dice.push(1)
    const snapshot = structuredClone(g)
    expect(chooseMove(g, 0, first)).toEqual(move(5, 6, 1, 0))
    expect(g).toEqual(snapshot)
  })

  it('can use a second copy of the first die in lookahead', () => {
    const g = game([[1, 5]], [2])
    expect(chooseMove(g, 0, first)).toEqual(move(5, 52, 2, 0))
    g.dice.push(2)
    expect(chooseMove(g, 0, first)).toEqual(move(1, 3, 2, 0))
    expect(chooseMove(g, 0, () => 0.99)).toEqual(move(5, 52, 2, 0))
  })

  it('keeps long hands bounded without changing the choice when only multiplicity grows', () => {
    const g = game([[8, 8, 15, 72], [20, 21], [8, 15, 34, 74], [47]],
      [1, 2, 3, 4, 5, 6, 6], { doubles: true, partner: 2 })
    const expected = chooseMove(g, 0, first)
    expect(legalMoves(g)).toContainEqual(expected)
    g.dice.push(...Array<number>(20_000).fill(6))
    expect(chooseMove(g, 0, first)).toEqual(expected)
  })
})
