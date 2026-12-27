import type { Config, Game, Move } from '../engine/types'
import type { TrailStep } from '../engine/trail'

export interface Credentials {
  token: string
  hostToken?: string
}
export type Command =
  | { type: 'create'; config: Config; seat: number; name: string; delay: number }
  | { type: 'enter'; id: string; credentials?: Credentials }
  | { type: 'join'; seat: number; name: string }
  | { type: 'start'; revision: number; vacant: Record<number, number> }
  | { type: 'press' | 'roll' | 'pass'; revision: number }
  | { type: 'move'; revision: number; move: Move }

export interface Snapshot {
  type: 'state'
  id: string
  revision: number
  started: boolean
  game: Game
  trail: TrailStep[]
  names: Record<number, string>
  host: number
  seat: number | null
  delay: number
  spinning: boolean
  reserved?: number
}
export type Reply =
  | Snapshot
  | { type: 'credentials'; id: string; credentials: Credentials }
  | { type: 'spin' }
  | { type: 'error'; message: string }
