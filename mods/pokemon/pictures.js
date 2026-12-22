// The strip's pictures, as SVG files for Herdr to show: a scene made of blocks alone costs too much to draw.
                                            
import { colourOf, runsOf } from './strip.js'

// Not under mods/, where every file written makes Herdr load mods again.
// shortcut: Herdr keeps a picture in memory until it quits (4 MB for a landscape on a large window), at most some 50
// landscapes a window width. Draw them in parts should that ever show.
const FOLDER = 'data/pokemon/pictures'
// Fewer blocks than this are cheap enough.
const BLOCKS = 20
// Drawn this often, it is no passing pose, nor a width the window has only while it is dragged.
const DRAWS = 10
// Herdr doesn't say when it has loaded one, and shows nothing until then.
const LOAD_MS = 1000

                        
                                                                                                                    
                                                                                           
                                                                                                  
              
 
                                                                 

/**
 * A picture's side, in pixels. Herdr blurs the edges of one that isn't a whole number of points: an odd one at a zoom of
 * 130%, or one made with that zoom as Herdr gives it, 1.2999999523.
 */
export const sideOf = (n        ) => n + (n % 2)

export function svgOf(img        , scale        , tint         ) {
  const [width, height] = [sideOf(img.width), sideOf(img.height)]
  const shapes = new Map                ()
  for (const [x, y, w, c] of runsOf(img)) {
    const colour = colourOf(c, tint)
    shapes.set(colour, `${shapes.get(colour) ?? ''}M${x} ${y}h${w}v1h-${w}z`)
  }
  const paths = [...shapes].map(([colour, d]) => `<path fill="${colour}" d="${d}"/>`).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(width * scale)}" height="${Math.round(height * scale)}" viewBox="0 0 ${width} ${height}" shape-rendering="crispEdges">${paths}</svg>`
}

/** Keeps the pictures in a folder of their own, emptied first. When it can't be written, all is drawn with blocks. */
export function createPictures(
  { exec, writeTextFile, appHome }                                                                    ,
  now = () => Date.now(),
)           {
  const files = new Map              ()
  const seen = new WeakMap                                                     ()
  // No name is used twice, or Herdr could still show what it was.
  const born = now().toString(36)
  const wanted                 = []
  let count = 0
  let isBroken = false
  const failed = (err         ) => {
    if (!isBroken) console.error(`Pokémon: drawn without pictures: ${err}`)
    isBroken = true
  }
  const emptied = exec('sh', ['-c', 'rm -f "$1"/*.svg', 'sh', `${appHome()}/${FOLDER}`], { timeout: 5000 })
  emptied.catch(failed)

  function fileOf(svg        )       {
    const known = files.get(svg)
    if (known) return known
    const file       = { path: `${FOLDER}/${born}-${count++}.svg`, isWritten: false, shownAt: 0 }
    files.set(svg, file)
    emptied.then(() => writeTextFile(`${appHome()}/${file.path}`, svg, null)).then(() => (file.isWritten = true), failed)
    return file
  }

  return {
    make: () => wanted.shift()?.(),
    of(img, scale, tint) {
      if (isBroken || runsOf(img).length < BLOCKS) return null
      const key = `${scale} ${tint}`
      let known = seen.get(img)
      if (known?.key !== key) seen.set(img, (known = { key, draws: 0 }))
      const it = known
      if (++it.draws === DRAWS) wanted.push(() => (it.file = fileOf(svgOf(img, scale, tint))))
      if (!it.file?.isWritten) return null
      it.file.shownAt ||= now()
      return { path: it.file.path, isLoaded: now() - it.file.shownAt >= LOAD_MS }
    },
  }
}
