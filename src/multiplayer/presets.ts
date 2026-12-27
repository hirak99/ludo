// Only the index travels over the network, so there is no free text to moderate.
// Append new entries at the end of the last group: older pages share these indices.
export const groups = [
  ['👍', '😂', '😮', '😭', '😈'],
  ['Good move!', 'Well played', 'So close!', 'Lucky!'],
  ['Your turn…', 'Any day now 🐢', 'Fell asleep? 😴', 'Revenge is coming 😤'],
]
export const presets = groups.flat()

// Bursts of quick taps, then one a second.
export function throttle(capacity: number) {
  let budget = capacity,
    last = Date.now()
  return () => {
    const now = Date.now()
    budget = Math.min(capacity, budget + (now - last) / 1000)
    last = now
    if (budget < 1) return false
    budget--
    return true
  }
}
