export const colors = [0, 1, 2, 3]
export const themes = ['modern', 'legacy', 'fantasy', 'invention'] as const
export type Theme = (typeof themes)[number]
export const names = ['Red', 'Green', 'Yellow', 'Blue']
export const palette = ['#d44842', '#148460', '#e6a51c', '#3475c9']
export const inks = ['#ac332e', '#09694b', '#855500', '#275da1']
export interface Rules {
  gameType: number // 1 classic, 2 elimination
  extraThrows: number // 1 six, 2 capture, 4 finish, 8 no move
  discard3Sixes: boolean
  jumpDouble: boolean
  ignoreStars: number
  killForHome: boolean
  probOfSix: number // out of 120
  totalPegs: number
  pegsOnStart: number
  partner: number // Red's partner; 0 none
  doubles: boolean
}
export interface Config {
  rules: Rules
  players: number[] // 0 off, 1 human, 2 computer; both colors assigned in doubles
  blunder: number[]
  autoRoll: boolean[]
}
export interface Game extends Config {
  pegs: number[][] // 4x4, 255 absent
  kills: number[]
  turn: number
  winners: number[] // ordered, lowest member represents doubles
  continued?: boolean // remaining Classic seat chose to finish after the podium
  dice: number[]
  canRoll: boolean
  reroll?: 'retry' | 'discard' // These bonus rolls can look like a fresh turn with an empty hand.
  sixes: number
  firstMove: boolean
  lastRoll: number // 0 initially
}
export interface Move {
  from: number
  to: number
  die: number
  colors: number[]
}
export function mate(g: Config, c: number) {
  return c ^ g.rules.partner
}
export function side(g: Config, c: number) {
  return g.rules.doubles ? Math.min(c, mate(g, c)) : c
}
export function seats(g: Config) {
  return colors.filter((c) => g.players[c] && side(g, c) === c)
}
export function over(g: Game) {
  return g.winners.length === seats(g).length
}
// The last Classic seat is ranked, not finished. Never add it to the engine's winners early.
export function standings(g: Game): number[] | null {
  if (over(g)) return [...g.winners]
  if (g.rules.gameType !== 1 || g.continued || !g.winners.length) return null
  const remaining = seats(g).filter((c) => !g.winners.includes(c))
  return remaining.length === 1 ? [...g.winners, ...remaining] : null
}
// Computer seats that someone arriving after the start may play instead.
export function takeable(g: Game) {
  return standings(g) ? [] : seats(g).filter((c) => g.players[c] === 2 && !g.winners.includes(c))
}
export function star(g: Config, p: number) {
  return (
    p < 52 &&
    ((p % 13 === 8 && !(g.rules.ignoreStars & 2)) || (p % 13 === 3 && !(g.rules.ignoreStars & 1)))
  )
}
export const defaults: Config = {
  rules: {
    gameType: 1,
    extraThrows: 7,
    discard3Sixes: true,
    jumpDouble: false,
    ignoreStars: 0,
    killForHome: false,
    probOfSix: 20,
    totalPegs: 4,
    pegsOnStart: 0,
    partner: 0,
    doubles: false,
  },
  players: [1, 0, 2, 0],
  blunder: [1000, 1000, 1000, 1000],
  autoRoll: [false, true, true, true],
}
