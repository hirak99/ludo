// What the turn card says, and what its action button is called.
import { names, type Game, type Move } from '../engine/types'

export interface Turn {
  game: Game
  // Another player's turn online.
  waiting: boolean
  online?: { busy: boolean; offline: number[]; names: Partial<Record<number, string>> }
  // A roll is still settling.
  landing: boolean
  // The next step happens by itself.
  automated: boolean
  // The computer's turn, or another player's.
  ai: boolean
  options: Move[]
  targets: Move[]
  preview?: Move
  hint?: Move
  selected: number | null
  die: number
}

/** True when the side to play is rolling again. */
export function isBonus({ game, landing }: Pick<Turn, 'game' | 'landing'>): boolean {
  return !landing && game.canRoll && (game.dice.length > 0 || !game.firstMove || !!game.reroll)
}

export function prompt(turn: Turn): [message: string, action: string] {
  const { game, waiting, online, automated, ai, options, preview, hint, die } = turn
  if (waiting) {
    if (online?.offline.includes(game.turn))
      return [`Waiting for ${online.names[game.turn]} to reconnect…`, 'Offline']
    const reason = game.canRoll ? 'Waiting for roll…' : 'Waiting for move…'
    return [online?.busy ? 'Waiting for server…' : reason, 'Waiting']
  }
  if (turn.landing) return ['Rolling…', 'Rolling…']
  if (isBonus(turn)) {
    const reason = game.reroll === 'discard' ? 'Three sixes discarded.' : 'Bonus roll!'
    const instruction = automated
      ? 'Rolling again…'
      : game.reroll === 'discard'
        ? 'Roll again.'
        : 'Roll again before moving.'
    return [`${reason} ${instruction}`, automated ? 'Rolling…' : 'Roll again']
  }
  if (game.canRoll) {
    if (automated) return ['Rolling automatically…', 'Rolling…']
    return [ai ? 'Computer to roll' : 'Roll to begin your turn', 'Roll dice']
  }
  if (!options.length) {
    const retry = game.firstMove && game.rules.extraThrows & 8
    return [retry ? 'No legal moves. Bonus roll next.' : 'No legal moves.', automated ? 'Passing…' : 'Pass']
  }
  if (preview)
    return [
      `Moving ${preview.colors.length === 2 ? 'a pair' : 'a peg'} with ${preview.die}.`,
      automated ? 'Moving…' : 'Move',
    ]
  if (ai) return automated ? ['Choosing a move…', 'Thinking…'] : ['Computer to move', 'Choose move']
  if (automated) return ['Only one legal move.', 'Moving…']
  if (hint) {
    const who = hint.colors.map((c) => names[c]).join(' + ')
    return [`Try ${who} to ${hint.to === 76 ? 'home' : 'the marked square'}.`, 'Play hint']
  }
  if (turn.selected !== null)
    return ['Choose a marked destination.', turn.targets.length === 1 ? 'Move' : 'Select target']
  if (options.length === 1) return ['One move available.', 'Move']
  if (die) return [`Roll ${die} · Select a peg.`, 'Select peg']
  const multiple = new Set(options.map((m) => m.die)).size > 1
  return [multiple ? 'Select a peg or a die.' : 'Select a highlighted peg.', 'Select peg']
}
