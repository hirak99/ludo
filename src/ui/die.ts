// How a die is drawn, and how the big one moves.
import type { BoardTheme } from './themes/types'

export function pips(value: number): string {
  const dots = ['', '5', '19', '159', '1379', '13579', '134679'][value]
  return (
    Array.from({ length: 9 }, (_, i) => `<i>${dots.includes(String(i + 1)) ? '<b></b>' : ''}</i>`).join('') +
    `<em class="face" style="--face:${value - 1}"></em>`
  )
}

export function miniDie(value: number): string {
  return `<span class="mini ${value === 6 ? 'six' : ''}" aria-hidden="true">${pips(value)}</span>`
}

export function showFace(die: HTMLElement, value: number): void {
  die.classList.toggle('six', value === 6)
  die.innerHTML = pips(value)
}

// Dice that turn while held also tumble when they land.
export function toss(die: HTMLElement, hold: BoardTheme['hold']): void {
  die.classList.remove('rolling')
  if (!hold.spin) return
  void die.offsetWidth
  die.classList.add('rolling')
}

/** Shakes the die, changing faces, until stopSpin is given the returned timer. */
export function startSpin(die: HTMLElement, hold: BoardTheme['hold'], face: number): number {
  const { spin, jitter, tilt, stepMs } = hold
  die.classList.remove('rolling')
  die.classList.add('held')
  die.classList.toggle('spinning', spin)
  // Faces keep their own pace when the die moves faster than them.
  const faceEvery = Math.max(1, Math.round(90 / stepMs))
  let tick = 0
  let side = 1
  die.style.transitionDuration = `${stepMs}ms`
  return window.setInterval(() => {
    if (tick++ % faceEvery === 0) {
      face = 1 + ((face + Math.floor(Math.random() * 5)) % 6)
      showFace(die, face)
    }
    // Wander off center; `translate` and `rotate` compose with the spin's transform.
    const around = (width: number) => Math.round((Math.random() - 0.5) * width)
    die.style.translate = `${around(jitter)}px ${around(jitter)}px`
    // Alternate sides, so it rocks back and forth.
    side = -side
    die.style.rotate = `${Math.round((side * tilt * (1 + Math.random())) / 4)}deg`
  }, stepMs)
}

export function stopSpin(die: HTMLElement, timer: number | undefined): void {
  clearInterval(timer)
  die.classList.remove('held', 'spinning')
  die.style.translate = ''
  die.style.rotate = ''
  die.style.transitionDuration = ''
}
