// The windows' large pictures of Pokémon: downloaded once one is to be seen, kept in data/, and put for Herdr into SVG
// files as large as they are shown, or each would take twelve times the memory.
import { SPECIES } from './game/species-data.js'
import { FORMS } from './art-forms.js'
                                     
import { FOLDER } from './pictures.js'

// The files as they were when art-forms.ts was made: jsDelivr keeps those of a commit for good, but looks a branch up
// again every 12 hours, and nobody can put others in their place.
const COMMIT = 'd7b009d97244ac1454f6ef44ed808ad5b9f8edab'
// The first that may be asked. GitHub soon refuses who asks for many (429); jsDelivr promises no repository of this size.
const SITES = [
  `https://cdn.jsdelivr.net/gh/PokeAPI/sprites@${COMMIT}`,
  `https://raw.githubusercontent.com/PokeAPI/sprites/${COMMIT}`,
]
// The most room they may take on the disk, in bytes.
const MOST = 100 * 2 ** 20
// Downloads under way, and as many files being made.
const AT_ONCE = 4
const RETRY_MS = 60_000
const LONGEST_PAUSE_MS = 60 * 60_000
const LOAD_MS = 25_000
const MAKE_MS = 10_000
// Longer than any of these may take: the answer never comes. Herdr drops what a closed copy waits for, and what a
// callback does that it cut off.
const LOST_MS = 30_000

// Of a PNG its first 8 bytes and its last 12, which half a download and a Wi-Fi's login page don't have.
const IS_WHOLE = `is_whole() {
  [ "$({ head -c 8 "$1"; tail -c 12 "$1"; } 2>/dev/null | od -An -v -tx1 | tr -d ' \\n')" = 89504e470d0a1a0a0000000049454e44ae426082 ]
}`
// Prints the status, and the size of a picture that is there now.
const LOAD = `${IS_WHOLE}
part="$2.$$.part"
trap 'rm -f "$part"' EXIT
mkdir -p "\${2%/*}"
status=$(curl -sSL --proto =https --connect-timeout 5 --max-time 20 -o "$part" -w '%{http_code}' "$1")
printf '%s ' "$status"
if [ "$status" = 200 ] && is_whole "$part" && mv -f "$part" "$2"; then wc -c < "$2"; fi`
// Ends with 3 when the download it is made from is broken or gone.
const WRAP = `${IS_WHOLE}
is_whole "$1" || { rm -f "$1"; exit 3; }
part="\${2%.svg}.part.svg"
trap 'rm -f "$part"' EXIT
touch "$1"
mkdir -p "\${2%/*}" && {
  printf '<svg xmlns="http://www.w3.org/2000/svg" width="%s" height="%s" viewBox="0 0 512 512"><image width="512" height="512" href="data:image/png;base64,' "$3" "$3" &&
  base64 < "$1" | tr -d '\\n' && printf '"/></svg>'
} > "$part" && mv -f "$part" "$2"`
// Newest first. What an earlier window left behind goes.
const LIST = 'rm -f "$2"/*-art-*.svg; cd "$1" 2>/dev/null || exit 0; rm -f *.part; ls -tn *.png'
const CLEAR = 'rm -f "$2"/*-art-*.svg; rm -rf "$1"'
const REMOVE = 'cd "$1" && shift && rm -f "$@"'

               
                                            
              
               
                   
 
/**
 * The path of a picture, or null while it isn't there: then draw a neutral mark. `image(path)` shows it in colour, and
 * `svg(path)` as a silhouette in the text's colour.
 */
                                                                          
                   
     
                                                                                                                          
                                                                                                                        
     
                                 
                                                                                      
              
                                                                    
                   
                                                       
                        
                                             
                        
 
// `files`: those for Herdr, by size. `source`: which of the wish's files is next. `siteAt`: when each site may be
// asked for it again. No `bytes`: not downloaded.
            
              
               
                            
                
                  
                 
                
 
                                              
                                                                        

const NUMBERS = new Map(Object.keys(SPECIES).map((species, i) => [species, `${i + 1}`]))

export function createArt({ exec, dataDir, now }                                           , appHome        )      {
  const downloads = `${dataDir}/claude-code-pokemon/art`
  // No name is used twice, or Herdr could still show what it was.
  const born = now().toString(36)
  const pics = new Map             ()
  const wishes = new Map              ()
  const places = new Map                     ()
  // What is under way for each picture. Once it is taken out, its answer is no longer waited for.
  const jobs = new Map          ()
  let [draws, uses, count, changes] = [0, 0, 0, 0]
  // `pause`: how long the last one was that a site asked for, 0 since it gave a picture.
  const sites = SITES.map(url => ({ url, pause: 0, pausedUntil: 0 }))
  // Listed anew for each window: a download can have come after the last one closed.
  let isListed = false
  let listLostAt = 0

  // One that can't be run is one that failed.
  const sh = (timeout        , script        , ...args          ) =>
    exec('sh', ['-c', script, 'sh', ...args], { timeout }).catch(() => ({ code: 1, stdout: '' }))
  const remove = async (folder        , names          ) => {
    if (names.length) await sh(MAKE_MS, REMOVE, folder, ...names)
  }
  const removeFiles = (names          ) => remove(`${appHome}/${FOLDER}`, names)

  function picOf(name        ) {
    let pic = pics.get(name)
    if (!pic) {
      pic = {
        name,
        bytes: 0,
        files: new Map(),
        source: 0,
        siteAt: SITES.map(() => 0),
        retryAt: 0,
        usedAt: 0,
      }
      pics.set(name, pic)
    }
    return pic
  }

  function wishOf(species        , { size, form = '', isShiny }        )              {
    const number = NUMBERS.get(species)
    if (!number) return null
    const forms = Object.hasOwn(FORMS, species) ? FORMS[species]  : {}
    const file = Object.hasOwn(forms, form) ? forms[form]  : number
    const shiny = isShiny ? 'shiny/' : ''
    const sources = [...new Set([file, number])].flatMap(name =>
      ['home', 'official-artwork'].map(kind => `sprites/pokemon/other/${kind}/${shiny}${name}.png`),
    )
    return { pic: picOf(`${file}${isShiny ? '-shiny' : ''}`), size, sources, since: draws }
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
    for (const pic of pics.values()) pic.bytes = 0
    stdout.split('\n').forEach((line, i) => {
      const [, bytes, name] = /^\S+\s+\d+\s+\d+\s+\d+\s+(\d+)\s.*\s([\w-]+)\.png$/.exec(line) ?? []
      if (!name) return
      const pic = picOf(name)
      pic.bytes = Number(bytes)
      pic.usedAt ||= -i - 1
    })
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
    const to = `${downloads}/${pic.name}.png`
    const { stdout, isWanted } = await run(pic, true, LOAD_MS, LOAD, `${site.url}/${file}`, to)
    const [status, bytes = 0] = stdout.trim().split(/\s+/).map(Number)
    if (!isWanted) {
      if (pics.get(pic.name) !== pic) void remove(downloads, [`${pic.name}.png`])
      return
    }
    if (bytes) {
      pic.bytes = bytes
      if (now() >= site.pausedUntil) site.pause = 0
      trim()
    } else if (status === 404) pic.source++
    else if (!status || status === 429 || status === 403) {
      // The others under way are told the same.
      if (now() < site.pausedUntil) return
      if (status) site.pause = Math.min(site.pause * 2 || RETRY_MS, LONGEST_PAUSE_MS)
      site.pausedUntil = now() + (status ? site.pause : RETRY_MS)
    } else pic.siteAt[at] = now() + RETRY_MS
  }

  async function wrap(pic     , size        ) {
    const name = `${born}-art-${count++}.svg`
    const [from, to] = [`${downloads}/${pic.name}.png`, `${appHome}/${FOLDER}/${name}`]
    const { code, isWanted } = await run(pic, false, MAKE_MS, WRAP, from, to, `${size}`)
    if (!isWanted) return void removeFiles([name])
    if (code) {
      if (code === 3) pic.bytes = 0
      pic.retryAt = now() + RETRY_MS
      return
    }
    pic.files.set(size, name)
    changes++
    trim()
  }

  async function close() {
    isListed = false
    listLostAt = 0
    jobs.clear()
    places.clear()
    wishes.clear()
    const files = [...pics.values()].flatMap(pic => [...pic.files.values()])
    for (const pic of pics.values()) {
      pic.files.clear()
      pic.retryAt = 0
      pic.siteAt.fill(0)
    }
    for (const site of sites) if (!site.pause) site.pausedUntil = 0
    await removeFiles(files)
  }

  return {
    draw(place) {
      draws++
      if (place === undefined) places.clear()
      const asked = new Set        ()
      places.set(place ?? '', asked)
      return (species, wanted) => {
        const key = JSON.stringify([species, wanted.form, wanted.isShiny, wanted.size])
        const wish = wishes.get(key) ?? wishOf(species, wanted)
        if (!wish) return null
        wishes.set(key, wish)
        asked.add(key)
        wish.pic.usedAt = ++uses
        const name = wish.pic.files.get(wish.size)
        return name ? `${FOLDER}/${name}` : null
      }
    },
    make() {
      for (const key of wishes.keys()) if (![...places.values()].some(asked => asked.has(key))) wishes.delete(key)
      if (!wishes.size) return
      if (!isListed) {
        if (now() >= listLostAt) void list()
        return
      }
      for (const [pic, { lostAt }] of jobs) if (now() >= lostAt) jobs.delete(pic)
      const isFree = (isLoad         ) => [...jobs.values()].filter(job => job.isLoad === isLoad).length < AT_ONCE
      const due = [...wishes.values()].filter(({ pic, size }) => !pic.files.has(size)).sort((a, b) => b.since - a.since)
      for (const { pic, size, sources } of due) {
        if (jobs.has(pic) || now() < pic.retryAt) continue
        const file = sources[pic.source]
        if (pic.bytes) {
          if (isFree(false)) void wrap(pic, size)
        } else if (file && isFree(true)) {
          const at = sites.findIndex((site, i) => now() >= Math.max(site.pausedUntil, pic.siteAt[i] ))
          if (at >= 0) void load(pic, file, at)
        }
      }
    },
    changes: () => changes,
    close,
    async clear() {
      const closed = close()
      pics.clear()
      await closed
      await sh(MAKE_MS, CLEAR, downloads, `${appHome}/${FOLDER}`)
    },
  }
}
