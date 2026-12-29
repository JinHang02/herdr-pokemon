// A stand-in, replaced at the merge by the one that draws the fight: it only keeps the time.
import type { Play, PlayEvent } from './bout'
import type { Status } from './scene'

export type Playing = { play: Play; t: number }
const LAND = 8

export const startPlay = (play: Play): Playing => ({ play, t: 0 })

export function stepPlay(
  status: Status,
  { play, t }: Playing,
  _widths: number[],
  _width: number,
): { playing: Playing | null; status: Status; event?: PlayEvent } {
  const lands = play.kind === 'get-up' ? play.actors.length : 1
  if (t + 1 > lands * LAND) return { playing: null, status, event: 'over' }
  return { playing: { play, t: t + 1 }, status, ...((t + 1) % LAND === 0 && { event: 'landed' as const }) }
}
