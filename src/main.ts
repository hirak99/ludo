import { defaults, inks, names, over, side, standings, themes, type Game, type Move, type Theme } from './engine/types'
import { applyStyle, boardThemes } from './ui/themes'
import { newGame, pass, play, roll } from './engine/game'
import { chooseMove, legalMoves, skipsLane } from './engine/moves'
import { traceMove, type TrailStep } from './engine/trail'
import { parseSave, validateGame } from './engine/persistence'
import { renderBoard } from './ui/board'
import { changedRules, customRules, dot, instructions, preferences, readConfig, settings, setup, speedFor, wireSetup } from './ui/setup'
import { icon } from './ui/icons'
import { playerName, podium } from './ui/standings'
import { miniDie, showFace, startSpin, stopSpin, toss } from './ui/die'
import { burstSixes, flyToHand } from './ui/flight'
import { renderHand } from './ui/hand'
import { holdToRoll } from './ui/hold'
import { renderPlayers } from './ui/players'
import { isBonus, prompt } from './ui/prompt'
import './ui/standings.css'
import { navigate, Online } from './multiplayer/client'
import { rolled } from './multiplayer/rolled'
import { monitor } from './multiplayer/health'

const multiplayer = !!(import.meta.env.VITE_ROOMS_URL || import.meta.env.VITE_MULTIPLAYER)
let online: Online | undefined

const el = (id: string) => document.getElementById(id)!
const button = (id: string) => el(id) as HTMLButtonElement
const dialog = document.querySelector('dialog')!
const form = el('form') as HTMLFormElement
const prefs = { ...preferences }
const storageKey = 'ludo.web.v1'
let game = newGame(defaults)
let paused = false
let timer: number | undefined
let selected: number | null = null
let hint: Move | undefined
let preview: Move | undefined
const actionButton = button('action')
// Moved into the current player's box on each render, so keep a reference while detached.
const pending = el('pending')
const dieButton = button('die')
let die = 0
let reminderTimer: number | undefined
// The 320ms toss plus a short pause, before a roll reaches the hand. Shorter at the fastest speed, to land
// before the next step arrives.
const settleMs = () => Math.min(650, prefs.delay * 0.7)
// Tied to one game object, so undo, load or new game drops it automatically.
let settling: { game: Game; dice: number[] } | null = null
// Each side's latest moves, shown until its next turn. Not saved with the game.
let trail: TrailStep[] = []
const undo: Game[] = [],
  redo: Game[] = []

for (const node of document.querySelectorAll<HTMLElement>('[data-icon]'))
  node.insertAdjacentHTML('afterbegin', icon(node.dataset.icon!))
function restore() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || 'null')
    if (!saved) return
    game = validateGame(saved.game)
    paused = !!saved.paused
    for (const key of ['numbers', 'forced', 'autoComputer'] as const)
      if (typeof saved.prefs?.[key] === 'boolean') prefs[key] = saved.prefs[key]
    if (Number.isInteger(saved.prefs?.delay)) prefs.delay = speedFor(saved.prefs.delay).delay
    if (themes.includes(saved.prefs?.theme)) prefs.theme = saved.prefs.theme
  } catch {
    el('status').textContent = 'Could not restore the previous game.'
  }
}
function persist() {
  if (online) return
  try {
    localStorage.setItem(storageKey, JSON.stringify({ game, paused, prefs }))
    el('status').textContent = 'Saved on this device'
  } catch {
    el('status').textContent = 'Autosave unavailable · use Save'
  }
}
function replace(next: Game) {
  game = next
  preview = undefined
  selected = null
  hint = undefined
  die = 0
  persist()
  render()
}
function commit(next: Game) {
  undo.push(game)
  if (undo.length > 300) undo.shift()
  redo.length = 0
  replace(next)
}
function playMove(move: Move) {
  if (online) {
    if (online.mine) online.send({ type: 'move', move, revision: online.state!.revision })
    return render()
  }
  const next = play(game, move)
  trail = [...trail, traceMove(game, next, move)]
  commit(next)
}
function start(next: Game, pause = false) {
  undo.length = redo.length = 0
  trail = []
  paused = pause
  replace(next)
}
function travel(from: Game[], to: Game[]) {
  if (!from.length) return
  to.push(game)
  trail = []
  paused = true
  replace(from.pop()!)
}
function modal(title: string, body: string, submitText?: string, submit?: () => void) {
  clearTimeout(timer)
  el('title').textContent = title
  el('content').innerHTML = body
  el('error').textContent = ''
  el('buttons').innerHTML =
    `<button type="button" id="cancel">${submit ? 'Cancel' : 'Close'}</button>${submit ? `<button class="primary">${submitText}</button>` : ''}`
  button('cancel').onclick = () => dialog.close()
  form.onsubmit = (e) => {
    e.preventDefault()
    try {
      submit?.()
      dialog.close()
    } catch (err) {
      el('error').textContent = (err as Error).message
    }
  }
  dialog.showModal()
  dialog.scrollTop = 0
}
dialog.onclose = () => render()
button('close').onclick = () => dialog.close()
button('new').onclick = () => {
  const link = multiplayer
    ? `<button type="button" id="online"><span><b>Play with friends online?</b><small data-status>Share a link, no account needed</small></span><span class="go"></span></button><div class="or">or play on this device</div>`
    : ''
  modal('New game', link + setup(game), 'Start game', () => start(newGame(readConfig(form, game))))
  if (multiplayer) {
    const create = button('online')
    monitor(create)
    create.onclick = () => navigate('#online')
  }
  wireSetup(form, game, true)
}
button('settings').onclick = () => {
  modal('Settings', settings(game, prefs), 'Apply', () => {
    const config = readConfig(form, game, prefs)
    commit({ ...game, ...config })
  })
  wireSetup(form, game, false)
}
for (const id of ['help', 'mobileHelp', 'mode'])
  button(id).onclick = () => modal(
      'How to play',
      instructions(game) +
        (multiplayer
          ? '<p class="privacy">Online play records anonymous statistics, including approximate city. <a href="https://db-ip.com" target="_blank" rel="noopener">IP geolocation by DB-IP</a>.</p>'
          : ''),
    )
button('autoplay').onclick = () => {
  paused = !paused
  persist()
  render()
}
button('different').onclick = () => button('new').click()
button('replay').onclick = () => start(newGame(game))
button('continue').onclick = () => {
  if (!over(game) && standings(game)) replace({ ...game, continued: true })
}
button('undo').onclick = button('rewind').onclick = () => travel(undo, redo)
button('redo').onclick = () => travel(redo, undo)
button('save').onclick = () => {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([JSON.stringify(game)], { type: 'application/json' }))
  link.download = 'ludo.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 5000)
}
button('load').onclick = () => {
  modal(
    'Load game',
    '<p>Choose a web save (.json) or original Ludo 3.11 game (.lud). Loading replaces this game and pauses automatic play.</p><input id="file" type="file" accept=".lud,.json">',
  )
  const file = el('file') as HTMLInputElement
  file.onchange = async () => {
    const item = file.files?.[0]
    if (!item) return
    try {
      if (item.size > 1000000) throw Error('File too large.')
      const data = await item.arrayBuffer()
      if (!dialog.open || !file.isConnected) return
      const loaded = parseSave(new Uint8Array(data))
      start(loaded, true)
      dialog.close()
    } catch {
      el('error').textContent = 'Cannot open this file. Choose a valid Ludo save.'
    }
  }
}
const computer = () => game.players[game.turn] === 2
function moves() {
  return game.canRoll || over(game) ? [] : legalMoves(game)
}
// A zero filter leaves every roll available until the player chooses a die.
function filteredMoves(options: Move[]) {
  return die ? options.filter((m) => m.die === die) : options
}
// A move picked by hand. Another lap is easy to tap by mistake, so confirm it.
function pickMove(move: Move) {
  if (!skipsLane(move, moves())) {
    playMove(move)
    return dialog.close()
  }
  // However the question is closed, the peg is no longer selected.
  selected = null
  hint = undefined
  modal(
    'Go around again?',
    '<p>This roll can take you into your home lane. This move skips it for another lap.</p>',
    'Go around',
    () => {
      // An online game can move on while the question is open.
      const key = JSON.stringify(move)
      if (!computer() && moves().some((m) => JSON.stringify(m) === key)) playMove(move)
    },
  )
}
function clickBoard(p: number) {
  if (el('board').inert || computer() || over(game)) return
  if (game.canRoll) {
    if (p < 76 && game.pegs.some((row) => row.includes(p))) {
      const card = el('turnCard')
      card.classList.add('remind')
      clearTimeout(reminderTimer)
      reminderTimer = window.setTimeout(() => card.classList.remove('remind'), 950)
    }
    return
  }
  const options = filteredMoves(moves())
  const choices = options.filter((m) => m.from === selected && m.to === p)
  if (choices.length === 1) return pickMove(choices[0])
  if (choices.length) {
    modal(
      new Set(choices.map((m) => m.die)).size > 1 ? 'Choose a roll' : 'Which pegs?',
      choices
        .map((m) => {
          const colors = [...new Set(m.colors)].map((c) => names[c].toLowerCase()).join(' + ')
          const pieces = m.colors.length === 1 ? `One ${colors} peg` : `Two ${colors} pegs`
          return `<button type="button" class="option">${miniDie(m.die)} Roll ${m.die} · ${pieces} ${m.colors.map(dot).join('')}</button>`
        })
        .join(''),
    )
    form.querySelectorAll<HTMLButtonElement>('.option').forEach(
      (b, i) =>
        (b.onclick = () => pickMove(choices[i])),
    )
    return
  }
  selected = p !== selected && options.some((m) => m.from === p) ? p : null
  hint = undefined
  render()
}
button('hint').onclick = () => {
  hint = chooseMove(game, 0)
  selected = hint.from
  die = hint.die
  render()
}
function land(before: Game, next: Game) {
  const roll = { game: next, dice: before.dice }
  settling = roll
  setTimeout(() => {
    if (settling !== roll) return
    settling = null
    if (game !== roll.game) return render()
    const discarded = game.reroll === 'discard' ? burstSixes(pending) : undefined
    render()
    if (discarded) discarded()
    else flyToHand(dieButton, pending, game.lastRoll)
  }, settleMs())
}
function step() {
  if (standings(game) || (online && !online.mine)) return
  if (online && (game.canRoll || !moves().length)) {
    const { revision, reserved } = online.state!
    online.send({ type: game.canRoll ? 'roll' : 'pass', revision })
    render()
    if (reserved) {
      showFace(dieButton, reserved)
      tossDie()
    }
    return
  }
  if (game.canRoll) {
    // A side's new turn replaces what its last one left.
    if (game.firstMove && !game.dice.length && !game.reroll)
      trail = trail.filter((step) => side(game, step.pegs[0].color) !== game.turn)
    const next = roll(game)
    land(game, next)
    commit(next)
    tossDie()
    return
  }
  const options = moves()
  if (!options.length) commit(pass(game))
  else if (computer()) {
    if (preview) return playMove(preview)
    // Show the actual choice, including the die, before applying it. Pausing
    // leaves the same move ready to execute; it never rerolls the AI choice.
    preview = chooseMove(game, game.blunder[game.turn])
    die = preview.die
    render()
  } else if (options.length === 1) playMove(options[0])
  else if (hint) playMove(hint)
  else if (selected !== null) {
    const possible = filteredMoves(options).filter((m) => m.from === selected)
    if (possible.length === 1) playMove(possible[0])
  }
}
actionButton.onclick = () => step()
// The die's own clicks bubble here, so the whole row acts as one tap target.
document.querySelector<HTMLElement>('.row')!.onclick = () => {
  if (!dieButton.disabled) actionButton.click()
}
// An online room's board is the host's choice and leaves this device's preference alone.
function currentTheme(): Theme {
  return online ? online.state?.theme ?? 'modern' : prefs.theme
}
const tossDie = () => toss(dieButton, boardThemes[currentTheme()].hold)
const spinDie = () => startSpin(dieButton, boardThemes[currentTheme()].hold, game.lastRoll || 6)
const row = document.querySelector<HTMLElement>('.row')!
const canHold = () =>
  game.canRoll && !computer() && !over(game) && !dialog.open && !dieButton.disabled
const hold = holdToRoll([row, actionButton], {
  canHold,
  position: () => game,
  spin: () => {
    if (online?.mine) online.send({ type: 'press', revision: online.state!.revision })
    return spinDie()
  },
  stop: (timer) => stopSpin(dieButton, timer),
  roll: () => step(),
  redraw: () => render(),
})
function render() {
  clearTimeout(timer)
  if (online && !online.state?.started) return
  el('turnCard').classList.remove('remind')
  const theme = currentTheme()
  applyStyle(theme)
  const { slide } = speedFor(prefs.delay)
  const places = standings(game)
  el('results').hidden = !places
  el('turnCard').hidden = !!places
  // Not `online.mine`, which drops out while a move is on its way to the server.
  const yours = !places && !!online && online.state!.seat === game.turn
  el('turnCard').classList.toggle('yours', yours)
  document.title = yours ? '● Your turn · Ludo' : 'Ludo · Arnab Bose'
  button('undo').disabled = button('rewind').disabled = !undo.length
  button('redo').disabled = !redo.length
  if (places) {
    // Suspend timers without changing the player's Auto-play preference.
    el('board').inert = true
    renderBoard(el('board'), game, [], null, [], prefs.numbers, trail, slide, clickBoard, theme)
    actionButton.disabled = dieButton.disabled = button('hint').disabled = true
    button('continue').hidden = !!online || over(game)
    el('podium').innerHTML = podium(game, places, over(game))
    return
  }
  const waiting = !!online && !online.mine
  const ai = computer() || waiting,
    turn = game.turn,
    r = game.rules
  // While a roll lands, everything but the die still shows the moment before it.
  const landing = settling?.game === game
  const hand = landing ? settling!.dice : game.dice
  const options = landing ? [] : moves()
  const visible = filteredMoves(options)
  const targets = visible.filter((m) => m.from === selected)
  const autoMove = ai ? prefs.autoComputer : options.length === 1 && prefs.forced
  const automated = !waiting && !landing && !paused && (game.canRoll ? game.autoRoll[turn] : options.length === 0 || autoMove)
  if (automated && !dialog.open) timer = window.setTimeout(step, prefs.delay)
  el('board').inert = landing || ai || automated
  renderBoard(
    el('board'),
    game,
    ai ? [] : visible,
    preview?.from ?? selected,
    preview ? [preview] : hint ? [hint] : targets,
    prefs.numbers,
    trail,
    slide,
    clickBoard,
    theme,
  )
  const changes = changedRules(game)
  const layout = r.doubles ? 'Doubles' : r.partner ? 'Allies' : ''
  const type = r.gameType === 1 ? 'Classic' : 'Elimination'
  // The heading already names the game type.
  const details = changes.filter((c) => c !== type)
  el('mode').innerHTML =
    `<span>${[type, layout].filter(Boolean).join(' · ')}</span>` +
    (details.length ? `<small>${details.join(' · ')}</small>` : '')
  // Phones hide the block above, so a dot on their help button flags custom rules.
  const custom = customRules(game).length > 0
  button('mobileHelp').classList.toggle('custom', custom)
  button('mobileHelp').setAttribute('aria-label', custom ? 'How to play · Custom rules' : 'How to play')
  button('autoplay').setAttribute('aria-checked', String(!paused))
  el('turnCard').style.setProperty('--active', inks[turn])
  el('turn').textContent = yours
    ? 'Your turn'
    : (online?.state?.names[turn] || playerName(game, turn)) + '’s turn'
  const bonus = isBonus({ game, landing })
  el('turnCard').classList.toggle('bonus', bonus)
  // Emphasis follows the phase, for computer turns and auto-play too.
  el('turnCard').classList.toggle('moving', !game.canRoll && options.length > 0)
  const [message, action] = prompt({
    game,
    waiting,
    online: online?.state && { busy: online.busy, offline: online.state.offline, names: online.state.names },
    landing,
    automated,
    ai,
    options,
    targets,
    preview,
    hint,
    selected,
    die,
  })
  el('prompt').textContent = message
  actionButton.textContent = action
  showFace(dieButton, game.lastRoll || 6)
  // Never use a tap on the die to accept a hint or choose between legal moves.
  dieButton.disabled = waiting || landing || automated || options.length > 1
  const face = game.lastRoll ? `Last roll: ${game.lastRoll}` : 'Die'
  dieButton.title = dieButton.disabled ? face : `${action} · ${face}`
  dieButton.setAttribute('aria-label', dieButton.title)
  renderHand(
    pending,
    { dice: hand, die, selected, options, disabled: ai || automated, moving: !landing && !game.canRoll, bonus },
    (value) => {
      die = die === value ? 0 : value
      hint = undefined
      render()
    },
  )
  actionButton.disabled = waiting || landing || automated || (!ai && !hint && options.length > 1 && targets.length !== 1)
  button('hint').disabled = landing || ai || automated || !options.length
  renderPlayers(el('players'), game, online?.state)
  const slot = el('players').querySelector('.current .slot')!
  slot.before(pending)
  slot.append(actionButton)
  if (bonus) pending.scrollLeft = pending.scrollWidth
}
document.addEventListener('keydown', (e) => {
  if (dialog.open) return
  const key = e.key.toLowerCase()
  const onBoard =
    e.target === document.body || e.target === document.querySelector('#board svg')
  // Space rolls on release, so it can be held like the die.
  if (key === ' ' && (onBoard || e.target === dieButton || e.target === actionButton) && canHold()) {
    e.preventDefault()
    if (!e.repeat) hold.start()
    return
  }
  if (e.repeat) return
  if ((e.ctrlKey || e.metaKey) && key === 'z') {
    e.preventDefault()
    button(e.shiftKey ? 'redo' : 'undo').click()
  } else if (key === 'f2') {
    e.preventDefault()
    button('new').click()
  } else if (key === 'h' && !e.ctrlKey && !e.metaKey) button('hint').click()
  else if (key === ' ' && onBoard) {
    e.preventDefault()
    button('action').click()
  }
})
restore()
if (multiplayer && /^(#online|#room=|#watch=)/.test(location.hash)) {
  let remoteSpin: number | undefined
  let revision: number | undefined
  online = new Online(state => {
    const before = game
    const landed = revision !== undefined && state.revision === revision + 1 && rolled(before, state.game)
    // Presence updates resend the same position; a roll landing on it carries on.
    if (state.revision === revision && settling?.game === before) settling.game = state.game
    else if (landed) land(before, state.game)
    revision = state.revision
    hold.end()
    stopSpin(dieButton, remoteSpin)
    dieButton.classList.remove('rolling')
    trail = state.trail
    prefs.delay = state.delay
    paused = false
    replace(state.game)
    if (landed) tossDie()
  }, () => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    stopSpin(dieButton, remoteSpin)
    remoteSpin = spinDie()
  }, render)
  online.open(prefs.delay, prefs.theme)
} else {
  if (multiplayer) window.addEventListener('hashchange', () => location.reload())
  render()
}
