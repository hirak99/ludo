import { colors, defaults, inks, mate, names, palette, side, themes, type Config, type Theme } from '../engine/types'
import { newGame } from '../engine/game'
import { renderBoard } from './board'

export const dot = (c: number) => `<i class="dot" style="--color:${palette[c]}"></i>`
export const pairDot = (c: number, other: number) =>
  `<i class="dot pair" style="--color:${palette[c]}; --color2:${palette[other]}"></i>`
const check = (key: string, text: string, on: boolean) =>
  `<label class="check"><input type="checkbox" name="${key}" ${on ? 'checked' : ''}>${text}</label>`
function select(key: string, label: string, value: number, choices: string[]) {
  return `<label class="control"><span>${label}</span><select name="${key}">${choices.map((item, i) => `<option value="${i}" ${i === value ? 'selected' : ''}>${item}</option>`).join('')}</select></label>`
}
function pegOptions(min: number, max: number, selected: number) {
  return Array.from({ length: max - min + 1 }, (_, i) => {
    const n = min + i
    return `<option${n === selected ? ' selected' : ''}>${n}</option>`
  }).join('')
}
const sixChance = (value: number) => `${Number((value * 100 / 120).toFixed(2))}%`
const dieLabel = (value: number) => sixChance(value) + (value === 20 ? ' · Fair die' : '')
const pegCount = (n: number) => `${n} ${n === 1 ? 'peg' : 'pegs'}`
// The pause before each automatic action, and how much longer pegs take to slide.
const speeds = [
  { label: 'Fast', delay: 650, slide: 1 },
  { label: 'Normal', delay: 1300, slide: 2 },
  { label: 'Slow', delay: 2200, slide: 3 },
]
/** Match any saved pause, including older custom ones, to the nearest speed. */
export function speedFor(delay: number) {
  return speeds.reduce((best, speed) =>
    Math.abs(speed.delay - delay) < Math.abs(best.delay - delay) ? speed : best,
  )
}
export interface Preferences {
  numbers: boolean
  forced: boolean
  autoComputer: boolean
  delay: number
  theme: Theme
}
export const preferences: Preferences =
  { numbers: false, forced: false, autoComputer: true, delay: 1300, theme: 'modern' }

const themeLabels: Record<Theme, string> = { modern: 'Modern', legacy: 'Legacy · 1999', fantasy: 'Unicorns & Dragons',
  invention: 'Age of Invention' }
function themePicker(theme: Theme) {
  const choices = themes.map((t) =>
    `<label><input type="radio" name="theme" value="${t}" ${t === theme ? 'checked' : ''}><span class="thumb" data-theme="${t}"></span><span>${themeLabels[t]}</span></label>`)
  return `<div class="control themes" role="radiogroup" aria-label="Board"><span>Board</span>${choices.join('')}</div>`
}
// Small live boards, so the choices can never fall out of step with the real ones.
function drawThumbnails(form: HTMLFormElement) {
  for (const thumb of form.querySelectorAll<HTMLElement>('.thumb')) {
    thumb.inert = true
    renderBoard(thumb, newGame(defaults), [], null, [], false, [], 1, () => {}, thumb.dataset.theme as Theme)
  }
}
export function settings(g: Config, prefs: Preferences) {
  return `${themePicker(prefs.theme)}
    ${speedPicker(prefs.delay)}
    ${check('numbers', 'Show square numbers', prefs.numbers)}
    <details open><summary>Automatic play</summary>
    ${check('forced', 'Play for me when only one move is possible', prefs.forced)}
    ${check('computer', 'Play computer moves automatically', prefs.autoComputer)}
    <div class="rule-group">Roll automatically for:</div>${colors
      .filter((c) => g.players[c] && side(g, c) === c)
      .map((c) => {
        const other = mate(g, c)
        const label = g.rules.doubles ? `${pairDot(c, other)}${names[c]} + ${names[other]}` : dot(c) + names[c]
        return check(`auto${c}`, label, g.autoRoll[c])
      }).join('')}
    <p>Turn off Auto-play on the main screen to step through rolls and moves manually.</p></details>
    <details open><summary>Players</summary>${controllers(g, false)}
    <p>Switch between human and computer players without restarting.</p></details>
    ${computerStrength(g)}`
}
const maxStrength = 2000
function strengthSlider(c: number, blunder: number) {
  const value = Math.max(100, Math.round((maxStrength - blunder) / 50) * 50)
  return `<div class="strength">
    <label for="skill${c}">${dot(c)}<span>${names[c]}</span></label>
    <output for="skill${c}">${value}</output>
    <input id="skill${c}" name="skill${c}" type="range" min="100" max="${maxStrength}" step="50" value="${value}">
  </div>`
}
function segments(name: string, value: number, choices: [string, number][]) {
  return choices
    .map(
      ([label, v]) =>
        `<label><input type="radio" name="${name}" value="${v}" ${v === value ? 'checked' : ''}><span>${label}</span></label>`,
    )
    .join('')
}
function speedPicker(delay: number) {
  const choices = segments('delay', speedFor(delay).delay, speeds.map((s) => [s.label, s.delay]))
  return `<div class="control seat" role="radiogroup" aria-label="Game speed" style="--seat:var(--ink)">
    <span class="seat-name">Game speed</span><span class="segments">${choices}</span></div>`
}
// UI-only value: the server receives a human seat plus a separate host index.
const you = 3
function seatPicker(c: number, value: number, fresh: boolean, online: boolean) {
  const options: [string, number][] = online
    ? [['You', you], ['Friend', 1], ['<span class="full-cpu">Computer</span><span class="short-cpu">CPU</span>', 2]]
    : [['Human', 1], ['Computer', 2]]
  if (fresh) options.unshift(['Off', 0])
  const choices = segments(`player${c}`, value, options)
  return `<div class="control seat" data-seat="${c}" role="radiogroup" aria-label="${names[c]}" style="--seat:${inks[c]}">
    <span class="seat-name">${dot(c)}${names[c]}</span><span class="segments">${choices}</span></div>`
}
function controllers(g: Config, fresh: boolean, online = false) {
  return `<div id="controllers" class="${online ? 'online-seats' : ''}">${colors.map((c) =>
    seatPicker(c, online && c === 0 ? you : g.players[c], fresh, online),
  ).join('')}</div>`
}
function computerStrength(g: Config) {
  return `<details><summary>Computer strength</summary>
    <p>Higher values make the computer play stronger moves. At 2000, it always chooses a move it considers best.</p>
    ${colors.map((c) => strengthSlider(c, g.blunder[c])).join('')}
    <div class="control"><small>100 · Weaker</small><small>Stronger · 2000</small></div>
    <button type="button" class="option" id="setAll">Set all to 1000</button></details>`
}
export function setup(g: Config, online = false, theme: Theme = 'modern') {
  const r = g.rules
  return `${select('mode', 'Play style', r.doubles ? 2 : r.partner ? 1 : 0, ['Individual', 'Allies · separate turns', 'Doubles · shared turns'])}
    ${select('partner', 'Red partners with', r.partner || 2, names)}
    ${online ? themePicker(theme) : ''}
    ${controllers(g, true, online)}${computerStrength(g)}
    <details><summary>Game rules</summary>
    ${select('type', 'Game type', r.gameType - 1, ['Classic', 'Elimination'])}
    <label class="control">Pegs per color<select name="total">${pegOptions(1, 4, r.totalPegs)}</select></label>
    <label class="control">Pegs starting on track<select name="start">${pegOptions(0, r.totalPegs, r.pegsOnStart)}</select></label>
    ${select('stars', 'Safe squares', r.ignoreStars, ['All stars', 'Starting squares only', 'Stars except starting squares', 'None'])}
    ${check('jump', 'Allow pegs to jump over enemy pairs', r.jumpDouble)}
    ${check('kill', 'Require a capture before your last peg can enter the home lane', r.killForHome)}
    </details><details><summary>Rolls & turns</summary>
    <div class="rule-group">Earn an extra roll when you…</div>
    ${['Roll a six', 'Capture an opponent’s peg', 'Bring a peg to the center'].map((label, i) => check('bonus' + i, label, !!(r.extraThrows & (1 << i)))).join('')}
    <div class="rule-group">Special rules</div>
    <div id="sixRule">${check('discard', 'Discard three consecutive sixes and roll again', r.discard3Sixes)}</div>
    ${check('bonus3', 'Keep rolling until you can make your first move of the turn', !!(r.extraThrows & 8))}</details>
    <details><summary>Dice probability</summary>
    <div class="probability">
      <label for="bias">Chance of rolling a six</label>
      <output for="bias">${dieLabel(r.probOfSix)}</output>
      <input id="bias" name="bias" type="range" min="1" max="119" value="${r.probOfSix}">
    </div>
    <button type="button" class="option" id="fairDie">Reset to fair die</button></details>`
}
export function wireSetup(form: HTMLFormElement, g: Config, fresh: boolean) {
  drawThumbnails(form)
  const field = (name: string) => form.elements.namedItem(name) as HTMLSelectElement
  const sliders = form.querySelectorAll<HTMLInputElement>('.strength input')
  const setAll = form.querySelector<HTMLButtonElement>('#setAll')!
  let strength = '1000'
  function update(slider: HTMLInputElement) {
    slider.dataset.edited = 'true'
    slider.previousElementSibling!.textContent = slider.value
  }
  for (const slider of sliders) {
    slider.oninput = () => {
      update(slider)
      strength = slider.value
      setAll.textContent = `Set all to ${strength}`
    }
  }
  setAll.onclick = () => {
    for (const slider of sliders) {
      slider.value = strength
      update(slider)
    }
  }
  const onlineSeats = form.querySelector<HTMLElement>('.online-seats')
  let hostColor = 0
  function change() {
    const mode = fresh ? +field('mode').value : g.rules.doubles ? 2 : g.rules.partner ? 1 : 0
    const partner = fresh ? +field('partner').value : g.rules.partner
    if (fresh) {
      field('partner').options[0].disabled = true
      field('partner').closest('label')!.hidden = mode === 0
    }
    const hostSeat = mode === 2 ? Math.min(hostColor, hostColor ^ partner) : hostColor
    for (const c of colors) {
      const player = form.elements.namedItem('player' + c) as RadioNodeList
      const row = form.querySelector<HTMLElement>(`[data-seat="${c}"]`)!
      const other = c ^ partner
      const hidden = (mode === 2 && c > other) || (!fresh && !g.players[c])
      row.hidden = hidden
      const group = field('skill' + c).closest<HTMLElement>('.strength')!
      group.hidden = hidden
      const name = names[c] + (mode === 2 ? ' + ' + names[other] : '')
      group.querySelector('span')!.textContent = name
      const marker = mode === 2 ? pairDot(c, other) : dot(c)
      group.querySelector('.dot')!.outerHTML = marker
      row.querySelector('.seat-name')!.innerHTML = marker + name
      row.setAttribute('aria-label', name)
      if (onlineSeats) {
        if (c === hostSeat) player.value = String(you)
        else if (+player.value === you) player.value = '1'
        for (const input of row.querySelectorAll('input')) {
          input.disabled = (c === hostSeat && +input.value !== you) || (!!mode && input.value === '0')
        }
      } else if (fresh) row.querySelector<HTMLInputElement>('input[value="0"]')!.disabled = !!mode
      if (mode && !+player.value) player.value = onlineSeats ? '1' : '2'
    }
  }
  if (onlineSeats) onlineSeats.onchange = (event) => {
    const input = event.target as HTMLInputElement
    if (+input.value !== you) return
    hostColor = Number(input.closest<HTMLElement>('[data-seat]')!.dataset.seat)
    change()
  }
  if (fresh) {
    const six = form.querySelector<HTMLInputElement>('[name="bonus0"]')!
    const updateSix = () => { form.querySelector<HTMLElement>('#sixRule')!.hidden = !six.checked }
    six.onchange = updateSix
    updateSix()
    const bias = form.querySelector<HTMLInputElement>('#bias')!
    const updateBias = () => {
      const label = dieLabel(bias.valueAsNumber)
      form.querySelector<HTMLOutputElement>('output[for="bias"]')!.value = label
      bias.setAttribute('aria-valuetext', label)
    }
    bias.oninput = updateBias
    form.querySelector<HTMLButtonElement>('#fairDie')!.onclick = () => {
      bias.value = '20'
      updateBias()
    }
    updateBias()
    const total = field('total')
    const start = field('start')
    total.onchange = () => {
      const max = Number(total.value)
      start.innerHTML = pegOptions(0, max, Math.min(Number(start.value), max))
    }
    field('mode').onchange = change
    field('partner').onchange = change
  }
  change()
}
export function readOnlineSeat(form: HTMLFormElement) {
  const seat = form.querySelector<HTMLElement>(`.online-seats [data-seat]:has(input[value="${you}"]:checked)`)
  if (!seat) throw Error('Choose your seat.')
  return Number(seat.dataset.seat)
}
export function readConfig(form: HTMLFormElement, g: Config, prefs?: Preferences): Config {
  const data = new FormData(form)
  const num = (key: string) => Number(data.get(key))
  const config: Config = { rules: { ...g.rules }, players: [], blunder: [], autoRoll: [] }
  if (!prefs) {
    const r = config.rules
    r.partner = num('mode') ? num('partner') : 0
    r.doubles = num('mode') === 2
    r.gameType = num('type') + 1
    r.totalPegs = num('total')
    r.pegsOnStart = num('start')
    if (r.pegsOnStart > r.totalPegs) throw Error('The starting count exceeds the number of pegs.')
    r.probOfSix = num('bias')
    r.ignoreStars = num('stars')
    r.jumpDouble = data.has('jump')
    r.killForHome = data.has('kill')
    r.discard3Sixes = data.has('discard')
    r.extraThrows = colors.reduce((mask, i) => mask | (Number(data.has('bonus' + i)) << i), 0)
  }
  for (const c of colors) {
    const seat = side(config, c)
    const player = num('player' + seat)
    config.players[c] = player === you ? 1 : player
    // Keep older saves' off-step or out-of-range values until explicitly edited.
    const slider = form.elements.namedItem('skill' + seat) as HTMLInputElement
    config.blunder[c] = slider.dataset.edited ? maxStrength - slider.valueAsNumber : g.blunder[seat]
    config.autoRoll[c] = prefs
      ? data.has('auto' + seat)
      : g.players[seat] === config.players[c]
        ? g.autoRoll[seat]
        : config.players[c] === 2
  }
  if (config.players.filter(Boolean).length < 2) throw Error('Choose at least two players.')
  if (prefs)
    Object.assign(prefs, {
      numbers: data.has('numbers'),
      forced: data.has('forced'),
      autoComputer: data.has('computer'),
      delay: num('delay'),
      theme: data.get('theme') as Theme,
    })
  return config
}
export function changedRules({ rules: r }: Config) {
  const base = defaults.rules
  const bonuses = ['six', 'capture', 'center'].flatMap((label, i) => {
    const bit = 1 << i
    const on = !!(r.extraThrows & bit)
    return on === !!(base.extraThrows & bit) ? [] : [`${on ? 'Bonus' : 'No bonus'} on ${label}`]
  })
  return [
    r.gameType !== base.gameType && 'Elimination',
    r.totalPegs !== base.totalPegs && pegCount(r.totalPegs),
    r.pegsOnStart !== base.pegsOnStart && `${r.pegsOnStart} on track at start`,
    ['', 'Safe: starts only', 'Safe: other stars only', 'No safe stars'][r.ignoreStars],
    r.jumpDouble && 'Pairs can be jumped',
    r.killForHome && 'Capture before last peg enters home lane',
    r.probOfSix !== base.probOfSix && `Six chance: ${sixChance(r.probOfSix)}`,
    ...bonuses,
    !!(r.extraThrows & 8) && 'Retry if unable to move',
    // Without a bonus on six, three in a row cannot happen.
    r.discard3Sixes !== base.discard3Sixes && !!(r.extraThrows & 1) && 'Three sixes kept',
  ].filter((item): item is string => !!item)
}
export function customRules(g: Config) {
  const layout = g.rules.doubles ? 'Doubles' : g.rules.partner ? 'Allies' : ''
  return [layout, ...changedRules(g)].filter(Boolean)
}
export function instructions(g: Config) {
  const r = g.rules
  const bonuses = ['roll a six', 'capture an opponent’s peg', 'bring a peg to the center'].filter(
    (_, i) => r.extraThrows & (1 << i),
  )
  const safe = ['All stars are safe.', 'Only starting squares are safe.', 'All stars except starting squares are safe.', 'No squares are safe.'][r.ignoreStars]
  const start = r.pegsOnStart ? `Each color starts with ${pegCount(r.pegsOnStart)} on the track. ` : ''
  const custom = customRules(g)
  return `${custom.length ? `<p class="custom-rules"><b>Custom rules:</b> ${custom.join(' · ')}</p>` : ''}<b>${r.gameType === 1 ? 'Classic' : 'Elimination'} · ${pegCount(r.totalPegs)} per color</b>
    <p>${start}Tap the big die to roll, pass or make the only legal move. When there’s a choice, use the board. Roll a six to bring a peg out. Complete all rolls, then select a peg. The numbers on its destinations show which roll each move spends. Tap a destination to move. If two rolls reach it, choose one in the dialog. You can also tap a small die to filter moves and tap it again to clear the filter. With Auto-play on, turns with no legal moves pass automatically. Otherwise, tap Pass or the big die.</p>
    <p>Travel clockwise. At your color’s lane, turn toward the center or go around again. Finish by exact roll.${r.killForHome ? ' Your last peg on the outer track needs a capture by your side to enter the lane.' : ''}</p>
    <b>Pairs & captures</b><p>Move a pair half the distance of an even roll. Land on exactly as many opposing pegs as you moved to ${r.gameType === 1 ? 'send them back to their yard' : 'remove them permanently'}. ${safe}${!r.jumpDouble ? ' Single pegs cannot jump enemy pairs on unsafe squares.' : ''}</p>
    ${r.partner ? `<p>Red and ${names[mate(g, 0)]} are partners; the other two colors are allied. ${r.doubles ? 'Each side moves both colors and ranks together.' : 'Each color moves and ranks separately.'}</p>` : ''}
    <b>Rolls & turns</b><p>${bonuses.length ? 'Roll again when you ' + new Intl.ListFormat('en', { type: 'disjunction' }).format(bonuses) + '.' : 'No bonus rolls.'}
    ${r.discard3Sixes && r.extraThrows & 1 ? 'Discard three consecutive sixes and roll again.' : ''}
    ${r.extraThrows & 8 ? 'If you haven’t moved yet this turn and no move is possible, roll again until you can move.' : ''}
    Chance of rolling a six: ${dieLabel(r.probOfSix)}.</p>
    <p>${r.gameType === 1 ? 'Finish all your pegs first to win. When only one side remains, the podium shows the final places. Choose Continue playing to finish the remaining pegs.' : 'Rank by pegs finished. A side with no pegs left in play is done. Standings are final only after all sides finish.'}</p>
    <details class="shortcuts"><summary>Keyboard shortcuts</summary><p>Space: next action · H: hint · Ctrl+Z: undo · Ctrl+Shift+Z: redo · F2: new game. Undo pauses automatic play.</p></details>`
}
