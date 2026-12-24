import { colors, defaults, mate, seats, side } from './types'
import type { Game, Rules } from './types'

function invalid(field: string, expected: string): never {
  throw new Error(`Invalid save: ${field} ${expected}`)
}

function object(value: unknown, field: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    invalid(field, 'must be an object')
  }
  return value as Record<string, unknown>
}

function integer(value: unknown, field: string, min: number, max = Number.MAX_SAFE_INTEGER): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min || value > max) {
    invalid(field, `must be an integer from ${min} to ${max}`)
  }
  return value
}

function boolean(value: unknown, field: string): boolean {
  if (typeof value !== 'boolean') invalid(field, 'must be a boolean')
  return value
}

function array<T>(value: unknown, field: string, parse: (item: unknown, name: string, index: number) => T,
  max = Infinity, min = 0): T[] {
  if (!Array.isArray(value) || value.length < min || value.length > max) {
    invalid(field, min === max ? `must be an array of length ${max}` : `must be an array of at most ${max} items`)
  }
  // Index explicitly: map() would skip holes in arrays passed directly to validateGame.
  const items: T[] = []
  for (let i = 0, length = value.length; i < length; i++) items.push(parse(value[i], `${field}[${i}]`, i))
  return items
}

function four<T>(value: unknown, field: string, parse: (item: unknown, name: string, index: number) => T): T[] {
  return array(value, field, parse, 4, 4)
}

function peg(value: unknown, field: string, color: number): number {
  if (value === 255) return value
  const position = integer(value, field, 0, 76)
  if ((position >= 52 && position < 72 && Math.floor((position - 52) / 5) !== color) ||
      (position >= 72 && position < 76 && position !== 72 + color)) {
    invalid(field, 'is in another color’s home or home lane')
  }
  return position
}

/** Validate and copy a JSON-compatible game without retaining unknown fields. */
export function validateGame(value: unknown): Game {
  const input = object(value, 'game')
  const r = object(input.rules, 'rules')
  const totalPegs = integer(r.totalPegs, 'rules.totalPegs', 1, 4)
  const rules: Rules = {
    gameType: integer(r.gameType, 'rules.gameType', 1, 2),
    extraThrows: integer(r.extraThrows, 'rules.extraThrows', 0, 15),
    discard3Sixes: boolean(r.discard3Sixes, 'rules.discard3Sixes'),
    jumpDouble: boolean(r.jumpDouble, 'rules.jumpDouble'),
    ignoreStars: integer(r.ignoreStars, 'rules.ignoreStars', 0, 3),
    killForHome: boolean(r.killForHome, 'rules.killForHome'),
    probOfSix: integer(r.probOfSix, 'rules.probOfSix', 0, 120),
    totalPegs,
    pegsOnStart: integer(r.pegsOnStart, 'rules.pegsOnStart', 0, totalPegs),
    partner: integer(r.partner, 'rules.partner', 0, 3),
    doubles: boolean(r.doubles, 'rules.doubles'),
  }
  const game: Game = {
    rules,
    players: four(input.players, 'players', (n, field) => integer(n, field, 0, 2)),
    blunder: four(input.blunder, 'blunder', (n, field) => integer(n, field, 0)),
    autoRoll: four(input.autoRoll, 'autoRoll', boolean),
    pegs: four(input.pegs, 'pegs', (row, field, c) => four(row, field, (p, name) => peg(p, name, c))),
    kills: four(input.kills, 'kills', (n, field) => integer(n, field, 0)),
    turn: integer(input.turn, 'turn', 0, 3),
    winners: array(input.winners, 'winners', (n, field) => integer(n, field, 0, 3), 4),
    dice: array(input.dice, 'dice', (n, field) => integer(n, field, 1, 6)),
    canRoll: boolean(input.canRoll, 'canRoll'),
    sixes: integer(input.sixes, 'sixes', 0),
    firstMove: boolean(input.firstMove, 'firstMove'),
    lastRoll: integer(input.lastRoll, 'lastRoll', 0, 6),
  }
  if (rules.doubles && !rules.partner) invalid('rules.partner', 'must specify a partner in doubles')
  for (const c of colors) {
    if (rules.doubles && Boolean(game.players[c]) !== Boolean(game.players[mate(game, c)])) {
      invalid('players', 'must assign both colors of a doubles side')
    }
    if (game.pegs[c].filter(p => p !== 255).length > (game.players[c] ? totalPegs : 0)) {
      invalid(`pegs[${c}]`, 'has too many pegs for this player and the rules')
    }
  }
  const playing = seats(game)
  if (new Set(game.winners).size !== game.winners.length || !game.winners.every(c => playing.includes(c))) {
    invalid('winners', 'must contain distinct assigned seats')
  }
  if (!playing.includes(game.turn) || (game.winners.length < playing.length && game.winners.includes(game.turn))) {
    invalid('turn', 'must be an assigned seat still playing, unless the game is over')
  }
  if (game.canRoll && (input.reroll === 'retry' || input.reroll === 'discard')) game.reroll = input.reroll
  if (input.continued !== undefined) {
    const continued = boolean(input.continued, 'continued')
    if (continued && rules.gameType === 1 && game.winners.length >= playing.length - 1) game.continued = true
  }
  return game
}

const legacyHeader = new TextEncoder().encode('Ludo311') // no terminator
const maxLegacyDice = 18 // MAXMOVESLISTCOUNT in Ludo/Dice.h

function parseLegacy(bytes: Uint8Array): Game {
  let offset = legacyHeader.length
  const byte = () => {
    if (offset >= bytes.length) invalid('Ludo311 file', 'is truncated')
    return bytes[offset++]
  }
  const flag = (field: string) => integer(byte(), field, 0, 1) === 1
  const rules: Rules = {
    ...defaults.rules,
    gameType: byte(),
    extraThrows: byte(),
    discard3Sixes: flag('discard3Sixes'),
    jumpDouble: flag('jumpDouble'),
    ignoreStars: byte(),
    killForHome: flag('killForHome'),
    probOfSix: byte(),
    // These two settings are written only to rules-only files.
    pegsOnStart: 0,
  }
  // The on-disk Borland enums (mode and each player type) are one byte.
  rules.doubles = flag('game mode')
  rules.partner = integer(byte(), 'partner', 0, 3)
  const players = colors.map(() => integer(byte(), 'legacy player type', 0, 2))
  const turn = byte()
  const maxWinners = integer(byte(), 'player count', 1, 4)
  const winnerCount = integer(byte(), 'winner count', 0, maxWinners)
  // WinnersList is four little-endian shorts. Only its populated prefix is meaningful.
  const winners = colors.map(() => byte() | (byte() << 8)).slice(0, winnerCount)
  const kills: number[] = []
  const pegs = colors.map(() => {
    const row = colors.map(byte)
    kills.push(byte())
    return row
  })
  const autoMask = integer(byte(), 'auto-roll mask', 0, 15)
  const autoRoll = colors.map(c => Boolean(autoMask & (8 >> c)))
  const diceCount = integer(byte(), 'legacy dice count', 0, maxLegacyDice)
  const dice = Array.from({ length: diceCount }, byte)
  const canRoll = flag('throws left')
  if (offset !== bytes.length) invalid('Ludo311 file', 'has trailing bytes')

  const config = { rules, players, blunder: defaults.blunder, autoRoll }
  for (const c of winners) {
    if (c > 3 || side(config, c) !== c) invalid('legacy winner', 'is not a seat')
    // RegisterWinner clears the old player type. It cannot be recovered reliably
    // from auto-roll, which was independently configurable, so use Human.
    if (rules.doubles) {
      const partner = mate(config, c)
      players[c] ||= players[partner] || 1
      players[partner] ||= players[c]
    } else {
      players[c] ||= 1
    }
  }
  if (seats(config).length !== maxWinners) invalid('legacy player count', 'does not match the seats')
  // Legacy starts with an absent prefix. Elimination can add holes, so the
  // earliest visible peg gives a lower bound on the original peg count.
  rules.totalPegs = Math.max(1, ...pegs.map(row => {
    const first = row.findIndex(p => p !== 255)
    return first === -1 ? 0 : 4 - first
  }))
  let sixes = 0
  if (rules.extraThrows & 1) {
    for (let i = dice.length - 1; i >= 0 && dice[i] === 6; i--) sixes++
  }
  return validateGame({
    ...config, pegs, kills, turn, winners, dice, canRoll, sixes,
    // Like the old loader, treat a resumed turn as a first move. Only the
    // remaining dice are saved, so the actual last roll may already be spent.
    firstMove: true, lastRoll: dice[dice.length - 1] ?? 0,
  })
}

/** Read either a Ludo311 binary game or a UTF-8 JSON.stringify(Game) save. */
export function parseSave(bytes: Uint8Array): Game {
  if (legacyHeader.every((byte, i) => bytes[i] === byte)) return parseLegacy(bytes)
  let value: unknown
  try {
    value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
  } catch {
    invalid('file', 'is neither a Ludo311 game nor valid UTF-8 JSON')
  }
  return validateGame(value)
}
