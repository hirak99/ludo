import { seats, palette } from '../engine/types'
import { groups, presets, throttle } from './presets'
import type { Snapshot } from './protocol'

const muteKey = 'ludo.online.mute'

export function reactions(send: (id: number) => void) {
  const button = document.createElement('button')
  button.id = 'react'
  button.type = 'button'
  button.textContent = '💬 React'
  button.hidden = true
  const tray = document.createElement('div')
  tray.id = 'tray'
  tray.popover = 'auto'
  tray.setAttribute('aria-label', 'Reactions')
  button.popoverTargetElement = tray
  const allow = throttle(5)
  let id = 0
  for (const [g, group] of groups.entries()) {
    const row = document.createElement('div')
    row.className = ['emoji', 'praise', 'hurry'][g]
    for (const text of group) {
      const choice = document.createElement('button')
      choice.type = 'button'
      choice.textContent = text
      const n = id++
      choice.onclick = () => {
        if (allow()) send(n)
      }
      row.append(choice)
    }
    tray.append(row)
  }
  let muted = localStorage.getItem(muteKey) === '1'
  const mute = document.createElement('button')
  mute.type = 'button'
  mute.className = 'mute'
  const label = () => (mute.textContent = muted ? '🔕 Unmute reactions' : '🔔 Mute reactions')
  mute.onclick = () => {
    muted = !muted
    localStorage.setItem(muteKey, muted ? '1' : '0')
    label()
  }
  label()
  tray.append(mute)
  document.getElementById('tools')!.append(button)
  document.body.append(tray)
  // Above the player cards, so your own bubbles stay in view.
  tray.addEventListener('toggle', () => {
    if (!tray.matches(':popover-open')) return
    const area = document.getElementById('scores')!.getBoundingClientRect()
    const left = Math.min(area.left, innerWidth - tray.offsetWidth - 8)
    tray.style.left = `${Math.max(8, left)}px`
    tray.style.top = `${Math.max(8, area.top - tray.offsetHeight - 8)}px`
  })

  let waiting: number | undefined
  function nudge(on: boolean) {
    button.classList.toggle('nudge', on)
    tray.classList.toggle('nudge', on)
  }
  return {
    update(s: Snapshot) {
      button.hidden = s.seat === null
      clearTimeout(waiting)
      nudge(false)
      const turn = s.game.turn
      if (s.seat !== null && s.seat !== turn && s.game.players[turn] === 1)
        waiting = window.setTimeout(() => nudge(true), 15000)
    },
    show(s: Snapshot, seat: number, n: number) {
      if ((muted && seat !== s.seat) || !presets[n] || document.hidden) return
      const name = document.querySelectorAll('#players .player b')[seats(s.game).indexOf(seat)]
      const origin = name?.getBoundingClientRect()
      if (!origin?.width) return
      const bubble = document.createElement('div')
      bubble.className = n < groups[0].length ? 'bubble emoji' : 'bubble'
      bubble.setAttribute('role', 'status')
      bubble.textContent = presets[n]
      bubble.style.borderColor = palette[seat]
      document.body.append(bubble)
      const half = bubble.offsetWidth / 2
      const angle = Math.random() * 1.4 - 0.7
      const clamp = (x: number) => Math.max(half + 4, Math.min(innerWidth - half - 4, x))
      const x = clamp(origin.left + origin.width / 2)
      const y = origin.top - 4
      bubble.style.left = `${x}px`
      bubble.style.top = `${y}px`
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches
      const drift = still ? '0px 0px' : `${clamp(x + Math.sin(angle) * 95) - x}px ${-Math.cos(angle) * 95}px`
      bubble.animate(
        { translate: ['0px 0px', drift] },
        { duration: 2200, easing: 'ease-out', fill: 'forwards' },
      )
      bubble.animate({ opacity: [1, 1, 0], offset: [0, 0.6, 1] }, { duration: 2200, fill: 'forwards' }).onfinish =
        () => bubble.remove()
    },
  }
}
