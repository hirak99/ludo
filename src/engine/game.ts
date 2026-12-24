import { legalMoves } from './moves'
import { colors, mate, over, seats, side, star } from './types'
import type { Config, Game, Move } from './types'

const EXTRA_SIX = 1
const EXTRA_CAPTURE = 2
const EXTRA_FINISH = 4
const EXTRA_NO_MOVE = 8
const FINISH = 76
const ABSENT = 255

export function newGame(config: Config): Game {
  const { rules, players } = config
  if (rules.doubles && (!rules.partner ||
      colors.some(c => Boolean(players[c]) !== Boolean(players[mate(config, c)])))) {
    throw new Error('Doubles requires a partner and both colors of each playing side')
  }
  const turn = seats(config)[0]
  if (turn === undefined) throw new Error('At least one player is required')

  const pegs = colors.map(color => colors.map(index => {
    const activeIndex = index - (4 - rules.totalPegs)
    if (!players[color] || activeIndex < 0) return ABSENT
    return activeIndex < rules.pegsOnStart ? 8 + 13 * color : 72 + color
  }))

  return {
    rules: { ...rules }, players: [...players], blunder: [...config.blunder],
    autoRoll: [...config.autoRoll], pegs, kills: [0, 0, 0, 0], turn, winners: [],
    dice: [], canRoll: true, sixes: 0, firstMove: true, lastRoll: 0,
  }
}

function randomInt(random: () => number, limit: number): number {
  const sample = random()
  if (!(sample >= 0 && sample < 1)) throw new Error('Random sample must be in [0, 1)')
  return Math.floor(sample * limit)
}

export function roll(g: Game, random = Math.random): Game {
  if (over(g) || !g.canRoll) throw new Error('Cannot roll now')

  const die = randomInt(random, 120) < g.rules.probOfSix ? 6 : randomInt(random, 5) + 1
  const canRoll = die === 6 && !!(g.rules.extraThrows & EXTRA_SIX)
  const sixes = canRoll ? g.sixes + 1 : 0
  if (sixes === 3 && g.rules.discard3Sixes) {
    // The third six is dropped with the preceding two; keep the pending throw.
    return { ...g, reroll: 'discard', dice: g.dice.slice(0, -2), canRoll, sixes: 0, lastRoll: die }
  }
  return { ...g, reroll: undefined, dice: [...g.dice, die], canRoll, sixes, lastRoll: die }
}

function nextTurn(g: Game): Game {
  const remaining = seats(g).filter(color => !g.winners.includes(color))
  const turn = remaining.find(color => color > g.turn) ?? remaining[0]
  if (turn === undefined) return { ...g, dice: [], canRoll: false, sixes: 0 }
  return { ...g, turn, dice: [], canRoll: true, sixes: 0, firstMove: true }
}

function sideColors(g: Game, color: number): number[] {
  return g.rules.doubles ? [color, mate(g, color)] : [color]
}

function finished(g: Game, color: number): boolean {
  return sideColors(g, color).every(c => g.pegs[c].every(position => position >= FINISH))
}

function registerWinner(g: Game, color: number): Game {
  const winner = side(g, color)
  if (g.winners.includes(winner)) return g
  const winners = [...g.winners]
  let index = winners.length
  if (g.rules.gameType === 2) {
    const promoted = (c: number) => sideColors(g, c)
      .reduce((count, member) => count + g.pegs[member].filter(position => position === FINISH).length, 0)
    const score = promoted(winner)
    // Highest promoted count first; only ties at zero favor later registration.
    while (index > 0) {
      const previous = promoted(winners[index - 1])
      if (!(score > previous || (score === 0 && previous === 0))) break
      index--
    }
  }
  winners.splice(index, 0, winner)
  return { ...g, winners }
}

function matches(a: Move, b: Move): boolean {
  if (a.from !== b.from || a.to !== b.to || a.die !== b.die || a.colors.length !== b.colors.length) return false
  return a.colors.every((color, index) => color === b.colors[index]) ||
    (a.colors.length === 2 && a.colors[0] === b.colors[1] && a.colors[1] === b.colors[0])
}

export function play(g: Game, move: Move): Game {
  if (over(g) || g.canRoll) throw new Error('Cannot play a move now')
  const chosen = legalMoves(g).find(candidate => matches(candidate, move))
  if (!chosen) throw new Error('Illegal move')

  const { from, to, die, colors: moving } = chosen
  const pegs = g.pegs.map(row => [...row])
  const dice = [...g.dice]
  dice.splice(dice.indexOf(die), 1)
  let next: Game = { ...g, pegs, dice, firstMove: false }

  // An unprotected landing captures exactly as many opposing pegs as move.
  if (to !== FINISH && !star(g, to)) {
    const occupants = colors.flatMap(color => pegs[color].flatMap((position, index) =>
      position === to ? [{ color, index }] : []))
    if (occupants.length === moving.length &&
        occupants.every(({ color }) => color !== g.turn && color !== mate(g, g.turn))) {
      for (const { color, index } of occupants) {
        pegs[color][index] = g.rules.gameType === 1 ? 72 + color : ABSENT
        if (g.rules.gameType === 2 && finished(next, color)) next = registerWinner(next, color)
      }
      const kills = [...g.kills]
      const captor = moving[0]
      kills[captor]++
      const partner = mate(g, captor)
      if (partner !== captor) kills[partner]++
      next = { ...next, kills, canRoll: !!(g.rules.extraThrows & EXTRA_CAPTURE) }
    }
  }

  for (const color of moving) pegs[color][pegs[color].indexOf(from)] = to
  if (to === FINISH && (g.rules.extraThrows & EXTRA_FINISH)) next = { ...next, canRoll: true }

  if (finished(next, g.turn)) return nextTurn(registerWinner(next, g.turn))
  return next.dice.length || next.canRoll ? next : nextTurn(next)
}

export function pass(g: Game): Game {
  if (over(g) || g.canRoll || legalMoves(g).length) throw new Error('Cannot pass now')
  if (g.firstMove && (g.rules.extraThrows & EXTRA_NO_MOVE)) {
    return { ...g, reroll: 'retry', dice: [], canRoll: true, sixes: 0 }
  }
  return nextTurn(g)
}
