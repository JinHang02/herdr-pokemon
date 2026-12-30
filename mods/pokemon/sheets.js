// The strip's layers that have no picture yet, each in a view of its own: Herdr draws that once, not with every step of
// the party, and gives it 50 ms of its own.
import { div, View } from 'gpui-kit'
                                                                        

                                           
import { slack, timed } from './cells.js'
import { safely } from './host.js'
                                          
import { blocksOf, colourOf, heightOf, P, partsOf, runsOf } from './strip.js'
                                     

// Fewer blocks than this cost no more than a view: the stars and clouds, new with every step, stay below it.
const LEAST = 60
// Enough for the landscape and some poses of each of the party.
const MOST = 24

// A view that Herdr stopped shows an error until it is asked for again: so often, for on some computers it never succeeds.
const TRIES = 3

/**
 * `shownIn`: the last drawing of the strip that has it, as Herdr takes a view once in each. `stops`: how often in a row
 * its own drawing was stopped, counted before it as no code can catch that.
 */
                                                                                           

const isSame = (a        , b        ) =>
  a.img === b.img &&
  a.height === b.height &&
  a.tint === b.tint &&
  a.isLand === b.isLand &&
  a.isSlow === b.isSlow &&
  a.part === b.part

const sheet = ({ of }      , more = slack())          =>
  div()
    .relative()
    .size_full()
    .children(
      blocksOf(of).map(([x, y, w, c]) =>
        div()
          .absolute()
          .left(x * P)
          .top(y * P)
          .w(w * P + more)
          .h(P + more)
          .bg(colourOf(c, of.tint)),
      ),
    )

export function createSheets(pictures          ) {
  const slots         = []
  let turn = 0
  let drawing = 0

  function add(cx              , of        ) {
    const slot       = { of, usedAt: 0, shownIn: 0, stops: 0 }
    class Sheet extends View {
               render() {
        return timed('sheet', () => {
          slot.stops++
          pictures.begin()
          const it = sheet(slot)
          pictures.shown()
          slot.stops = 0
          return it
        })
      }
    }
    // Herdr's types call it a constructor.
    slot.entity = (cx                                                 ).new(Sheet)
    slots.push(slot)
    return slot
  }

  return {
    /** Before a scene is drawn; never in a render, where Herdr makes no view. */
    prepare({ layers }        , cx              ) {
      turn++
      for (const [i, layer] of layers.entries()) {
        const { img, tint, isLate } = layer
        const height = heightOf(layer)
        if (isLate || height <= 0 || runsOf(img).length < LEAST) continue
        for (const of of partsOf({ img, height, tint, isLand: i === 0, isSlow: i === 0 && pictures.isSlow() })) {
          const free = slots.filter(s => s.usedAt < turn)
          let slot = free.find(s => isSame(s.of, of))
          if (!slot && slots.length < MOST) slot = add(cx, of)
          else if (!slot && free.length) {
            slot = free.reduce((a, b) => (b.usedAt < a.usedAt ? b : a))
            Object.assign(slot, { of, stops: 0 })
            cx.notify(slot.entity)
          }
          if (slot?.stops) {
            pictures.stopped()
            if (slot.stops < TRIES) cx.notify(slot.entity)
          }
          if (slot) slot.usedAt = turn
        }
      }
    },
    /** To be called for each drawing of the strip. Its answer tells the view of a part, or null for none. */
    drawing() {
      drawing++
      return (of        ) => {
        const slot = slots.find(s => s.shownIn < drawing && isSame(s.of, of))
        if (!slot) return null
        slot.shownIn = drawing
        return slot.entity 
      }
    },
    release() {
      for (const { entity } of slots.splice(0)) safely(() => entity .release())
    },
  }
}
                                                    
