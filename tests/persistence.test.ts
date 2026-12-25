import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parseSave, validateGame } from '../src/engine/persistence'
import { defaults } from '../src/engine/types'
import type { Game } from '../src/engine/types'

const fixture = readFileSync(new URL('./Test.lud', import.meta.url))
const encode = (value: unknown) => new TextEncoder().encode(JSON.stringify(value))

describe('Ludo311 saves', () => {
  it('imports Test.lud from a nonzero byte offset', () => {
    const backing = new Uint8Array(fixture.length + 8)
    backing.set(fixture, 4)
    expect(parseSave(backing.subarray(4, 4 + fixture.length))).toEqual({
      rules: { ...defaults.rules, killForHome: false },
      players: [0, 2, 2, 2],
      autoRoll: [false, true, true, true],
      blunder: [1000, 1000, 1000, 1000],
      pegs: [[255, 255, 255, 255], [46, 26, 73, 73], [34, 74, 74, 74], [21, 13, 47, 47]],
      kills: [0, 1, 0, 0],
      turn: 2,
      winners: [],
      dice: [6, 1],
      canRoll: false,
      sixes: 0,
      firstMove: true,
      lastRoll: 1,
    })
  })

  it('restores a single-mode winner without assigning a never-used color', () => {
    const bytes = Uint8Array.from(fixture)
    bytes[17] = 0 // only Green won; Red was never playing
    bytes.set([1, 1, 0], 22) // one winner, Green as a little-endian short
    bytes.fill(76, 36, 40)
    const game = parseSave(bytes)
    expect(game.players).toEqual([0, 1, 2, 2])
    expect(game.winners).toEqual([1])
    expect(game.pegs[1]).toEqual([76, 76, 76, 76])
  })

  it('recovers assigned seats for a finished doubles side, including an eliminated color', () => {
    const bytes = Uint8Array.from(fixture)
    bytes.set([1, 2, 0, 2, 0, 2, 1, 2, 1], 14) // doubles, Red + Yellow, turn Green
    bytes.set([0, 0, 255, 255, 255, 255, 255, 255], 23) // only the first short is used
    bytes[7] = 2 // elimination
    bytes.set([255, 255, 255, 255, 0], 41) // Yellow has no pegs left
    const game = parseSave(bytes)
    expect(game.rules).toMatchObject({ doubles: true, partner: 2, gameType: 2 })
    expect(game.players).toEqual([1, 2, 1, 2])
    expect(game.winners).toEqual([0])
    expect(game.turn).toBe(1)
    expect(game.pegs[2]).toEqual([255, 255, 255, 255])
  })

  it('infers the available peg count and the queued run of sixes', () => {
    const bytes = Uint8Array.from(fixture)
    for (const offset of [36, 41, 46]) bytes.fill(255, offset, offset + 2)
    bytes.set([6, 6, 1], 53)
    const game = parseSave(bytes)
    expect(game.rules.totalPegs).toBe(2)
    expect(game).toMatchObject({ dice: [6, 6], canRoll: true, sixes: 2, lastRoll: 6 })
  })

  it('rejects every truncation and extra trailing data', () => {
    for (let length = 0; length < fixture.length; length++) {
      expect(() => parseSave(fixture.subarray(0, length))).toThrow()
    }
    expect(() => parseSave(Uint8Array.from([...fixture, 0]))).toThrow(/trailing bytes/)
  })

  it.each([
    [7, 3, /gameType/], [9, 2, /discard3Sixes/], [14, 2, /game mode/],
    [19, 3, /player type/], [21, 4, /player count/], [22, 4, /winner count/],
    [31, 200, /pegs/], [51, 16, /auto-roll mask/], [52, 19, /dice count/],
    [54, 7, /dice/], [55, 2, /throws left/],
  ] as const)('rejects corrupt data at byte %i', (offset, replacement, message) => {
    const bytes = Uint8Array.from(fixture)
    bytes[offset] = replacement
    expect(() => parseSave(bytes)).toThrow(message)
  })
})

describe('JSON saves', () => {
  const startingGame = (): Game => ({
    ...structuredClone(defaults),
    players: [1, 2, 2, 2],
    pegs: [[72, 72, 72, 72], [73, 73, 73, 73], [74, 74, 74, 74], [75, 75, 75, 75]],
    kills: [0, 0, 0, 0],
    turn: 0, winners: [], dice: [], canRoll: true, sixes: 0, firstMove: true, lastRoll: 0,
  })

  it('round-trips an initial game and a completed game', () => {
    const game = startingGame()
    expect(parseSave(encode(game))).toEqual(game)
    const done = { ...game, winners: [1, 3, 2, 0], pegs: game.pegs.map(row => row.map(() => 76)) }
    expect(parseSave(encode(done))).toEqual(done)
  })

  it('accepts long dice queues without applying the legacy limit', () => {
    const game = startingGame()
    game.rules.discard3Sixes = false
    game.dice = Array<number>(21).fill(6)
    game.sixes = 21
    game.lastRoll = 6
    expect(parseSave(encode(game))).toEqual(game)
  })

  it('makes a copy and does not retain unrecognized properties', () => {
    const game = startingGame()
    const input = { ...game, rules: { ...game.rules, toggle: 'unknown' }, extra: true }
    const copy = validateGame(input)
    input.pegs[0][0] = 8
    expect(copy).toEqual(startingGame())
    expect(copy).not.toHaveProperty('extra')
    expect(copy.rules).not.toHaveProperty('toggle')
  })

  it('rejects bad UTF-8 even in a field that would otherwise be ignored', () => {
    const bytes = encode({ ...startingGame(), extra: 'x' })
    bytes[bytes.length - 3] = 255
    expect(() => parseSave(bytes)).toThrow(/UTF-8/)
    expect(() => parseSave(new TextEncoder().encode('{'))).toThrow(/JSON/)
    expect(() => parseSave(encode({}))).toThrow(/rules/)
  })

  it('rejects sparse arrays and non-finite numbers in direct validation', () => {
    expect(() => validateGame({ ...startingGame(), dice: Array(1) })).toThrow(/dice/)
    expect(() => validateGame({ ...startingGame(), kills: [Infinity, 0, 0, 0] })).toThrow(/kills/)
  })

  it.each([
    [{ turn: '0' }, /turn/], [{ turn: 4 }, /turn/], [{ lastRoll: 7 }, /lastRoll/],
    [{ canRoll: 1 }, /canRoll/], [{ firstMove: 'true' }, /firstMove/],
    [{ sixes: -1 }, /sixes/], [{ players: [1, 2, 2] }, /players/],
    [{ players: [0, 2, 2, 2] }, /pegs/], [{ winners: [1, 1] }, /winners/],
    [{ winners: [0] }, /turn/], [{ dice: [0] }, /dice/],
    [{ pegs: [[73, 72, 72, 72], [], [], []] }, /pegs/],
    [{ rules: { ...defaults.rules, doubles: true } }, /partner/],
    [{ rules: { ...defaults.rules, extraThrows: 16 } }, /extraThrows/],
    [{ rules: { ...defaults.rules, pegsOnStart: 5 } }, /pegsOnStart/],
    [{ rules: { ...defaults.rules, probOfSix: 121 } }, /probOfSix/],
  ] as const)('rejects invalid game fields (%j)', (fields, message) => {
    expect(() => parseSave(encode({ ...startingGame(), ...fields }))).toThrow(message)
  })
})
