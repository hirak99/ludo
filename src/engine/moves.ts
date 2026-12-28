import { colors, mate, seats, star, type Game, type Move } from './types'

const TRACK = 52
const YARD = 72
const FINISH = 76
const RANGE = 25
const MAX_AI_EVALUATIONS = 5_000
const div = (n: number, d: number) => Math.trunc(n / d)
const bit = (die: number) => 1 << (die - 1)

function diceInHand(g: Game) {
  const faces: number[] = []
  let all = 0
  let repeated = 0
  for (const die of g.dice) {
    if (!Number.isInteger(die) || die < 1 || die > 6) continue
    const flag = bit(die)
    if (all & flag) repeated |= flag
    else faces.push(die)
    all |= flag
    if (repeated === 0b111111) break
  }
  return { faces, all, repeated }
}

class Board {
  readonly moving: number[]
  readonly pegs: number[][]
  readonly cells = Array.from({ length: FINISH + 1 }, () => [0, 0, 0, 0])
  readonly outside = [0, 0, 0, 0]
  readonly passed = [0, 0, 0, 0]

  constructor(readonly g: Game) {
    this.moving = colors.filter(c => c === g.turn || (g.rules.doubles && c === mate(g, g.turn)))
    this.pegs = g.pegs.map(row => [...row])
    for (const c of colors) {
      for (const p of this.pegs[c]) this.adjust(p, c, 1)
    }
  }

  private adjust(p: number, c: number, delta: number) {
    if (!this.cells[p]) return // Absent peg.
    this.cells[p][c] += delta
    if (p < TRACK) this.outside[c] += delta
    else if (p < YARD || p === FINISH) this.passed[c] += delta
  }

  sameTeam(a: number, b: number) {
    return a === b || mate(this.g, a) === b
  }

  teamCount(p: number, c: number) {
    const t = mate(this.g, c)
    return this.cells[p][c] + (t !== c ? this.cells[p][t] : 0)
  }

  teamPassed(c: number) {
    const t = mate(this.g, c)
    return this.passed[c] + (t !== c ? this.passed[t] : 0)
  }

  doublesOutside(c: number) {
    const t = mate(this.g, c)
    return this.outside[c] + (this.g.rules.doubles && t !== c ? this.outside[t] : 0)
  }

  blocked(from: number, steps: number) {
    if (this.g.rules.jumpDouble) return false
    for (let i = 1; i <= steps; i++) {
      const pos = (from + i) % TRACK
      if (!star(this.g, pos) && colors.some(c => !this.sameTeam(c, this.g.turn) && this.teamCount(pos, c) > 1)) {
        return true
      }
    }
    return false
  }

  moves(faces: number[], mask: number, size?: number): Move[] {
    const moves: Move[] = []
    const seen = new Set<number>()
    for (const c of this.moving) {
      for (const from of this.pegs[c]) {
        if (from < 0 || from >= FINISH || seen.has(from)) continue
        seen.add(from)
        for (const die of faces) {
          if (!(bit(die) & mask)) continue
          if (size !== 2) this.movesFrom(moves, from, die, 1)
          if (size !== 1 && die % 2 === 0) this.movesFrom(moves, from, die, 2)
        }
      }
    }
    return moves
  }

  private movesFrom(moves: Move[], from: number, die: number, size: number) {
    const put = (to: number, c: number, other = c) => {
      moves.push({ from, to, die, colors: size === 1 ? [c] : [c, other] })
    }
    const counts = this.cells[from]
    if (!counts) return
    const owners = this.moving.filter(c => counts[c] >= size)
    if (from >= YARD) {
      const c = from - YARD
      if (size === 1 && die === 6 && owners.includes(c)) put(8 + 13 * c, c)
      return
    }

    const steps = die / size
    if (from >= TRACK) {
      const c = div(from - TRACK, 5)
      const end = 57 + 5 * c
      if (owners.includes(c) && from + steps <= end) put(from + steps === end ? FINISH : from + steps, c)
      return
    }

    const to = (from + steps) % TRACK
    // Only intervening doubles block a single: an unmatched landing is legal
    // and doesn't capture. Pairs can jump and travel half the die value.
    if (size === 2 || !this.blocked(from, steps - 1)) {
      for (const c of owners) put(to, c)
      const [a, b] = this.moving
      if (size === 2 && b !== undefined && counts[a] && counts[b]) put(to, a, b)
    }
    for (const c of owners) {
      const gate = 6 + 13 * c
      if (from > gate || to <= gate) continue
      if (size === 1 && this.blocked(from, gate - from)) continue
      // Once every opponent is permanently off the track a first capture
      // is impossible. Do not send the last player around forever.
      if (this.g.rules.killForHome && this.doublesOutside(c) === 1 && !this.g.kills[c] &&
          colors.some(enemy => !this.sameTeam(c, enemy) &&
            this.pegs[enemy].some(p => p < TRACK || p === YARD + enemy))) continue
      const laneStep = to - gate
      if (laneStep <= 6) put(laneStep === 6 ? FINISH : 51 + 5 * c + laneStep, c)
    }
  }

  // Legacy lookahead relocates only the mover(s), without executing captures,
  // updating kills or rolling bonus dice. Never modify the caller's pegs.
  relocate(move: Move): () => void {
    const first = this.pegs[move.colors[0]].indexOf(move.from)
    const slots = move.colors.map((c, i) => i === 0
      ? first
      : this.pegs[c].indexOf(move.from, c === move.colors[0] ? first + 1 : 0))
    const set = (from: number, to: number) => {
      for (const [i, c] of move.colors.entries()) {
        this.pegs[c][slots[i]] = to
        this.adjust(from, c, -1)
        this.adjust(to, c, 1)
      }
    }
    set(move.from, move.to)
    return () => set(move.to, move.from)
  }
}

export function legalMoves(g: Game): Move[] {
  const { faces, all } = diceInHand(g)
  return new Board(g).moves(faces, all)
}

function distance(p: number, c: number) {
  return (p + TRACK - 8 - 13 * c) % TRACK
}

function divisors(probOfSix: number, sign: number) {
  const factor = probOfSix > 0 ? div(9000, probOfSix) - 100 : 10000
  return Array.from({ length: 5 }, (_, n) => {
    let d = sign
    // Match the 32-bit arithmetic of the original Windows build.
    for (let i = 0; i < n; i++) d = Math.imul(d, factor)
    for (let i = 0; i < n; i++) d = div(d + 25, 100) + sign
    return d || sign
  })
}

class Evaluator {
  private readonly remaining: number
  private readonly teamScale: number
  private readonly forwardDiv: number[]
  private readonly behindDiv: number[]

  constructor(private readonly board: Board) {
    const g = board.g
    this.remaining = seats(g).length - g.winners.length
    this.teamScale = g.rules.doubles ? 2 : 1
    this.forwardDiv = divisors(g.rules.probOfSix, 1)
    this.behindDiv = divisors(g.rules.probOfSix, -1)
  }

  // GetPosAdvantage: score the chase in both directions, plus stars and stacks.
  private position(p: number, c: number, size: number, arrival: boolean): number {
    if (p >= TRACK) return 0
    const b = this.board
    const { gameType, doubles, jumpDouble } = b.g.rules
    const safe = star(b.g, p)
    const dist = distance(p, c)
    const passed = b.teamPassed(c)
    const ownCount = b.teamCount(p, c)
    let advantage = 0
    for (let i = -RANGE; i <= RANGE; i++) {
      const q = (p + TRACK + i) % TRACK
      if (i < 0 && !arrival && q % 13 === 8) {
        const owner = div(q, 13)
        if (!b.sameTeam(owner, c) && b.cells[YARD + owner][owner]) {
          advantage -= Math.max(0, 3 + div(i, 2))
        }
      }
      const cell = b.cells[q]
      const foes = cell[0] + cell[1] + cell[2] + cell[3] - b.teamCount(q, c)
      if (!foes) continue
      const first = cell.findIndex(n => n > 0)
      let increment = 0
      if (i < 0) {
        const d = this.behindDiv[div(-i - 1, 6)]
        const mult = safe ? foes : b.cells[p][c] + (arrival ? size : 0)
        increment = div(15 * mult * (dist + 15 + mult * (RANGE + i)), d)
          + div(div(passed * 30, this.teamScale), d)
        if (safe) {
          increment = div(-increment * 2, 5)
          for (const other of colors) {
            if (cell[other] && !b.sameTeam(other, c)) {
              increment += cell[other] * div(div(b.teamPassed(other) * 30, this.teamScale), d)
            }
          }
        } else if (mult >= 2) {
          const chased = doubles ? foes >= 2 : colors.some(other => !b.sameTeam(c, other) && cell[other] >= 2)
          if (!chased) {
            if (size === 1) {
              if (arrival && b.doublesOutside(c) > 2) increment = div(-increment * 2, 5)
              else if (!arrival && mult === 2) increment *= -3
            } else if (!arrival && !jumpDouble) {
              increment -= div(increment * (b.doublesOutside(c) - 2) * 3, 5)
            }
          } else if (size === 2 && arrival) increment = div(increment, 2)
        }
        if (foes === 1 && i > -3 && b.doublesOutside(first) === 1) increment += 100 + div(distance(q, first), gameType)
      } else {
        const d = this.forwardDiv[div(i + 3, 6)]
        for (const other of colors) {
          if (!cell[other] || b.sameTeam(other, c)) continue
          let priority = distance(q, other)
          if (i > 0 && priority === 50) priority = 32
          const otherPassed = b.teamPassed(other)
          if (this.remaining === 2 && otherPassed > passed) priority = div(priority * (otherPassed + 5), passed + 5)
          increment += cell[other] * (div(15 * (div(priority, gameType) + 15 + foes * (RANGE - i)), d)
            + div(div(otherPassed * 30, this.teamScale), d))
        }
        if (foes === 2 && size === 2) increment *= 2
        else if (arrival && size === 2 && foes === 1) increment = div(increment, 2)
        if ((star(b.g, q) && !(foes === 1 && b.doublesOutside(first) === 1)) || (i === 0 && !arrival)) {
          increment = div(increment, 3 * foes)
        }
        if (i > 0 && (distance(q, c) === 51 || distance(q, c) < dist)) increment = div(increment, 3)
      }
      advantage += increment
    }

    if (advantage < 0 && gameType === 2 && this.remaining > 2) advantage = div(advantage * 6, 5)
    advantage = div(advantage * 12, RANGE)
    if (safe) {
      const cell = b.cells[p]
      advantage += div(dist * TRACK, RANGE + 40) + 102 - RANGE
      advantage -= div((2 * ownCount - cell[0] - cell[1] - cell[2] - cell[3]) * 4, size)
    } else {
      if (!arrival && ownCount - size === 1) advantage -= 25
      if (arrival && ownCount === 1) advantage += 25
    }
    return advantage
  }

  // RealGetAdvantage: positional delta and bonuses per peg (including mixed pairs).
  score({ from, to, colors }: Move): number {
    const size = colors.length
    if (from >= TRACK && from < YARD) return to === FINISH ? size : -size
    const b = this.board
    const r = b.g.rules
    const target = b.cells[to]
    let advantage = 0
    for (const c of colors) {
      const passed = b.teamPassed(c)
      advantage += this.position(to, c, size, true) - this.position(from, c, size, false)
      if (to >= TRACK) {
        advantage += 1000 + div(passed * 20, this.teamScale)
        if (passed === r.totalPegs * (r.partner ? 2 : 1) - 1) advantage += to === FINISH ? 15000 : 10000
      } else if (from <= 6 + 13 * c && to > 6 + 13 * c) {
        advantage -= 4100 - div(passed * 20, this.teamScale)
      }
      if (!star(b.g, to) && target[0] + target[1] + target[2] + target[3] === size && !b.teamCount(to, c)) {
        advantage += 3500 + (r.gameType === 2 ? 500 : 0) - (r.extraThrows & 2 ? 0 : 500)
        if (r.killForHome && !b.g.kills[c]) advantage += 100
      }
      if (from >= YARD) advantage += div(3510 * 50, r.probOfSix + 30) - (r.gameType === 2 ? 1000 : 0)
    }
    return advantage
  }
}

export function chooseMove(g: Game, blunder: number, random = Math.random): Move {
  const { faces, all, repeated } = diceInHand(g)
  const board = new Board(g)
  const moves = board.moves(faces, all)
  if (moves.length <= 1) {
    if (!moves.length) throw new Error('chooseMove requires a legal move')
    return moves[0]
  }
  const evaluator = new Evaluator(board)
  const base = moves.map(move => evaluator.score(move))
  let budget = MAX_AI_EVALUATIONS - moves.length

  // Follow-ups must move as many pegs as the first move. A duplicate of the
  // first die can be used once more, but at deeper levels each face is used
  // only once (the original grouped equal dice while recursing).
  function follow(move: Move, left: number, limit: number, depth: number): number | undefined {
    if (!left || !limit) return 0
    const undo = board.relocate(move)
    let best = -Infinity
    for (const next of board.moves(faces, left, move.colors.length)) {
      if (budget-- <= 0) {
        undo()
        return undefined
      }
      const score = evaluator.score(next)
      const rest = follow(next, left & ~bit(next.die), limit - 1, depth + 1)
      if (rest === undefined) {
        undo()
        return undefined
      }
      best = Math.max(best, score + rest - depth)
    }
    undo()
    return best === -Infinity ? 0 : best
  }

  // If a large hand exhausts the budget, retain the last depth completed for
  // every candidate so no move benefits from a deeper search than its peers.
  let scores = base
  for (let limit = 1; limit < faces.length + (repeated ? 1 : 0); limit++) {
    const nextScores: number[] = []
    for (const [i, move] of moves.entries()) {
      const left = all & ~(bit(move.die) & ~repeated)
      const rest = follow(move, left, limit, 1)
      if (rest === undefined) break
      nextScores.push(base[i] + rest)
    }
    if (nextScores.length !== moves.length) break
    scores = nextScores
  }

  const ranked = moves.map((move, i) => ({ move, score: scores[i] })).sort((a, b) => b.score - a.score)
  const threshold = ranked[0].score - (blunder > 0 ? blunder : 0)
  const candidates = ranked.filter(candidate => candidate.score >= threshold)
  return candidates[Math.floor(random() * candidates.length)].move
}

// True for another lap when the same roll could have taken the same peg into its home lane.
export function skipsLane(move: Move, options: Move[]) {
  return move.to < TRACK && options.some(o => o.from === move.from && o.die === move.die &&
    o.to >= TRACK && o.colors.join() === move.colors.join())
}
