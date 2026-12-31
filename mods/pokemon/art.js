// The windows' large pictures of Pokémon and items: downloaded once one is to be seen, kept in data/, and put for
// Herdr into SVG files as large as they are shown, or each would take twelve times the memory. Where there is no large
// picture of a Pokémon's own form, its small one from the strip stands for it.
                                     

import { SPECIES } from './game/species-data.js'
import { parseAnsi } from './game/sprite.js'
                                            
import { COMMIT, FEMALE, FORMS, ITEMS } from './art-forms.js'
import { steady } from './host.js'
                                     
import { FOLDER, folderFor, pathsOf } from './pictures.js'
import { colourOf } from './strip.js'

// The first that may be asked, for the files of one commit: jsDelivr keeps those for good, but looks a branch up again
// every 12 hours, and nobody can put others in their place. GitHub soon refuses who asks for many (429); jsDelivr promises no repository of this size.
const SITES = [
  `https://cdn.jsdelivr.net/gh/PokeAPI/sprites@${COMMIT}`,
  `https://raw.githubusercontent.com/PokeAPI/sprites/${COMMIT}`,
]
const POKEMON = 'pokemon/other'
// The strip's pictures: where the game gets them, and it keeps them in the same folder.
const SPRITES = 'https://gitlab.com/phoneybadger/pokemon-colorscripts/-/raw/main/colorscripts/small'
// The most room they may take on the disk, in bytes.
const MOST = 100 * 2 ** 20
// Downloads under way, and files being made.
const LOADS = 8
const MAKES = 8
const RETRY_MS = 60_000
const LIST_RETRY_MS = 5000
const LONGEST_PAUSE_MS = 60 * 60_000
const LOAD_MS = 25_000
const MAKE_MS = 10_000
// Herdr shows nothing in a picture's place until it has loaded it, and doesn't say when that is: so
// many beats of the window, 50 ms each, are enough.
const SHOW_BEATS = 20
// Longer than any of these may take: the answer never comes. Herdr drops what a closed copy waits for, and what a
// callback does that it cut off.
const LOST_MS = 30_000

// A PNG of 1024 pixels a side at most: of its bytes the first 24, with the sides, and the last 12. Half a download and a
// Wi-Fi's login page don't have them.
const IS_WHOLE = `is_whole() {
  { head -c 24 "$1"; tail -c 12 "$1"; } 2>/dev/null | od -An -v -tx1 | tr -d ' \\n' |
    grep -qE '^89504e470d0a1a0a0000000d49484452(00000[0-3]..|00000400){2}0000000049454e44ae426082$'
}`
// Now and then a site never ends an answer: with nothing for 4 s it is given up, and the other one asked.
// Prints the status, and the size of a picture that is there now. Where nothing can be written it asks no site, and a
// disk that fills up (23) is told the same way: 000, as for no answer.
// It works in the folder, as the curl of Git for Windows opens no path with letters that the PC's code page lacks.
const LOAD = `${IS_WHOLE}
name="\${2##*/}"
part="$name.$$.part"
trap 'rm -f "$part"' EXIT
mkdir -p "\${2%/*}"
cd "\${2%/*}" && true > "$part" || { printf 000; exit; }
status=$(curl -sSL --proto =https --connect-timeout 5 --max-time 20 --speed-time 4 --max-filesize 4M -o "$part" -w '%{http_code}' "$1")
[ $? != 23 ] || status=000
printf '%s ' "$status"
if [ "$status" = 200 ] && is_whole "$part" && mv -f "$part" "$name"; then wc -c < "$name"; fi`
// Ends with 3 when the download it is made from is broken or gone: its start and its end, as `is_whole` knows them, in base64.
// With no program more than it needs: a window's first pictures wait for some 30 of these, and Windows is slow to start one.
const WRAP = `bytes=$(base64 -w0 < "$1" 2>/dev/null || base64 < "$1")
case "$bytes" in
  iVBORw0KGgoAAAANSUhEUgAA*AAAAAElFTkSuQmCC | iVBORw0KGgoAAAANSUhEUgAA*AAAABJRU5ErkJggg== | iVBORw0KGgoAAAANSUhEUgAA*AAAAASUVORK5CYII=) ;;
  *) rm -f "$1"; exit 3 ;;
esac
touch "$1"
[ -d "\${2%/*}" ] || mkdir -p "\${2%/*}"
part="\${2%.svg}.part.svg"
printf '%s%s"/></svg>' "$3" "$bytes" > "$part" && mv -f "$part" "$2" || { rm -f "$part"; exit 1; }`
// The strip's picture as it is kept, downloaded first where it isn't: then its status and the text. One that broke off,
// with curl failing under a status of 200, can end as a whole one does, and is not kept.
const SPRITE = `name="\${2##*/}"
mkdir -p "\${2%/*}"
cd "\${2%/*}" || exit 1
if [ ! -s "$name" ]; then
  part="$name.$$.part"
  trap 'rm -f "$part"' EXIT
  status=$(curl -sSL --proto =https --connect-timeout 5 --max-time 20 --max-filesize 1M -o "$part" -w '%{http_code}' "$1") &&
    [ "$status" = 200 ] && mv -f "$part" "$name" || { printf %s "$status"; exit; }
fi
echo 200
cat "$name"`
// A file of its own for Herdr, from the text it is given.
const PUT = `[ -d "\${1%/*}" ] || mkdir -p "\${1%/*}"
part="\${1%.svg}.part.svg"
printf %s "$2" > "$part" && mv -f "$part" "$1" || { rm -f "$part"; exit 1; }`
// What to show of a small picture: `box`, its left, top, width and height in a file of `side` pixels. `pixel`: it is drawn
// in pixels, each so many of the file's wide.
                                                                                          
// Of a picture drawn in pixels. Herdr draws a file at twice its size. Each pixel gets as many whole ones of those as
// fit, or some look wider.
function viewOf(size        , [x, y, width, height]             , pixel        ) {
  const fit = (2 * size * pixel) / Math.max(width, height)
  const scale = (Math.floor(fit) || fit) / pixel
  const [left, top] = [width, height].map(length => Math.floor(size - (length * scale) / 2) / scale)
  return [x - left , y - top , (2 * size) / scale, (2 * size) / scale]
}
function spriteSvg(size        , img        , ink        ) {
  const view = viewOf(size, [0, 0, img.width, img.height], 1).join(' ')
  const paths = pathsOf(img, c => ink ?? colourOf(c))
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${view}" shape-rendering="crispEdges">${paths}</svg>`
}
// The file up to the picture's bytes. In `ink` it is the shape alone: `svg()` would draw that of any file, but in the middle
// of a drawing, 5 to 200 ms each. What `image()` shows is made beside it.
function headOf(size        , { side, box, pixel }      , ink        ) {
  const view = pixel ? viewOf(size, box, pixel) : box
  const shape =
    ink &&
    `<filter id="ink" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB"><feFlood flood-color="${ink}"/><feComposite in2="SourceGraphic" operator="in"/></filter>`
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${view.join(' ')}">${shape ?? ''}<image width="${side}" height="${side}"${ink ? ' filter="url(#ink)"' : ''}${pixel ? ' image-rendering="optimizeSpeed"' : ''} href="data:image/png;base64,`
}
const WHOLE       = { side: 512, box: [0, 0, 512, 512] }
// Newest first, and a last word, without which it isn't whole. First what an earlier window left behind. It deletes none of
// it itself: one that runs late, for a window closed since, would take what the next one shows.
const LIST = '(cd "$2" && ls */*-art-*.svg; cd "$1" && { ls *.part; ls -tn *.png; }) 2>/dev/null; echo listed'
const CLEAR = 'rm -f "$2"/*/*-art-*.svg; rm -rf "$1"'
const REMOVE = 'cd "$1" && shift && rm -f "$@"'
// Herdr draws once more what it drew last, a window some 100 ms after it closed too, and logs an error for each file that
// is gone by then.
const REMOVE_LATER = `sleep 1; ${REMOVE}`

               
                                            
              
               
                   
                                                           
                                   
                                         
             
 
/**
 * The path of a picture for `image()`, or null while it isn't there: then draw a neutral mark. '' for one kept from before,
 * there in a moment: a mark would only flash. An item is asked for by its id; a ticket has none.
 */
                                                                     
                   
     
                                                                                                                          
                                                                                                                        
     
                                 
                                                                                                                         
                     
                                                                                      
              
                                                                    
                   
                                                                                                              
               
                                                       
                        
                                             
                        
 
// `files`: those for Herdr, by size and ink (`look`). `source`: which of the wish's files is next. `siteAt`: when each site
// may be asked for it again. No `bytes`: not downloaded.
            
              
               
                                            
              
                            
                                                                                                                              
                            
                
                  
                 
                
 
                                              
             
          
              
              
              
                        
                   
               
                 
 

const NUMBERS = new Map(Object.keys(SPECIES).map((species, i) => [species, `${i + 1}`]))

/**
 * Where a Pokémon's picture comes from, the first that is there: large ones of its own form, else its own small one from
 * the strip (`sprite:`), never one of another form or colour. Null for one this version doesn't know.
 */
export function sourcesOf(species        , { form = '', isShiny, gender }                              ) {
  const number = NUMBERS.get(species)
  const isPlain = !form || form === 'regular'
  if (!number || !(isPlain || Object.hasOwn(SPECIES[species] .forms, form))) return null
  // By the strip's pictures of the two, pixel by pixel: a noble Pokémon is not the one of its land, nor the shiny of a
  // "gen7" one that of its form; and no shiny starter has a large picture. Marshadow's "gen7" alone looks as the plain one.
  const isOther = form.endsWith('noble') || (isShiny && /(^|-)gen7$|^starter$/.test(form))
  const forms = Object.hasOwn(FORMS, species) ? FORMS[species]  : {}
  const file = isPlain || form === 'gen7' ? number : Object.hasOwn(forms, form) ? forms[form]  : null
  const shiny = isShiny ? 'shiny/' : ''
  const sprite = `sprite:${isShiny ? 'shiny' : 'regular'}/${isPlain ? species : `${species}-${form}`}`
  if (!file || isOther) return { name: `${species}-${form}${isShiny ? '-shiny' : ''}`, sources: [sprite] }
  const isHers = gender === 'female' && FEMALE.has(file)
  const sources = [`${POKEMON}/home/${shiny}${file}.png`, `${POKEMON}/official-artwork/${shiny}${file}.png`]
  if (isHers) sources.unshift(`${POKEMON}/home/${shiny}female/${file}.png`)
  return { name: `${file}${isHers ? '-female' : ''}${isShiny ? '-shiny' : ''}`, sources: [...sources, sprite] }
}

// Of a `look`: what follows its size.
const inkOf = (look        ) => look.slice(look.indexOf(' '))

export function createArt(io                                           , appHome        )      {
  const { exec, dataDir } = io
  const now = steady(() => io.now())
  const downloads = `${dataDir}/claude-code-pokemon/art`
  // No name is used twice, or Herdr could still show what it was.
  const born = now().toString(36)
  const pics = new Map             ()
  const wishes = new Map              ()
  const places = new Map                     ()
  // What is under way for each picture. Once it is taken out, its answer is no longer waited for.
  const jobs = new Map          ()
  // Files being made: their folders are taken too.
  const making = new Set        ()
  let [draws, uses, count, changes] = [0, 0, 0, 0]
  // `pause`: how long the last one was that a site asked for, 0 since it gave a picture.
  const sites = SITES.map(url => ({ url, pause: 0, pausedUntil: 0, gaveAt: 0 }))
  // shortcut: a second Herdr on this home deletes what this one shows, for its window or for room, and those pictures are
  // blank until the window opens again. Look whether the files are there should two ever share a home.
  // Listed anew for each window: a download can have come after the last one closed.
  let isListed = false
  let listLostAt = 0
  let isUnknown = true

  // One that can't be run is one that failed.
  const sh = (timeout        , script        , ...args          ) =>
    exec('sh', ['-c', script, 'sh', ...args], { timeout }).catch(() => ({ code: 1, stdout: '' }))
  const remove = async (folder        , names          ) => {
    if (names.length) await sh(MAKE_MS, REMOVE, folder, ...names)
  }
  const removeFiles = async (names          ) => {
    if (names.length) await sh(MAKE_MS, REMOVE_LATER, `${appHome}/${FOLDER}`, ...names)
  }

  function picOf(name        ) {
    let pic = pics.get(name)
    if (!pic) {
      pic = {
        name,
        bytes: 0,
        files: new Map(),
        fresh: new Map(),
        source: 0,
        siteAt: SITES.map(() => 0),
        retryAt: 0,
        usedAt: 0,
      }
      pics.set(name, pic)
    }
    return pic
  }

  function wishOf(id        , { size, form = '', isShiny, gender, ink }        )              {
    const wish = (name        , sources          , crop = WHOLE) => {
      const how = { look: `${size} ${ink}`, head: headOf(size, crop, ink), ink }
      const pic = picOf(name)
      return { pic, size, ...how, sources, since: draws, isKept: isUnknown || pic.bytes > 0 }
    }
    if (Object.hasOwn(ITEMS, id)) {
      const crop = ITEMS[id]
      return wish(`item-${id}`, [`items/${crop ? '' : 'dream-world/'}${id}.png`], crop ?? WHOLE)
    }
    const found = sourcesOf(id, { form, isShiny, gender })
    return found && wish(found.name, found.sources)
  }

  async function run(pic     , isLoad         , timeout        , script        , ...args          ) {
    const job = { isLoad, lostAt: now() + LOST_MS }
    jobs.set(pic, job)
    const answer = await sh(timeout, script, ...args)
    const isWanted = jobs.get(pic) === job
    if (isWanted) jobs.delete(pic)
    return { ...answer, isWanted }
  }

  async function list() {
    const lostAt = (listLostAt = now() + LOST_MS)
    const { stdout } = await sh(MAKE_MS, LIST, downloads, `${appHome}/${FOLDER}`)
    if (listLostAt !== lostAt) return
    isUnknown = false
    changes++
    if (!/^listed$/m.test(stdout)) return void (listLostAt = now() + LIST_RETRY_MS)
    const left = (what        ) => stdout.match(what) ?? []
    void remove(`${appHome}/${FOLDER}`, left(/^\S+-art-\S+\.svg$/gm))
    void remove(downloads, left(/^\S+\.part$/gm))
    for (const pic of pics.values()) pic.bytes = 0
    stdout.split('\n').forEach((line, i) => {
      const [, bytes, name] = /^\S+\s+\d+\s+\d+\s+\d+\s+(\d+)\s.*\s([\w-]+)\.png$/.exec(line) ?? []
      if (!name) return
      const pic = picOf(name)
      pic.bytes = Number(bytes)
      pic.usedAt ||= -i - 1
    })
    for (const wish of wishes.values()) wish.isKept = wish.pic.bytes > 0
    isListed = true
    trim()
  }

  // Those out of sight go, used longest ago first: what Herdr shows of them, then the downloads, which cost a wait.
  function trim() {
    const sizeOf = ({ bytes, files }     ) => files.size * Math.ceil(bytes / 3) * 4
    let sum = [...pics.values()].reduce((n, pic) => n + pic.bytes + sizeOf(pic), 0)
    const seen = new Set([...wishes.values()].map(({ pic }) => pic))
    const old = [...pics.values()].filter(pic => !jobs.has(pic) && !seen.has(pic)).sort((a, b) => a.usedAt - b.usedAt)
    const [files, pngs]             = [[], []]
    for (const pic of old) {
      if (sum <= MOST) break
      sum -= sizeOf(pic)
      files .push(...pic.files.values())
      pic.files.clear()
      pic.fresh.clear()
    }
    for (const pic of old) {
      if (sum <= MOST) break
      sum -= pic.bytes
      if (pic.bytes) pngs .push(`${pic.name}.png`)
      pic.bytes = 0
    }
    void removeFiles(files )
    void remove(downloads, pngs )
  }

  async function load(pic     , file        , at        ) {
    const site = sites[at] 
    const askedAt = now()
    const to = `${downloads}/${pic.name}.png`
    const { stdout, isWanted } = await run(pic, true, LOAD_MS, LOAD, `${site.url}/sprites/${file}`, to)
    const [status, bytes = 0] = stdout.trim().split(/\s+/).map(Number)
    if (!isWanted) {
      if (pics.get(pic.name) !== pic) void remove(downloads, [`${pic.name}.png`])
      return
    }
    if (bytes) {
      pic.bytes = bytes
      site.gaveAt = now()
      if (now() >= site.pausedUntil) site.pause = 0
      trim()
    } else if (status === 404 && at === sites.length - 1) {
      // The first site's alone is not believed, or the next kind of picture would be kept in its place for good.
      pic.source++
      pic.siteAt.fill(0)
      // One that gave others meanwhile is there: only this answer got stuck.
    } else if ((!status && site.gaveAt <= askedAt) || status === 429 || status === 403) {
      // The others under way are told the same.
      if (now() < site.pausedUntil) return
      if (status) site.pause = Math.min(site.pause * 2 || RETRY_MS, LONGEST_PAUSE_MS)
      site.pausedUntil = now() + (status ? site.pause : RETRY_MS)
    } else pic.siteAt[at] = now() + RETRY_MS
  }

  async function loadSprite(pic     , file        ) {
    const to = `${dataDir}/claude-code-pokemon/sprites/${file}`
    const { stdout, isWanted } = await run(pic, true, LOAD_MS, SPRITE, `${SPRITES}/${file}`, to)
    if (!isWanted) return
    const [status, text] = [stdout.slice(0, 3), stdout.slice(4)]
    // Whole art ends with a colour reset.
    if (status === '200' && text.trimEnd().endsWith('\x1b[0m')) {
      pic.img = parseAnsi(text)
      pic.bytes = text.length
      return
    }
    if (status === '404') pic.source++
    else pic.retryAt = now() + RETRY_MS
    // Broken: the strip would not take it either.
    if (status === '200') void sh(MAKE_MS, 'rm -f "$1"', to)
  }

  async function wrap({ pic, size, look, head, ink, sources }      ) {
    const held = [...pics.values()].flatMap(it => [...it.files.values()].map(file => [file, it.usedAt]         ))
    for (const file of making) held.push([file, Infinity])
    const name = `${folderFor('art', held, count)}/${born}-art-${count++}.svg`
    making.add(name)
    const [from, to] = [`${downloads}/${pic.name}.png`, `${appHome}/${FOLDER}/${name}`]
    const { code, isWanted } = sources[pic.source]?.startsWith('sprite:')
      ? await run(pic, false, MAKE_MS, PUT, to, spriteSvg(size, pic.img , ink))
      : await run(pic, false, MAKE_MS, WRAP, from, to, head)
    making.delete(name)
    if (!isWanted) return void removeFiles([name])
    if (code) {
      if (code === 3) {
        pic.bytes = 0
        for (const wish of wishes.values()) if (wish.pic === pic) wish.isKept = false
      }
      pic.retryAt = now() + RETRY_MS
      changes++
      return
    }
    pic.files.set(look, name)
    pic.fresh.set(look, -1)
    changes++
    trim()
  }

  // Herdr has it by now. Only then do those go that it took the place of.
  function show(pic     , look        ) {
    pic.fresh.delete(look)
    changes++
    const looks = [...wishes.values()].filter(wish => wish.pic === pic).map(wish => wish.look)
    const old = [...pic.files].filter(([other]) => other !== look && !looks.includes(other))
    for (const [other] of old) {
      pic.files.delete(other)
      pic.fresh.delete(other)
    }
    void removeFiles(old.map(([, file]) => file))
  }

  function leave() {
    listLostAt = 0
    jobs.clear()
    making.clear()
  }

  async function close() {
    isListed = false
    isUnknown = true
    leave()
    places.clear()
    wishes.clear()
    const files = [...pics.values()].flatMap(pic => [...pic.files.values()])
    for (const pic of pics.values()) {
      pic.files.clear()
      pic.fresh.clear()
      pic.source = 0
      pic.retryAt = 0
      pic.siteAt.fill(0)
    }
    for (const site of sites) if (!site.pause) site.pausedUntil = 0
    // Another window may still show them: it draws again, and asks for them anew.
    changes++
    await removeFiles(files)
  }

  return {
    draw(place) {
      draws++
      if (place === undefined) {
        places.clear()
        for (const { fresh } of pics.values()) for (const [look, beats] of fresh) if (beats < 0) fresh.set(look, 0)
      }
      const asked = new Set        ()
      places.set(place ?? '', asked)
      return (id, wanted) => {
        const key = JSON.stringify([id, wanted.form, wanted.gender, wanted.isShiny, wanted.size, wanted.ink])
        const wish = wishes.get(key) ?? wishOf(id, wanted)
        if (!wish) return null
        wishes.set(key, wish)
        asked.add(key)
        wish.pic.usedAt = ++uses
        const { pic, look, isKept } = wish
        // Until it is loaded, the one of another size. Where the place is empty anyway it comes at once.
        const looks = [...pic.files.keys()].filter(it => inkOf(it) === inkOf(look))
        const loaded = looks.filter(it => !pic.fresh.has(it))
        const stand = loaded.includes(look) ? look : (loaded.at(-1) ?? (isKept ? looks.at(-1) : undefined))
        const name = stand && pic.files.get(stand)
        if (name) return `${FOLDER}/${name}`
        return isKept && (isUnknown || (pic.bytes > 0 && now() >= pic.retryAt)) ? '' : null
      }
    },
    loading: () =>
      [...pics.values()].flatMap(pic => [...pic.fresh.keys()].map(look => `${FOLDER}/${pic.files.get(look)}`)),
    make() {
      for (const pic of pics.values())
        for (const [look, beats] of pic.fresh)
          if (beats >= SHOW_BEATS) show(pic, look)
          else if (beats >= 0) pic.fresh.set(look, beats + 1)
      for (const key of wishes.keys()) if (![...places.values()].some(asked => asked.has(key))) wishes.delete(key)
      if (!wishes.size) return
      if (!isListed) {
        if (now() >= listLostAt) void list()
        return
      }
      for (const [pic, { lostAt }] of jobs) if (now() >= lostAt) jobs.delete(pic)
      const isFree = (isLoad         ) =>
        [...jobs.values()].filter(job => job.isLoad === isLoad).length < (isLoad ? LOADS : MAKES)
      // The large one of who is chosen first.
      const due = [...wishes.values()]
        .filter(({ pic, look }) => !pic.files.has(look))
        .sort((a, b) => b.size - a.size || b.since - a.since)
      for (const wish of due) {
        const { pic, sources } = wish
        if (jobs.has(pic) || now() < pic.retryAt) continue
        const file = sources[pic.source]
        if (pic.bytes) {
          if (isFree(false)) void wrap(wish)
        } else if (file?.startsWith('sprite:')) {
          if (isFree(true)) void loadSprite(pic, file.slice('sprite:'.length))
        } else if (file && isFree(true)) {
          const at = sites.findIndex((site, i) => now() >= Math.max(site.pausedUntil, pic.siteAt[i] ))
          if (at >= 0) void load(pic, file, at)
        }
      }
    },
    changes: () => changes,
    leave,
    close,
    async clear() {
      const closed = close()
      pics.clear()
      await closed
      await sh(MAKE_MS, CLEAR, downloads, `${appHome}/${FOLDER}`)
    },
  }
}
