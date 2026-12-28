import type { Rect } from './types'

export const starPath = 'M0-8 1.9-2.6 7.6-2.5 3.1 1 4.7 6.5 0 3.3-4.7 6.5-3.1 1-7.6-2.5-1.9-2.6Z'

export function center({ x, y, w, h }: Rect) { return { x: x + w / 2, y: y + h / 2 } }

export function rect({ x, y, w, h }: Rect, radius: number, attrs: string): string {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${radius}" ${attrs}/>`
}
