// Holding a manual roll shakes the die; the number is still drawn on release.
const holdMs = 100

export interface HoldActions {
  canHold(): boolean
  // Changes when the game does, so that a release does not act on another position.
  position(): unknown
  spin(): number
  stop(timer: number | undefined): void
  roll(): void
  redraw(): void
}

interface Held {
  position: unknown
  delay?: number
  spin?: number
}

export function holdToRoll(targets: HTMLElement[], actions: HoldActions) {
  const dialog = document.querySelector('dialog')!
  let held: Held | null = null

  function start(): void {
    if (held || !actions.canHold()) return
    const current: Held = { position: actions.position() }
    held = current
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    current.delay = window.setTimeout(() => (current.spin = actions.spin()), holdMs)
  }
  function end(): Held | null {
    const ended = held
    held = null
    clearTimeout(ended?.delay)
    if (ended) actions.stop(ended.spin)
    return ended
  }
  function cancel(): void {
    if (end()?.spin) actions.redraw()
  }
  function release(ended: Held): void {
    if (ended.position === actions.position() && !dialog.open) actions.roll()
    else actions.redraw()
  }

  for (const target of targets) {
    target.addEventListener('pointerdown', (e) => {
      if (e.button === 0) start()
    })
    // A long press must not open the browser's menu.
    target.addEventListener('contextmenu', (e) => {
      if (held) e.preventDefault()
    })
  }
  // A short press is left to the click handlers. Once shaking, releasing anywhere rolls,
  // and the click that may follow finds the buttons disabled while the die settles.
  window.addEventListener('pointerup', () => {
    const ended = end()
    if (ended?.spin) release(ended)
  })
  window.addEventListener('pointercancel', cancel)
  window.addEventListener('blur', cancel)
  document.addEventListener('keyup', (e) => {
    if (e.key !== ' ' || !held) return
    e.preventDefault()
    release(end()!)
  })

  return { start, end }
}
