import type { Config, Game, Move, Theme } from '../engine/types'
import type { TrailStep } from '../engine/trail'

export interface Credentials {
  token: string
  hostToken?: string
}
export type Command =
  | { type: 'create'; config: Config; seat: number; name: string; delay: number; theme?: Theme; reactions?: boolean }
  | { type: 'enter'; id: string; credentials?: Credentials; reactions?: boolean }
  | { type: 'react'; id: number }
  | { type: 'join'; seat: number; name: string }
  | { type: 'replace'; seat: number; revision: number }
  | { type: 'start'; revision: number; vacant: Record<number, number> }
  | { type: 'press' | 'roll' | 'pass'; revision: number }
  | { type: 'move'; revision: number; move: Move }

export interface Presence {
  offline: number[]
  replaceable: number[]
  host: number
}
export interface Snapshot extends Presence {
  type: 'state'
  id: string
  watchId: string
  revision: number
  started: boolean
  game: Game
  trail: TrailStep[]
  names: Record<number, string>
  seat: number | null
  delay: number
  theme?: Theme
  spinning: boolean
  reserved?: number
}
export type Reply =
  | Snapshot
  | { type: 'credentials'; id: string; credentials: Credentials }
  | ({ type: 'presence' } & Presence)
  | { type: 'spin' }
  | { type: 'react'; seat: number; id: number }
  | { type: 'error'; message: string }
