import {
  defaults,
  inks,
  mate,
  names,
  over,
  palette,
  seats,
  side,
  standings,
  type Game,
  type Move, type Theme, themes } from './engine/types'
import { applyStyle, boardThemes } from './ui/themes'
import { newGame, pass, play, roll } from './engine/game'
import { chooseMove, legalMoves, skipsLane } from './engine/moves'
import { traceMove, type TrailStep } from './engine/trail'
import { parseSave, validateGame } from './engine/persistence'
import { renderBoard } from './ui/board'
import { changedRules, customRules, dot, instructions, pairDot, preferences, readConfig, settings, setup, speedFor, wireSetup } from './ui/setup'
import { icon } from './ui/icons'
import { award, playerName, podium } from './ui/standings'
import './ui/standings.css'
import { navigate, Online } from './multiplayer/client'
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
// The 320ms toss plus a short pause, before a roll reaches the hand.
const settleMs = 650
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
function pips(value: number) {
  const dots = ['', '5', '19', '159', '1379', '13579', '134679'][value]
  return Array.from(
    { length: 9 },
    (_, i) => `<i>${dots.includes(String(i + 1)) ? '<b></b>' : ''}</i>`,
  ).join('') + `<em class="face" style="--face:${value - 1}"></em>`
}
function miniDie(value: number) {
  return `<span class="mini ${value === 6 ? 'six' : ''}" aria-hidden="true">${pips(value)}</span>`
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
    render()
  }, settleMs)
}
function step() {
  if (standings(game) || (online && !online.mine)) return
  if (online && (game.canRoll || !moves().length)) {
    const { revision, reserved } = online.state!
    online.send({ type: game.canRoll ? 'roll' : 'pass', revision })
    render()
    if (reserved) {
      dieButton.innerHTML = pips(reserved)
      dieButton.classList.toggle('six', reserved === 6)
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
// Holding a manual roll spins the die; the number is still drawn on release.
const holdMs = 100
interface Hold {
  game: Game
  delay?: number
  spin?: number
}
let hold: Hold | null = null
const canHold = () =>
  game.canRoll && !computer() && !over(game) && !dialog.open && !dieButton.disabled
function startHold() {
  if (hold || !canHold()) return
  const current: Hold = { game }
  hold = current
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  current.delay = window.setTimeout(() => {
    if (online?.mine) online.send({ type: 'press', revision: online.state!.revision })
    current.spin = spinDie()
  }, holdMs)
}
// An online room's board is the host's choice and leaves this device's preference alone.
function currentTheme(): Theme {
  return online ? online.state?.theme ?? 'modern' : prefs.theme
}
// The landing tumble belongs to dice that turn.
function tossDie() {
  dieButton.classList.remove('rolling')
  if (!boardThemes[currentTheme()].hold.spin) return
  void dieButton.offsetWidth
  dieButton.classList.add('rolling')
}
function spinDie() {
  const { spin, jitter, tilt, stepMs } = boardThemes[currentTheme()].hold
  let face = game.lastRoll || 6
  dieButton.classList.remove('rolling')
  dieButton.classList.add('held')
  dieButton.classList.toggle('spinning', spin)
  // Faces keep their own pace when the die moves faster than them.
  const faceEvery = Math.max(1, Math.round(90 / stepMs))
  let tick = 0
  let side = 1
  dieButton.style.transitionDuration = `${stepMs}ms`
  return window.setInterval(() => {
    if (tick++ % faceEvery === 0) {
      face = 1 + ((face + Math.floor(Math.random() * 5)) % 6)
      dieButton.classList.toggle('six', face === 6)
      dieButton.innerHTML = pips(face)
    }
    // Wander off center; `translate` and `rotate` compose with the spin's transform.
    const around = (width: number) => Math.round((Math.random() - 0.5) * width)
    dieButton.style.translate = `${around(jitter)}px ${around(jitter)}px`
    // Alternate sides, so it rocks back and forth.
    side = -side
    dieButton.style.rotate = `${Math.round((side * tilt * (1 + Math.random())) / 4)}deg`
  }, stepMs)
}
function stopSpin(timer: number | undefined) {
  clearInterval(timer)
  dieButton.classList.remove('held', 'spinning')
  dieButton.style.translate = ''
  dieButton.style.rotate = ''
  dieButton.style.transitionDuration = ''
}
function endHold() {
  const ended = hold
  hold = null
  clearTimeout(ended?.delay)
  if (ended) stopSpin(ended.spin)
  return ended
}
function cancelHold() {
  if (endHold()?.spin) render()
}
for (const target of [document.querySelector<HTMLElement>('.row')!, actionButton]) {
  target.addEventListener('pointerdown', (e) => {
    if (e.button === 0) startHold()
  })
  // A long press must not open the browser's menu.
  target.addEventListener('contextmenu', (e) => {
    if (hold) e.preventDefault()
  })
}
// A short press is left to the click handlers. Once spinning, releasing anywhere rolls,
// and the click that may follow finds the buttons disabled while the die settles.
window.addEventListener('pointerup', () => {
  const ended = endHold()
  if (!ended?.spin) return
  if (ended.game === game && !dialog.open) step()
  else render()
})
window.addEventListener('pointercancel', cancelHold)
window.addEventListener('blur', cancelHold)
document.addEventListener('keyup', (e) => {
  if (e.key !== ' ' || !hold) return
  e.preventDefault()
  const ended = endHold()!
  if (ended.game === game && !dialog.open) step()
  else render()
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
  const bonus = !landing && game.canRoll && (game.dice.length > 0 || !game.firstMove || !!game.reroll)
  el('turnCard').classList.toggle('bonus', bonus)
  function nextAction(): [string, string] {
    if (waiting) {
      if (online?.state?.offline.includes(turn))
        return [`Waiting for ${online.state.names[turn]} to reconnect…`, 'Offline']
      const reason = game.canRoll ? 'Waiting for roll…' : 'Waiting for move…'
      return [online?.busy ? 'Waiting for server…' : reason, 'Waiting']
    }
    if (landing) return ['Rolling…', 'Rolling…']
    if (bonus) {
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
      const retry = game.firstMove && r.extraThrows & 8
      return [
        retry ? 'No legal moves. Bonus roll next.' : 'No legal moves.',
        automated ? 'Passing…' : 'Pass',
      ]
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
    if (selected !== null)
      return ['Choose a marked destination.', targets.length === 1 ? 'Move' : 'Select target']
    if (options.length === 1) return ['One move available.', 'Move']
    if (die) return [`Roll ${die} · Select a peg.`, 'Select peg']
    const multiple = new Set(options.map((m) => m.die)).size > 1
    return [multiple ? 'Select a peg or a die.' : 'Select a highlighted peg.', 'Select peg']
  }
  // Emphasis follows the phase, for computer turns and auto-play too.
  el('turnCard').classList.toggle('moving', !game.canRoll && options.length > 0)
  const [message, action] = nextAction()
  el('prompt').textContent = message
  actionButton.textContent = action
  dieButton.classList.toggle('six', !game.lastRoll || game.lastRoll === 6)
  dieButton.innerHTML = pips(game.lastRoll || 6)
  // Never use a tap on the die to accept a hint or choose between legal moves.
  dieButton.disabled = waiting || landing || automated || options.length > 1
  const face = game.lastRoll ? `Last roll: ${game.lastRoll}` : 'Die'
  dieButton.title = dieButton.disabled ? face : `${action} · ${face}`
  dieButton.setAttribute('aria-label', dieButton.title)
  pending.innerHTML = ''
  for (const value of new Set(hand)) {
    const b = document.createElement('button')
    const count = hand.filter((d) => d === value).length
    b.innerHTML = miniDie(value) + (count > 1 ? `×${count}` : '')
    const label = `Roll ${value}${count > 1 ? ` × ${count}` : ''}`
    b.setAttribute('aria-label', label)
    b.title = value === die ? `${label} · Clear filter` : label
    b.disabled =
      ai ||
      automated ||
      !options.some((m) => m.die === value && (selected === null || m.from === selected))
    // Grey only rolls that cannot be used, not ones that are merely waiting.
    b.classList.toggle(
      'unusable',
      !landing && !game.canRoll && !options.some((m) => m.die === value && (selected === null || m.from === selected)),
    )
    b.setAttribute('aria-pressed', String(value === die))
    b.onclick = () => {
      const keyboard = b.matches(':focus-visible')
      die = die === value ? 0 : value
      hint = undefined
      render()
      if (keyboard) pending.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`)?.focus()
    }
    pending.append(b)
  }
  if (bonus) pending.insertAdjacentHTML('beforeend', '<i class="next-roll" aria-hidden="true">?</i>')
  actionButton.disabled = waiting || landing || automated || (!ai && !hint && options.length > 1 && targets.length !== 1)
  button('hint').disabled = landing || ai || automated || !options.length
  el('players').classList.toggle('doubles', r.doubles)
  el('players').innerHTML = seats(game)
    .map((c) => {
      const rank = game.winners.indexOf(c)
      const label = game.players[c] === 1 ? 'Human' : 'Computer'
      const placed = rank >= 0 && r.gameType === 1
      const result = placed ? award(rank) : rank >= 0 ? 'Finished' : ''
      const state = c === turn ? 'current' : placed ? `place-${rank + 1}` : ''
      const other = mate(game, c)
      const name = r.doubles
        ? [c, other]
            .map((i) => `<span style="color:${inks[i]}">${names[i]}</span>`)
            .join(`<span style="color:${inks[c]}"> + </span>`)
        : names[c]
      return `<div class="player ${r.doubles ? 'pair' : ''} ${state}" style="--color:${palette[c]}; --color2:${palette[other]}; --yard:${names[c]}">
        ${r.doubles ? pairDot(c, other) : dot(c)}<div><b>${name}</b><small>${label}</small></div>
        <div class="slot">${result}</div></div>`
    })
    .join('')
  if (online?.state) {
    const state = online.state
    const order = seats(game)
    el('players').querySelectorAll('.player').forEach((row, i) => {
      const c = order[i]
      const name = state.names[c]
      if (!name) return
      const heading = row.querySelector('b')!
      const colors = heading.textContent
      heading.textContent = name
      heading.title = name === colors ? name : `${name} · ${colors}`
      heading.style.color = inks[c]
      const label = row.querySelector('small')!
      const offline = state.offline.includes(c)
      label.classList.toggle('offline', offline)
      label.textContent = offline ? 'Offline' : state.seat === c ? 'You' : 'Human'
    })
  }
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
    if (!e.repeat) startHold()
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
  // A roll leaves the turn where it is, but changes what is in hand or how it got there.
  const thrown = (g: Game) => JSON.stringify([g.dice, g.sixes, g.reroll, g.canRoll])
  online = new Online(state => {
    const before = game
    const rolled =
      revision !== undefined && state.revision === revision + 1 &&
      before.canRoll && state.game.turn === before.turn && thrown(state.game) !== thrown(before)
    // Presence updates resend the same position; a roll landing on it carries on.
    if (state.revision === revision && settling?.game === before) settling.game = state.game
    else if (rolled) land(before, state.game)
    revision = state.revision
    endHold()
    stopSpin(remoteSpin)
    dieButton.classList.remove('rolling')
    trail = state.trail
    prefs.delay = state.delay
    paused = false
    replace(state.game)
    if (rolled) tossDie()
  }, () => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    stopSpin(remoteSpin)
    remoteSpin = spinDie()
  }, render)
  online.open(prefs.delay, prefs.theme)
} else {
  if (multiplayer) window.addEventListener('hashchange', () => location.reload())
  render()
}
