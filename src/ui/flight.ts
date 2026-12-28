// Short overlays showing where a roll went. They sit on the page, so re-drawing the card leaves them be.
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** A copy of a die in hand, placed over the original and free of the card's layout. */
function lift(mini: HTMLElement): HTMLElement {
  const { x, y } = mini.getBoundingClientRect()
  const { width, height, padding, gap } = getComputedStyle(mini)
  const copy = mini.cloneNode(true) as HTMLElement
  Object.assign(copy.style, { width, height, padding, gap, left: `${x}px`, top: `${y}px` })
  copy.classList.add('loose')
  return copy
}

/** Glides the landed die into its place in the hand. */
export function flyToHand(die: HTMLElement, hand: HTMLElement, value: number): void {
  const button = hand.querySelector<HTMLElement>(`button[data-value="${value}"]`)
  const mini = button?.querySelector<HTMLElement>('.mini')
  if (!button || !mini || still()) return
  const from = die.getBoundingClientRect()
  const to = mini.getBoundingClientRect()
  const copy = lift(mini)
  document.body.append(copy)
  // A first die of its value appears on arrival; a repeat only gains its count then.
  const arriving = button.querySelector<HTMLElement>('.count') ?? mini
  arriving.style.opacity = '0'
  const dx = from.x + from.width / 2 - (to.x + to.width / 2)
  const dy = from.y + from.height / 2 - (to.y + to.height / 2)
  copy.animate(
    [{ transform: `translate(${dx}px, ${dy}px) scale(${from.width / to.width})` }, { transform: 'none' }],
    { duration: 280, easing: 'ease-in-out' },
  ).onfinish = () => {
    copy.remove()
    arriving.style.opacity = ''
  }
}

/**
 * Takes the sixes in hand before they are discarded. Call the result once the hand has been redrawn, to burst
 * them.
 */
export function burstSixes(hand: HTMLElement): () => void {
  const mini = hand.querySelector<HTMLElement>('button[data-value="6"] .mini')
  if (!mini || still()) return () => {}
  const { x, y, width, height } = mini.getBoundingClientRect()
  const copies = [lift(mini), lift(mini)]
  return () => {
    copies.forEach((copy, i) => {
      const side = i ? 1 : -1
      document.body.append(copy)
      copy.animate(
        [
          { transform: 'none', opacity: 1, filter: 'blur(0)' },
          { transform: `translate(${side * 6}px, -2px) scale(1.35) rotate(${side * 8}deg)`, opacity: 1, offset: 0.3 },
          { transform: `translate(${side * 22}px, -8px) scale(1.9) rotate(${side * 30}deg)`, opacity: 0, filter: 'blur(4px)' },
        ],
        { duration: 650, easing: 'ease-out', fill: 'forwards' },
      ).onfinish = () => copy.remove()
    })
    for (let i = 0; i < 10; i++) {
      const spark = document.createElement('i')
      spark.className = 'spark'
      Object.assign(spark.style, { left: `${x + width / 2 - 3}px`, top: `${y + height / 2 - 3}px` })
      document.body.append(spark)
      const angle = (i / 10) * 2 * Math.PI
      const reach = i % 2 ? 26 : 40
      spark.animate(
        [
          { transform: 'none', opacity: 1 },
          { transform: `translate(${Math.cos(angle) * reach}px, ${Math.sin(angle) * reach}px) scale(0.2)`, opacity: 0 },
        ],
        { duration: 550, delay: 120, easing: 'ease-out', fill: 'both' },
      ).onfinish = () => spark.remove()
    }
  }
}
