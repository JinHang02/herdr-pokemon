// A stand-in, replaced at the merge by the one that draws the fight: it only keeps the time.
                                             
                                     

                                               
const LAND = 8

export const startPlay = (play      )          => ({ play, t: 0 })

export function stepPlay(
  status        ,
  { play, t }         ,
  _widths          ,
  _width        ,
)                                                                 {
  const lands = play.kind === 'get-up' ? play.actors.length : 1
  if (t + 1 > lands * LAND) return { playing: null, status, event: 'over' }
  return { playing: { play, t: t + 1 }, status, ...((t + 1) % LAND === 0 && { event: 'landed'          }) }
}
