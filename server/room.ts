import { randomBytes, randomInt } from 'node:crypto'
import { newGame, pass, play, roll } from '../src/engine/game'
import { chooseMove, legalMoves } from '../src/engine/moves'
import { validateGame } from '../src/engine/persistence'
import { traceMove, type TrailStep } from '../src/engine/trail'
import { colors, names, seats, side, standings, takeable, themes, type Config, type Game, type Theme } from '../src/engine/types'
import type { Command, Credentials, Snapshot } from '../src/multiplayer/protocol'

const secret = () => randomBytes(24).toString('hex')
function requireValid(ok: unknown, message = 'Invalid action'): asserts ok {
  if (!ok) throw new Error(message)
}

function initialGame(config: Config) {
  // Accept only settings, never a client-supplied position, turn or history.
  const { players, rules, blunder } = config
  requireValid(
    Array.isArray(players) && players.length === 4 && Array.isArray(blunder) && blunder.length === 4,
  )
  const game = validateGame(newGame({ players, rules, blunder, autoRoll: colors.map(() => false) }))
  requireValid(seats(game).length >= 2 && rules.probOfSix >= 1 && rules.probOfSix <= 119)
  requireValid(!rules.partner || players.every(Boolean))
  requireValid(players.every((p, c) => p === players[side(game, c)]))
  return game
}

export class Room {
  id = secret()
  // A second address that only allows watching; it never reveals `id`.
  watchId = secret()
  host: number
  readonly delay: number
  readonly theme?: Theme
  private tokens = new Map<string, number>()
  private readonly hostKeys: Record<number, string> = {}
  private readonly away: Record<number, number> = {}
  created = Date.now()
  activity = this.created
  due?: number
  private readonly labels: Record<number, string> = {}
  private reservation?: Game
  private trail: TrailStep[] = []
  game: Game
  revision = 0
  started = false
  spinning = false

  constructor(request: Extract<Command, { type: 'create' }>) {
    this.game = initialGame(request.config)
    this.host = request.seat
    requireValid([650, 1300, 2200].includes(request.delay))
    this.delay = request.delay
    requireValid(request.theme === undefined || themes.includes(request.theme))
    this.theme = request.theme
  }

  // Private server snapshot. Never send this, even to the host.
  serialize() {
    return JSON.stringify({ ...this, tokens: [...this.tokens] })
  }

  static restore(json: string): Room {
    const data = JSON.parse(json)
    const room: Room = Object.assign(Object.create(Room.prototype), data, { tokens: new Map(data.tokens) })
    room.watchId ??= secret() // Rooms saved before watch links.
    for (const c of seats(room.game)) if (room.labels[c]) room.disconnect(c)
    return room
  }

  disconnect(c: number) {
    this.away[c] ??= Date.now()
  }

  reconnect(c: number) {
    delete this.away[c]
  }

  presence(now = Date.now()) {
    const absent = (ms: number) => colors.filter((c) => now - this.away[c] >= ms)
    return { host: this.host, offline: absent(10000), replaceable: absent(120000) }
  }

  // Host succession is not a game action. Don't invalidate a pending roll or move.
  succeed(now = Date.now()) {
    if (!(now - this.away[this.host] >= 60000)) return false
    const next = seats(this.game).find((c) => this.labels[c] && this.away[c] === undefined)
    if (next === undefined) return false
    this.host = next
    return true
  }

  expired(now = Date.now()) {
    const age = now - this.created
    const idle = now - this.activity
    if (age >= 86400000 || idle >= 7200000) return true
    if (this.finished) return idle >= 1800000
    if (!this.started && age >= 1800000) return true
    // Only claimed human seats count. Spectators and CPU turns cannot keep a room alive.
    const grace = this.started ? 600000 : 300000
    return Object.keys(this.labels).every((c) => now - this.away[+c] >= grace)
  }

  summary() {
    const { rules, players } = this.game
    const claimed = Object.keys(this.labels)
    return {
      created: this.created,
      activity: this.activity,
      started: this.started,
      finished: this.finished,
      abandoned: claimed.every((c) => this.away[+c] !== undefined),
      humans: claimed.length,
      computers: seats(this.game).filter((c) => players[c] === 2).length,
      style: rules.doubles ? 'doubles' : rules.partner ? 'allies' : 'individual',
      type: rules.gameType === 1 ? 'classic' : 'elimination',
    }
  }

  join(seat: number, name: string): Credentials {
    const open = this.started
      ? takeable(this.game).includes(seat)
      : seats(this.game).includes(seat) && this.game.players[seat] === 1 && !this.labels[seat]
    requireValid(open, 'Seat unavailable')
    requireValid(typeof name === 'string' && name.length <= 20 && !/[\x00-\x1f]/.test(name), 'Invalid name')
    const token = secret()
    if (this.started) this.control(seat, 1)
    this.tokens.set(token, seat)
    this.labels[seat] = name.trim() || names[seat]
    this.revision++
    this.activity = Date.now()
    // Provision a distinct standby key per seat, so succession survives a lost notification.
    this.hostKeys[seat] = secret()
    return { token, hostToken: this.hostKeys[seat] }
  }

  // Hands a seat, and its partner color in doubles, to a person or the computer.
  private control(seat: number, player: number) {
    const players = this.game.players.map((p, i) => (side(this.game, i) === seat ? player : p))
    this.game = { ...this.game, players }
    if (this.reservation) this.reservation = { ...this.reservation, players }
  }

  seat(credentials?: Credentials) {
    if (!credentials) return null
    const seat = this.tokens.get(credentials.token)
    requireValid(
      seat !== undefined && credentials.hostToken === this.hostKeys[seat],
      'Invalid seat credentials',
    )
    return seat
  }

  snapshot(seat: number | null, watching = false): Snapshot {
    return {
      type: 'state',
      id: watching ? this.watchId : this.id,
      watchId: this.watchId,
      revision: this.revision,
      started: this.started,
      game: this.game,
      trail: this.trail,
      names: { ...this.labels },
      ...this.presence(),
      seat,
      delay: this.delay,
      theme: this.theme,
      spinning: this.spinning,
      reserved: seat === this.game.turn ? this.reservation?.lastRoll : undefined,
    }
  }

  private advance(next: Game) {
    this.game = next
    this.spinning = false
    this.activity = Date.now()
    this.due = this.automatic ? this.activity + this.delay : undefined
    this.revision++
    // Reserve the complete engine transition (including discarded sixes), not just its face.
    this.reservation = next.canRoll && !standings(next) ? roll(next, () => randomInt(600) / 600) : undefined
  }

  act(seat: number | null, cmd: Command) {
    requireValid('revision' in cmd && cmd.revision === this.revision, 'State changed; try again')
    const g = this.game
    if (cmd.type === 'replace') {
      const c = cmd.seat
      requireValid(
        seat === this.host && this.presence().replaceable.includes(c) && !standings(g),
        'Seat cannot be replaced',
      )
      for (const [token, owner] of this.tokens) if (owner === c) this.tokens.delete(token)
      delete this.labels[c]
      delete this.hostKeys[c]
      delete this.away[c]
      this.control(c, 2)
      this.activity = Date.now()
      if (this.automatic && c === g.turn) this.due = this.activity + this.delay
      this.revision++
      return
    }
    if (cmd.type === 'start') {
      requireValid(!this.started && seat === this.host)
      const players = g.players.map((p, c) => {
        const owner = side(g, c)
        if (p !== 1 || this.labels[owner]) return p
        const value = cmd.vacant[owner]
        requireValid(value === 2 || (!g.rules.partner && value === 0), 'Choose how to fill each open seat')
        return value
      })
      const next = initialGame({ ...g, players })
      this.started = true
      this.advance(next)
      return
    }
    requireValid(this.started && !standings(g) && seat === g.turn, 'Not your turn')
    if (cmd.type === 'press') {
      requireValid(this.reservation && !this.spinning)
      this.spinning = true
      this.due = Date.now() + 10000
    } else if (cmd.type === 'roll') {
      requireValid(this.reservation)
      if (g.firstMove && !g.dice.length && !g.reroll)
        this.trail = this.trail.filter((t) => side(g, t.pegs[0].color) !== seat)
      this.advance(this.reservation)
    } else if (cmd.type === 'pass') {
      this.advance(pass(g))
    } else if (cmd.type === 'move') {
      requireValid(!g.canRoll && Array.isArray(cmd.move.colors))
      const next = play(g, cmd.move)
      this.trail = [...this.trail, traceMove(g, next, cmd.move)]
      this.advance(next)
    } else throw new Error('Unknown command')
  }

  get finished() {
    return this.started && !!standings(this.game)
  }

  get automatic() {
    return this.started && !standings(this.game) && (this.spinning || this.game.players[this.game.turn] === 2)
  }
  tick() {
    requireValid(this.automatic)
    const { turn, canRoll, blunder } = this.game
    const revision = this.revision
    if (canRoll) return this.act(turn, { type: 'roll', revision })
    if (!legalMoves(this.game).length) return this.act(turn, { type: 'pass', revision })
    const move = chooseMove(this.game, blunder[turn])
    this.act(turn, { type: 'move', move, revision })
  }
}
