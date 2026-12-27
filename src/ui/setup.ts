import { colors, defaults, inks, mate, names, palette, side, type Config } from '../engine/types'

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
function number(key: string, label: string, value: number, min: number, max: number) {
  return `<label class="control">${label}<input name="${key}" type="number" min="${min}" max="${max}" value="${value}" required></label>`
}
// The pause before each automatic action, and how much longer pegs take to slide.
const speeds = [
  { label: 'Normal', delay: 650, slide: 1 },
  { label: 'Slow', delay: 1300, slide: 2 },
  { label: 'Slower', delay: 2200, slide: 3 },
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
}
export const preferences: Preferences = { numbers: false, forced: false, autoComputer: true, delay: 650 }

export function settings(g: Config, prefs: Preferences) {
  return `${check('numbers', 'Show board numbers', prefs.numbers)}${check('forced', 'Play the only legal human move automatically', prefs.forced)}
    ${check('computer', 'Play computer moves automatically', prefs.autoComputer)}
    ${speedPicker(prefs.delay)}
    <details open><summary>Roll automatically</summary>${colors
      .filter((c) => g.players[c] && side(g, c) === c)
      .map((c) => check(`auto${c}`, names[c], g.autoRoll[c]))
      .join('')}</details>
    <p>Turn Auto-play off to step through rolls and moves manually. Turning it back on restores these settings.</p>
    ${controllers(g, false)}`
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
function seatPicker(c: number, value: number) {
  const choices = segments(`player${c}`, value, [['Off', 0], ['Human', 1], ['Computer', 2]])
  return `<div class="control seat" data-seat="${c}" role="radiogroup" aria-label="${names[c]}" style="--seat:${inks[c]}">
    <span class="seat-name">${dot(c)}${names[c]}</span><span class="segments">${choices}</span></div>`
}
function controllers(g: Config, fresh: boolean) {
  return `<div id="controllers">${colors.map((c) => seatPicker(c, g.players[c])).join('')}</div>
    <details><summary>Computer strength</summary>
    <p>Higher values make the computer play stronger moves. At 2000, it always chooses a move it considers best.</p>
    ${colors.map((c) => strengthSlider(c, g.blunder[c])).join('')}
    <div class="control"><small>100 · Weaker</small><small>Stronger · 2000</small></div>
    <button type="button" class="option" id="setAll">Set all to 1000</button></details>
    ${fresh ? '' : '<p>Change who controls active colors without restarting. Rule changes require a new game.</p>'}`
}
export function setup(g: Config) {
  const r = g.rules
  return `${select('mode', 'Play style', r.doubles ? 2 : r.partner ? 1 : 0, ['Individual', 'Allies · separate turns', 'Doubles · shared turns'])}
    ${select('partner', 'Red partners with', r.partner || 2, names)}
    ${controllers(g, true)}
    <details><summary>Game rules</summary>
    ${select('type', 'Game', r.gameType - 1, ['Classic', 'Elimination'])}
    <label class="control">Pegs per color<select name="total">${pegOptions(1, 4, r.totalPegs)}</select></label>
    <label class="control">Already on track<select name="start">${pegOptions(0, r.totalPegs, r.pegsOnStart)}</select></label>
    ${select('stars', 'Safe squares', r.ignoreStars, ['All stars', 'Starts only', 'Other stars', 'None'])}
    ${check('jump', 'Allow jumping opposing pairs', r.jumpDouble)}${check('kill', 'Require a capture before the last peg leaves the main track', r.killForHome)}
    </details><details><summary>Dice & bonus rolls</summary>
    ${number('bias', 'Chance of six (out of 120)', r.probOfSix, 1, 119)}
    <p>20 gives a fair die. Roll again after:</p>
    ${['Rolling a six', 'Capturing', 'Reaching the center', 'No possible opening move'].map((label, i) => check('bonus' + i, label, !!(r.extraThrows & (1 << i)))).join('')}
    ${check('discard', 'Discard three consecutive sixes', r.discard3Sixes)}</details>`
}
export function wireSetup(form: HTMLFormElement, g: Config, fresh: boolean) {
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
  function change() {
    const mode = fresh ? +field('mode').value : g.rules.doubles ? 2 : g.rules.partner ? 1 : 0
    const partner = fresh ? +field('partner').value : g.rules.partner
    if (fresh) {
      field('partner').options[0].disabled = true
      field('partner').closest('label')!.hidden = mode === 0
    }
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
      row.querySelector<HTMLInputElement>('input[value="0"]')!.disabled = !!mode || !fresh
      if (mode && !+player.value) player.value = '2'
    }
  }
  if (fresh) {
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
    config.players[c] = num('player' + seat)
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
    })
  return config
}
export function changedRules({ rules: r }: Config) {
  const base = defaults.rules
  const bonuses = ['six', 'capture', 'center', 'no-move'].flatMap((label, i) => {
    const bit = 1 << i
    const on = !!(r.extraThrows & bit)
    return on === !!(base.extraThrows & bit) ? [] : [`${on ? 'Bonus' : 'No bonus'} on ${label}`]
  })
  return [
    r.gameType !== base.gameType && 'Elimination',
    r.totalPegs !== base.totalPegs && `${r.totalPegs} ${r.totalPegs === 1 ? 'peg' : 'pegs'}`,
    r.pegsOnStart !== base.pegsOnStart && `${r.pegsOnStart} on track at start`,
    ['', 'Safe: starts only', 'Safe: other stars only', 'No safe stars'][r.ignoreStars],
    r.jumpDouble && 'Pairs can be jumped',
    r.killForHome && 'Capture to finish',
    r.probOfSix !== base.probOfSix && `Six ${r.probOfSix}/120`,
    ...bonuses,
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
  const bonuses = ['a six', 'a capture', 'reaching the center', 'no opening move'].filter(
    (_, i) => r.extraThrows & (1 << i),
  )
  const custom = customRules(g)
  return `${custom.length ? `<p class="custom-rules"><b>Custom rules:</b> ${custom.join(' · ')}</p>` : ''}<b>${r.gameType === 1 ? 'Classic' : 'Elimination'} · ${r.totalPegs} pegs per color</b>
    <p>Tap the big die to roll, pass or make the only legal move. When there’s a choice, use the board. Roll a six to bring a peg out. Complete all rolls, then select a peg. The numbers on its destinations show which roll each move spends. Tap a destination to move. If two rolls reach it, choose one in the dialog. You can also tap a small die to filter moves and tap it again to clear the filter. With Auto-play on, turns with no legal moves pass automatically. Otherwise, tap Pass or the big die.</p>
    <p>Travel clockwise. At your color’s lane, turn toward the center or go around again. Finish by exact roll.${r.killForHome ? ' Your last peg on the outer track needs a capture by your side to enter the lane.' : ''}</p>
    <b>Pairs & captures</b><p>Move a pair half the distance of an even roll. Land on exactly as many opposing pegs as you moved to ${r.gameType === 1 ? 'send them back to their yard' : 'remove them permanently'}. Stars protect pegs.${!r.jumpDouble ? ' Single pegs cannot jump enemy pairs outside stars.' : ''}</p>
    ${r.partner ? `<p>Red and ${names[mate(g, 0)]} are partners; the other two colors are allied. ${r.doubles ? 'Each side moves both colors and ranks together.' : 'Each color moves and ranks separately.'}</p>` : ''}
    <b>Bonus rolls</b><p>${bonuses.length ? 'Roll again after ' + bonuses.join(', ') + '.' : 'No bonuses.'} ${r.discard3Sixes && r.extraThrows & 1 ? 'Three consecutive sixes are discarded.' : ''} Six chance: ${r.probOfSix}/120.</p>
    <p>${r.gameType === 1 ? 'Finish all your pegs first to win. When only one side remains, the podium shows the final places. Choose Continue playing to finish the remaining pegs.' : 'Rank by pegs finished. A side with no pegs left in play is done. Standings are final only after all sides finish.'}</p>
    <details class="shortcuts"><summary>Keyboard shortcuts</summary><p>Space: next action · H: hint · Ctrl+Z: undo · Ctrl+Shift+Z: redo · F2: new game. Undo pauses automatic play.</p></details>`
}
