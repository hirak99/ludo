// The rolls in hand, which double as a filter on the moves.
import type { Move } from '../engine/types'
import { miniDie } from './die'

export interface Hand {
  dice: number[]
  // The roll filtered on; zero for none.
  die: number
  selected: number | null
  options: Move[]
  disabled: boolean
  // Rolls that no move can use are greyed, once it is time to move.
  moving: boolean
  bonus: boolean
}

export function renderHand(box: HTMLElement, hand: Hand, choose: (value: number) => void): void {
  box.innerHTML = ''
  for (const value of new Set(hand.dice)) {
    const b = document.createElement('button')
    const count = hand.dice.filter((d) => d === value).length
    b.dataset.value = String(value)
    b.innerHTML = miniDie(value) + (count > 1 ? `<span class="count">×${count}</span>` : '')
    const label = `Roll ${value}${count > 1 ? ` × ${count}` : ''}`
    b.setAttribute('aria-label', label)
    b.title = value === hand.die ? `${label} · Clear filter` : label
    const usable = hand.options.some(
      (m) => m.die === value && (hand.selected === null || m.from === hand.selected),
    )
    b.disabled = hand.disabled || !usable
    // Grey only rolls that cannot be used, not ones that are merely waiting.
    b.classList.toggle('unusable', hand.moving && !usable)
    b.setAttribute('aria-pressed', String(value === hand.die))
    b.onclick = () => {
      const keyboard = b.matches(':focus-visible')
      choose(value)
      if (keyboard) box.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`)?.focus()
    }
    box.append(b)
  }
  if (hand.bonus) box.insertAdjacentHTML('beforeend', '<i class="next-roll" aria-hidden="true">?</i>')
}
