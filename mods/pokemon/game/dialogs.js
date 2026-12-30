// The band dialogs: Dialog, DialogAct, DialogPost, DialogHit, DialogProps, StarterCard, DialogData; STARTER_ROWS,
// STARTER_MIN_ROWS, WIPED; isDialogAct, dialogAct (the reducer), dialogView (the lines and hits), wipeWarning,
// starterPicture and starterLayout.
                                                              
import { commas as fmt } from './items.js'
import { CLEAR, resample, textRows } from './sprite.js'
                                               

                    
                                                                            
                                                                             
                                                                                                                  
                                                                              
// A control: row `y`, columns `x0` to `x1` (exclusive). The party menu's controls carry its own acts (`A`).
                                                                                    
// `keys`: the key map in place of KEYS; with it, mapped keys act even after typing, and Backspace edits the text.
// `typed`: the text field's text when the client opens or `field` (which screen's text it is) changes, `max` the most
// letters it takes. A client with `keys` reports a click past the hits, unless it falls in `box` (x1 and y1 exclusive),
// the panel itself.
                                          
                    
                      
                          
                
                
                                                          
                                                                                        
                  
                                                        
             
 
                                                               
                  
                                                                                     
                                                                            
// `types` as in SPECIES (lower case); `sprite` absent while or when it can't be downloaded.
                                                                                             
// `columns` and `rows`: the band's size in cells. `summary`: the pre-feature save, for the fresh-or-keep screen.
                          
                 
              
                      
                      
                   
 

export const STARTER_ROWS = 14
const MOCK_HEIGHT_ROWS = 20
export const STARTER_MIN_ROWS = 14
export const STARTER_SCENE_ROWS = 2 + MOCK_HEIGHT_ROWS

const NAMES                    = ['left', 'right', 'enter', 'yes', 'no', 'close']
const PAPER = '#f4f1e6'
export const INK = '#222222'
export const BLUE = '#3a6ea5'
const WHITE = '#ffffff'
export const BUTTON = '#d8d4c8'
export const RED = '#b3261e'
const PINK = '#ffd0c8'

// The approved mockup, on its 5 px grid: one grid square per band pixel, so the picture between its title and hint
// rows is 192 by 40 pixels, 192 columns by 20 rows.
const MOCK_WIDTH = 192
const MOCK_HEIGHT = 40
// [the grid row where the band ends, colour], top to bottom.
const BACKDROP                     = [
  [4, 0x1f4f80],
  [8, 0x2a5d90],
  [12, 0x366ca2],
  [18, 0x4581b8],
  [26, 0x5b9bd0],
  [28, 0x4fa845],
  [Infinity, 0x35703f],
]
const TUFT = 0x4fa845
const TUFT_DARK = 0x2f7a2d
const BALL_RED = 0xe3350d
const BALL_WHITE = 0xf6f8fb
const BALL_LINE = 0x24262e
const GLOW = 0xffe28a
const PANEL = 0xf8f8f0
export const PANEL_EDGE = 0x3a4a78
const PANEL_TEXT = '#20232f'
const TITLE_MESSAGE = '#d8ffd8'
export const HINT_GREY = '#6f6a60'
export const PANEL_BG = '#f8f8f0'
const CHIP_NORMAL                   = ['#e8e6dc', '#3d3a30']
// [background, text] of each type's chip; grass, fire and water from the mockup.
const CHIPS                                   = {
  grass: ['#cfeec0', '#173d12'],
  fire: ['#ffd9b8', '#7a2410'],
  water: ['#cfe4fa', '#10284a'],
  normal: CHIP_NORMAL,
  electric: ['#fff2b0', '#5c4a00'],
  ice: ['#d6f4f4', '#124848'],
  fighting: ['#f6c9c0', '#5c1a10'],
  poison: ['#ead0f0', '#4a1856'],
  ground: ['#f0e0b8', '#4d3a10'],
  flying: ['#dcdcf8', '#262a5c'],
  psychic: ['#fbd0e0', '#5c1030'],
  bug: ['#e4efb8', '#3a4a0c'],
  rock: ['#e6dcc0', '#463a1a'],
  ghost: ['#ddd4ee', '#33244f'],
  dragon: ['#d6ccfa', '#271a5c'],
  dark: ['#ddd6d0', '#2e2620'],
  steel: ['#e0e4ec', '#2c3440'],
  fairy: ['#fbd8ec', '#5c1a3c'],
}

const BALL = [
  '...kkkk...',
  '.kkrrrrkk.',
  '.krrrrrwrk',
  'krrrrrrrrk',
  'krrrkkrrrk',
  'kkkkwwkkkk',
  'kwwwkkwwwk',
  '.kwwwwwwwk',
  '.kkwwwwkk.',
  '...kkkk...',
]
const BALL_SIZE = 10
const BALL_COLORS                         = { k: BALL_LINE, r: BALL_RED, w: BALL_WHITE }
const ARROW_ROWS = ['yyyyyyy', '.yyyyy.', '..yyy..', '...y...']
const GLOW_SIZE = 16
const GLOW_RING                   = [6.2, 7.6]

const LOOK_HINT = '  ← → or hover to look · click or Enter on a ball to choose it'
const TYPED_HINT = ' · Pokemon… › choose <name>'
const SHORT_LOOK_HINT = '  click or Enter on a ball'
const IDLE_HINT = '  Click a ball to choose it · ✕ later'
const LOOK_MESSAGE = 'Three Poké Balls! Look at each, then choose one.'
const CHOOSE_HINT = 'click, or Pokemon… › choose <name>'
const KEEP_HINT = 'click, or Pokemon… › keep or fresh'
const ANSWER_HINT = 'Enter Yes · n No'

export const width = (text        ) => [...text].length
const capital = (word        ) => word.charAt(0).toUpperCase() + word.slice(1)

// ── Posted data ──

export function isDialogAct(a         )                 {
  if (typeof a === 'string') return NAMES.includes(a)
  if (typeof a !== 'object' || a === null || Array.isArray(a)) return false
  const entries = Object.entries(a)
  const [key, n] = entries[0] ?? []
  return entries.length === 1 && (key === 'pick' || key === 'hover') && Number.isInteger(n) && (n          ) >= 0
}

// ── Reducer ──

const isBall = (n        )                 => n === 0 || n === 1 || n === 2
const isOption = (n        )             => n === 0 || n === 1

/**
 * The dialog after `a`, and what the hooks module is to do.
 * @param starters the region's starter species, in ball order.
 * @returns `dialog: null` to close; `post` only on a choice. Close never posts.
 */
export function dialogAct(
  d        ,
  a           ,
  starters                   ,
)                                               {
  if (a === 'close') return { dialog: null }
  const same = { dialog: d }
  const sel = d.kind === 'starter' ? d.sel : (d.sel ?? 0)
  if (typeof a === 'object' && 'hover' in a && a.hover === sel) return same
  if (d.kind === 'starter') {
    if (d.isAsking) {
      if (a === 'no') return { dialog: { ...d, isAsking: false } }
      const species = starters[d.sel]
      return (a === 'yes' || a === 'enter') && species ? { dialog: d, post: { choose: species } } : same
    }
    if (a === 'left' || a === 'right') {
      const sel = Math.max(0, Math.min(2, d.sel + (a === 'left' ? -1 : 1)))
      return isBall(sel) ? { dialog: { ...d, sel } } : same
    }
    if (a === 'enter') return { dialog: { ...d, isAsking: true } }
    if (typeof a === 'object' && 'hover' in a) return isBall(a.hover) ? { dialog: { ...d, sel: a.hover } } : same
    if (typeof a === 'object' && 'pick' in a)
      return isBall(a.pick) ? { dialog: { ...d, sel: a.pick, isAsking: true } } : same
    return same
  }
  if (d.isConfirming) {
    if (a === 'yes') return { dialog: d, post: { fresh: true } }
    if (a === 'no') return { dialog: d.isRestart ? null : { kind: 'fresh', isConfirming: false, isRestart: false } }
    return same
  }
  const take = (option       )                                        =>
    option === 0
      ? { dialog: d, post: { keep: true } }
      : { dialog: { kind: 'fresh', isConfirming: true, isRestart: d.isRestart } }
  if (a === 'left' || a === 'right') return { dialog: { ...d, sel: a === 'left' ? 0 : 1 } }
  if (a === 'enter') return take(d.sel ?? 0)
  if (typeof a === 'object' && 'hover' in a) return isOption(a.hover) ? { dialog: { ...d, sel: a.hover } } : same
  if (typeof a === 'object' && 'pick' in a) return isOption(a.pick) ? take(a.pick) : same
  return same
}

// ── Lines ──

// A piece of a line; with `act`, a control.
                                                                    
                 
const lineWidth = (line      )         => line.reduce((n, seg) => n + width(seg.text), 0)

/**
 * `lines` as exactly `rows` lines of exactly `columns` cells, cut at the edge and padded with `fill`.
 * @param extra controls that aren't text (the balls), kept when inside the band.
 */
function render(lines        , columns        , rows        , fill        , extra              = [])              {
  const hits              = extra.filter(h => h.y < rows && h.x1 <= columns)
  const out              = []
  for (let y = 0; y < rows; y++) {
    const runs            = []
    let x = 0
    for (const { text, fg, bg, act } of lines[y] ?? []) {
      const room = columns - x
      if (!text || room <= 0) continue
      const drawn = width(text) > room ? [...text].slice(0, room).join('') : text
      if (act && drawn === text) hits.push({ y, x0: x, x1: x + width(text), act })
      runs.push([drawn, fg, bg])
      x += width(drawn)
    }
    if (x < columns) runs.push([' '.repeat(columns - x), INK, fill])
    out.push(runs)
  }
  return { lines: out, hits }
}

const idleLine = (line      , columns        ) => render([line], columns, 1, PAPER).lines[0] 

// Words of `text` in lines at most `w` wide; a word longer than `w` is cut.
export function wrap(text        , w        )           {
  const out           = []
  let line = ''
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const piece = width(word) > w ? [...word].slice(0, Math.max(1, w)).join('') : word
    if (line && width(line) + 1 + width(piece) > w) {
      out.push(line)
      line = piece
    } else line = line ? `${line} ${piece}` : piece
  }
  if (line) out.push(line)
  return out
}

// `full` cut to `n` lines, the last ending in … when some were left out.
const cutTo = (full          , n        )           =>
  full.length <= n ? full : full.slice(0, n).map((l, i) => (i === n - 1 ? `${l}…` : l))

// Lines shown together: `first`, then `rest` as rows allow; `isPinned`: on the last rows.
                                                           

/**
 * Blocks stacked top to bottom in `rows`, a pinned block on the last row.
 * @param order block indexes in first-line priority order.
 */
function stack(blocks         , order          , rows        )         {
  const counts = blocks.map(() => 0)
  let left = rows
  for (const i of order)
    if (left > 0) {
      counts[i] = 1
      left--
    }
  for (let grew = true; grew && left > 0;) {
    grew = false
    blocks.forEach((b, i) => {
      if (left > 0 && (counts[i] ?? 0) > 0 && !b.isPinned && (counts[i] ?? 0) <= b.rest.length) {
        counts[i] = (counts[i] ?? 0) + 1
        left--
        grew = true
      }
    })
  }
  const shown = (b       , i        ) => [b.first, ...b.rest].slice(0, counts[i] ?? 0)
  const body = blocks.flatMap((b, i) => (b.isPinned ? [] : shown(b, i)))
  const pinned = blocks.flatMap((b, i) => (b.isPinned ? shown(b, i) : []))
  const gap = Math.max(0, rows - body.length - pinned.length)
  return [...body, ...Array.from({ length: gap }, ()       => []), ...pinned]
}

// A paragraph as a block: its wrapped lines, the last of those shown ending in … when it is cut.
function paragraph(text        , columns        , fg        , bg        , rows        )        {
  const full = wrap(text, Math.max(1, columns - 2))
  const lines = cutTo(full, Math.max(1, rows)).map((l)       => [{ text: ` ${l}`, fg, bg }])
  return { first: lines[0] ?? [], rest: lines.slice(1) }
}

// ── Starter screen ──

const cardAt = (data            , n        )              => {
  const species = data.region.starters[n] ?? ''
  const card = data.cards[n] ?? { species, name: capital(species), types: [] }
  return { ...card, name: card.name.normalize('NFC') }
}
const typesOf = (card             ) => card.types.map(capital).join('/')
const regionLine = (r              ) => `${r.name} · choose your partner`
const shout = (card             ) => card.name.toUpperCase()
const takeLine = (card             , r              ) => `Take ${shout(card)} as your ${r.name} partner?`

// The panel's lines: the name, the type chips, the hint; each a run of segments.
function panelLines(card             , sel           , isAsking         )         {
  const chips = card.types.flatMap((t, i)       => {
    const [bg, fg] = CHIPS[t] ?? CHIP_NORMAL
    return [...(i ? [{ text: ' ', fg: PANEL_TEXT, bg: PANEL_BG }] : []), { text: ` ${capital(t)} `, fg, bg }]
  })
  const hint = isAsking ? 'Yes or No below' : `Ball ${sel + 1} of 3 · click to choose`
  return [[{ text: shout(card), fg: PANEL_TEXT, bg: PANEL_BG }], chips, [{ text: hint, fg: HINT_GREY, bg: PANEL_BG }]]
}

/**
 * Where the starter picture's parts go: the mockup's grid one to one, the sky and the panel squeezed when the band
 * is shorter than the mockup, more sky on top when it is taller.
 * @param columns, rows the picture's size in cells; it is `rows * 2` pixels high.
 * @param textWidth the widest panel line, in cells.
 * @returns pixel positions: `ballTop` and `ballLefts` of the three balls, `arrowTop`, the `panel` (left, width, top,
 *   end exclusive), its sprite box (`spriteLeft`, `spriteWidth`), the panel's text column `textLeft`, and `skyEnd`,
 *   the row where the squeezed sky meets the grid one to one.
 */
export function starterLayout(columns        , rows        , textWidth = 0) {
  const w = Math.max(0, Math.floor(columns))
  const h = Math.max(0, Math.floor(rows)) * 2
  const sx = w / MOCK_WIDTH
  const arrowTop = Math.max(PANEL_MIN_END, h - (MOCK_HEIGHT - MOCK_ARROW_TOP))
  const pad = Math.max(1, Math.round(3 * sx))
  const spriteWidth = Math.max(1, Math.round(18 * sx))
  const textOffset = 1 + pad + spriteWidth + pad
  const width = Math.min(w, Math.max(Math.round(76 * sx), textOffset + textWidth + pad + 1))
  const left = Math.floor((w - width) / 2)
  return {
    ballTop: arrowTop + MOCK_BALL_TOP - MOCK_ARROW_TOP,
    ballLefts: [0, 1, 2].map(n => Math.round((w * (n + 1)) / 4) - BALL_SIZE / 2),
    arrowTop,
    panel: { left, width, top: Math.max(1, arrowTop - MOCK_ARROW_TOP + 1), end: arrowTop },
    spriteLeft: left + 1 + pad,
    spriteWidth,
    textLeft: left + textOffset,
    skyEnd: arrowTop,
  }
}

// The mockup's grid rows: the arrow's top, the balls' top; a panel shorter than PANEL_MIN_END has no room for its text.
const MOCK_ARROW_TOP = 21
const MOCK_BALL_TOP = 26
const PANEL_MIN_END = 9

// The picture rows whose both pixels are inside the panel's border.
function panelTextRows(panel                              )           {
  const first = Math.ceil((panel.top + 1) / 2)
  const last = Math.floor((panel.end - 2 - 1) / 2)
  return Array.from({ length: Math.max(0, last - first + 1) }, (_, i) => first + i)
}

// The mockup's grid row and column for pixel (x, y): one to one from `skyEnd` down, the sky above squeezed or grown.
function backdrop(x        , y        , sx        , skyEnd        )         {
  const gx = (x + 0.5) / sx
  const gy = y >= skyEnd ? MOCK_ARROW_TOP + y - skyEnd : ((y + 0.5) * MOCK_ARROW_TOP) / skyEnd
  if (gy >= 30 && gy < 32 && gx % 8 < 2) return TUFT
  if (gy >= 34 && gy < 36 && gx >= 4 && (gx - 4) % 10 < 2) return TUFT_DARK
  return (BACKDROP.find(([end]) => gy < end) ?? BACKDROP[BACKDROP.length - 1] )[1]
}

/**
 * The starter picture: sky and grass, the panel with the highlighted starter's sprite, three Poké Balls on the grass,
 * the arrow and glow on ball `sel`.
 * @param columns, rows the picture's size in cells; it is `rows * 2` pixels high.
 * @param isAsking the panel's border red, as when asking.
 * @returns every pixel set.
 */
export function starterPicture(
  cards                        ,
  sel           ,
  columns        ,
  rows        ,
  isAsking = false,
)         {
  const card = cards[sel]
  const textWidth = card ? Math.max(...panelLines(card, sel, isAsking).map(lineWidth)) : 0
  const at = starterLayout(columns, rows, textWidth)
  const w = Math.max(0, Math.floor(columns))
  const h = Math.max(0, Math.floor(rows)) * 2
  const sx = w / MOCK_WIDTH
  const pixels = Array.from({ length: w * h }, (_, i) => backdrop(i % w, Math.floor(i / w), sx, at.skyEnd))
  const set = (x        , y        , c        ) => {
    if (x >= 0 && x < w && y >= 0 && y < h) pixels[y * w + x] = c
  }

  const { left, width: pw, top, end } = at.panel
  for (let y = top; y < end; y++)
    for (let x = left; x < left + pw; x++) {
      const isEdge = x === left || x === left + pw - 1 || y === top || y === end - 1
      set(x, y, isEdge ? (isAsking ? BALL_RED : PANEL_EDGE) : PANEL)
    }
  const img = card?.sprite
  const inner = end - top - 2
  if (img && inner > 0 && img.width > 0 && img.height > 0) {
    const fit = resample(img, Math.min(1, inner / img.height, at.spriteWidth / img.width))
    const x0 = at.spriteLeft + Math.floor((at.spriteWidth - fit.width) / 2)
    const y0 = top + 1 + Math.ceil((inner - fit.height) / 2)
    for (let y = 0; y < fit.height; y++)
      for (let x = 0; x < fit.width; x++) {
        const c = fit.pixels[y * fit.width + x] ?? CLEAR
        if (c !== CLEAR && x0 + x < left + pw - 1) set(x0 + x, y0 + y, c)
      }
  }

  const glowOff = (GLOW_SIZE - BALL_SIZE) / 2
  const c = (GLOW_SIZE - 1) / 2
  for (let n = 0; n < 3; n++) {
    const bx = at.ballLefts[n] ?? 0
    if (n === sel) {
      for (let y = 0; y < GLOW_SIZE; y++)
        for (let x = 0; x < GLOW_SIZE; x++) {
          const d = Math.hypot(x - c, y - c)
          if (d >= GLOW_RING[0] && d < GLOW_RING[1]) set(bx - glowOff + x, at.ballTop - glowOff + y, GLOW)
        }
      ARROW_ROWS.forEach((row, y) => [...row].forEach((ch, x) => ch === 'y' && set(bx + 1 + x, at.arrowTop + y, GLOW)))
    }
    BALL.forEach((row, y) =>
      [...row].forEach((ch, x) => {
        const color = BALL_COLORS[ch]
        if (color !== undefined) set(bx + x, at.ballTop + y, color)
      }),
    )
  }
  return { pixels, width: w, height: h }
}

// One [char, fg, bg] per cell; `segsOf`: cells back into runs.
const cellsOf = (runs           )            => runs.flatMap(([t, fg, bg]) => [...t].map((c)          => [c, fg, bg]))
function segsOf(cells           )       {
  const out       = []
  for (const [text, fg, bg] of cells) {
    const last = out[out.length - 1]
    if (last && last.fg === fg && last.bg === bg) last.text += text
    else out.push({ text, fg, bg })
  }
  return out
}
// `text` at most `w` cells, ending in … when cut.
export const clip = (text        , w        ) =>
  width(text) <= w ? text : [...text].slice(0, Math.max(0, w - 1)).join('') + (w > 0 ? '…' : '')

// `line` drawn over `cells` from column `x`, cut at `limit`.
function overlay(cells           , x        , line      , limit        )       {
  let at = x
  for (const { text, fg, bg } of line)
    for (const ch of text) {
      if (cells[at] && at < limit) cells[at] = [ch, fg, bg]
      at++
    }
}

const hintLine = (hint        , columns        )       => [
  { text: clip(` ${hint}`, columns), fg: HINT_GREY, bg: PAPER },
]

// The question or the keys, for the list layout's last row.
function starterFooter(d                                      , data            )       {
  if (!d.isAsking) return hintLine(`${CHOOSE_HINT} · x later`, data.columns)
  const answers       = [
    { text: ' Yes ', fg: WHITE, bg: RED, act: 'yes' },
    { text: ' ', fg: INK, bg: PAPER },
    { text: ' No ', fg: WHITE, bg: BLUE, act: 'no' },
  ]
  return [
    { text: clip(` Take ${cardAt(data, d.sel).name}? `, data.columns - lineWidth(answers)), fg: INK, bg: PAPER },
    ...answers,
    { text: `  ${ANSWER_HINT}`, fg: HINT_GREY, bg: PAPER },
  ]
}

function starterList(d                                      , data            , columns        , rows        ) {
  const card = (n           , room        , withTypes         )      => {
    const c = cardAt(data, n)
    const isSel = n === d.sel
    const mark = isSel ? '▶' : ' '
    const full = `${mark} ${c.name}  ${typesOf(c)}`
    return {
      text: withTypes && width(full) <= room ? full : `${mark} ${clip(c.name, Math.max(1, room - 2))}`,
      fg: isSel ? INK : BLUE,
      bg: isSel ? '#ffe28a' : PAPER,
      ...(d.isAsking ? {} : { act: { pick: n } }),
    }
  }
  const balls                = [0, 1, 2]
  const title        = { first: [{ text: ` ${regionLine(data.region)}`, fg: BLUE, bg: PAPER }], rest: [] }
  const footer        = { first: starterFooter(d, data), rest: [], isPinned: true }
  const pad      = { text: ' ', fg: INK, bg: PAPER }
  const lines =
    rows >= 4
      ? stack(
          [title, ...balls.map((n)        => ({ first: [pad, card(n, columns - 1, true)], rest: [] })), footer],
          d.isAsking ? [4, 1, 2, 3, 0] : [1, 2, 3, 4, 0],
          rows,
        )
      : stack(
          [{ first: balls.flatMap(n => [pad, card(n, Math.floor((columns - 3) / 3), false)]), rest: [] }, footer],
          d.isAsking ? [1, 0] : [0, 1],
          rows,
        )
  const props = render(lines, columns, rows, PAPER)
  return d.isAsking ? props : { ...props, idle: idleLine(hintLine(CHOOSE_HINT, columns), columns) }
}

// The title bar: the region, the message, and ✕ at the right.
function starterTitle(d                                      , data            , columns        )       {
  const close      = { text: ' ✕ ', fg: WHITE, bg: BLUE, act: 'close' }
  const room = Math.max(0, columns - width(close.text))
  const head = clip(` ${data.region.name.toUpperCase()} · NEW PARTNER `, room)
  const message = d.isAsking ? takeLine(cardAt(data, d.sel), data.region) : LOOK_MESSAGE
  const said = clip(` ${message}`, room - width(head))
  return [
    { text: head, fg: WHITE, bg: BLUE },
    { text: said, fg: TITLE_MESSAGE, bg: BLUE },
    { text: ' '.repeat(Math.max(0, room - width(head) - width(said))), fg: WHITE, bg: BLUE },
    close,
  ]
}

// The paper strip: the look keys and hint, or the question with Yes and No at the right.
function starterStrip(d                                      , data            , columns        , idle = '')       {
  const gap      = { text: ' ', fg: INK, bg: PAPER }
  if (!d.isAsking) {
    const keys       = [
      { text: ' ◀ ', fg: WHITE, bg: BLUE, act: 'left' },
      gap,
      { text: ' ▶ ', fg: WHITE, bg: BLUE, act: 'right' },
    ]
    const room = columns - lineWidth(keys)
    const keyed = [LOOK_HINT + TYPED_HINT, SHORT_LOOK_HINT + TYPED_HINT].find(h => width(h) <= room) ?? LOOK_HINT
    const hint = idle || keyed
    return [...keys, { text: clip(hint, room), fg: HINT_GREY, bg: PAPER }]
  }
  const answers       = [
    { text: ' Yes, take it ', fg: WHITE, bg: RED, act: 'yes' },
    gap,
    { text: ' No ', fg: WHITE, bg: BLUE, act: 'no' },
    gap,
  ]
  const room = Math.max(0, columns - lineWidth(answers))
  const question = clip(` ${takeLine(cardAt(data, d.sel), data.region)} `, room)
  return [
    { text: question, fg: INK, bg: PAPER },
    { text: ' '.repeat(room - width(question)), fg: INK, bg: PAPER },
    ...answers,
  ]
}

function starterView(d                                      , data            , columns        , rows        ) {
  if (rows < STARTER_MIN_ROWS) return starterList(d, data, columns, rows)
  const picRows = rows - 2
  const cards = [0, 1, 2].map(n => cardAt(data, n))
  const card = cardAt(data, d.sel)
  const panel = panelLines(card, d.sel, d.isAsking)
  const at = starterLayout(columns, picRows, Math.max(...panel.map(lineWidth)))
  const pic = textRows(starterPicture(cards, d.sel, columns, picRows, d.isAsking)).map(cellsOf)

  const slots = panelTextRows(at.panel)
  const shown = panel.slice(0, slots.length)
  const first = (slots[0] ?? 0) + Math.floor((slots.length - shown.length) / 2)
  const limit = at.panel.left + at.panel.width - 1
  shown.forEach((line, i) => {
    const row = pic[first + i]
    if (row) overlay(row, at.textLeft, line, limit)
  })

  const lines         = [starterTitle(d, data, columns), ...pic.map(segsOf), starterStrip(d, data, columns)]
  const ballRows = Array.from(
    { length: Math.floor((at.ballTop + BALL_SIZE - 1) / 2) - Math.floor(at.ballTop / 2) + 1 },
    (_, i) => 1 + Math.floor(at.ballTop / 2) + i,
  )
  const ballHits              = d.isAsking
    ? []
    : [0, 1, 2].flatMap(n =>
        ballRows.map((y)            => ({
          y,
          x0: Math.max(0, (at.ballLefts[n] ?? 0) - 1),
          x1: Math.min(columns, (at.ballLefts[n] ?? 0) + BALL_SIZE + 1),
          act: { pick: n },
        })),
      )
  const props = render(lines, columns, rows, PAPER, ballHits)
  return d.isAsking ? props : { ...props, idle: idleLine(starterStrip(d, data, columns, IDLE_HINT), columns) }
}

// ── Fresh-or-keep and restart screens ──

const OPTIONS                     = [
  ['Keep my save', 'Keeps everything, but you start in Kanto with later regions locked.'],
  ['Start fresh', 'Wipes your progress and gives you a first partner in Kanto.'],
]
const SHORT_LABELS = ['Keep', 'Fresh']         
export const WIPED = 'This wipes your party, box, Pokédex, ₽, items, XP, stats and ferry tickets.'
const AFTER = 'You start again in Kanto with ₽3,000 and a new first partner.'
const COMPACT_WIPED = 'Wipes party, box, Pokédex, ₽, items, XP, stats, ferry tickets.'
const TOO_SMALL = 'Too small to show what this wipes'

/**
 * The wipe warning a confirmation `columns` by `rows` draws: in full, else compact.
 * @returns its lines, each at most `columns - 2` wide; null when neither fits complete beside the buttons' row.
 */
export function wipeWarning(columns        , rows        )                  {
  if (columns <= 2) return null
  for (const said of [`${WIPED} ${AFTER}`, COMPACT_WIPED]) {
    const lines = wrap(said, columns - 2)
    if (lines.length <= rows - 1 && lines.join(' ') === said) return lines
  }
  return null
}

function choiceView(d                                    , data            , columns        , rows        ) {
  const s = data.summary
  const about = s
    ? `Regions are here. Your save: ${fmt(s.owned)} Pokémon · ${fmt(s.seen)} seen · ₽${fmt(s.balance)}`
    : 'Regions are here. Choose what happens to your save.'
  const labelWidth = Math.max(...OPTIONS.map(([label]) => width(label))) + 2
  const head = (n       , label        )       => {
    const isSel = n === (d.sel ?? 0)
    return [
      { text: isSel ? '▶' : ' ', fg: BLUE, bg: PAPER },
      { text: ` ${label} `, fg: isSel ? WHITE : INK, bg: isSel ? BLUE : BUTTON, act: { pick: n } },
    ]
  }
  const option = (n       )        => {
    const [label, text] = OPTIONS[n] ?? ['', '']
    const indent = 1 + labelWidth + 1
    const said = cutTo(wrap(text, Math.max(1, columns - indent - 1)), rows).map(l => ` ${l}`)
    const fill = ' '.repeat(Math.max(0, labelWidth - width(label) - 2))
    return {
      first: [...head(n, label), { text: fill + (said[0] ?? ''), fg: INK, bg: PAPER }],
      rest: said.slice(1).map((l)       => [{ text: ' '.repeat(indent) + l.slice(1), fg: INK, bg: PAPER }]),
    }
  }
  const hint        = {
    first: hintLine(`${KEEP_HINT} · x later`, columns),
    rest: [],
    isPinned: true,
  }
  const bothOf = (labels                           )       => [...head(0, labels[0]), ...head(1, labels[1])]
  const fullBoth = bothOf([OPTIONS[0]?.[0] ?? '', OPTIONS[1]?.[0] ?? ''])
  const both        = { first: lineWidth(fullBoth) <= columns ? fullBoth : bothOf(SHORT_LABELS), rest: [] }
  const lines =
    rows < 3
      ? stack([both, hint], [0, 1], rows)
      : stack([paragraph(about, columns, BLUE, PAPER, rows), option(0), option(1), hint], [1, 2, 3, 0], rows)
  return { ...render(lines, columns, rows, PAPER), idle: idleLine(hintLine(KEEP_HINT, columns), columns) }
}

function confirmView(d                                    , columns        , rows        ) {
  const title        = {
    first: [{ text: d.isRestart ? ' Restart your journey from scratch? ' : ' Start fresh? ', fg: WHITE, bg: RED }],
    rest: [],
  }
  const warning = wipeWarning(columns, rows)
  const yes      = { text: ' Yes, wipe it ', fg: RED, bg: WHITE, act: 'yes' }
  const no      = { text: d.isRestart ? ' No, keep playing ' : ' No, go back ', fg: WHITE, bg: INK, act: 'no' }
  const gap      = { text: '  ', fg: WHITE, bg: RED }
  const edge      = { text: ' ', fg: WHITE, bg: RED }
  // "No" first: it stands where "Start fresh" was clicked, so a second click wipes nothing.
  const fullButtons       = warning ? [edge, no, gap, yes] : [edge, no, gap, { text: TOO_SMALL, fg: PINK, bg: RED }]
  const shortButtons       = fullButtons.map(seg =>
    seg.act === 'yes' ? { ...seg, text: ' Yes ' } : seg.act === 'no' ? { ...seg, text: ' No ' } : seg,
  )
  const isFull = lineWidth(warning ? fullButtons : fullButtons.slice(0, 2)) <= columns
  const buttons        = { first: isFull ? fullButtons : shortButtons, rest: [] }
  const hint        = {
    first: [{ text: ` click, or Pokemon… › ${d.isRestart ? 'restart' : 'fresh'} yes or no`, fg: PINK, bg: RED }],
    rest: [],
    isPinned: true,
  }
  const said        = warning
    ? {
        first: [{ text: ` ${warning[0] ?? ''}`, fg: WHITE, bg: RED }],
        rest: warning.slice(1).map((l)       => [{ text: ` ${l}`, fg: WHITE, bg: RED }]),
      }
    : { first: [], rest: [] }
  const spare = rows - 1 - (warning?.length ?? 0)
  const order = [2, ...(warning ? [1] : []), ...(spare >= 1 ? [3] : []), ...(spare >= 2 ? [0] : [])]
  return render(stack([title, said, buttons, hint], order, rows), columns, rows, RED)
}

/**
 * The dialog as coloured text and its controls.
 * @returns exactly `data.rows` lines, each exactly `data.columns` cells wide.
 */
export function dialogView(d        , data            )              {
  const columns = Math.max(0, Math.floor(data.columns))
  const rows = Math.max(0, Math.floor(data.rows))
  if (d.kind === 'starter') {
    const cards = [0, 1, 2].map(n => cardAt(data, n)).map(({ species, name, types }) => ({ species, name, types }))
    return { ...starterView(d, data, columns, rows), asks: { ...d, cards } }
  }
  const view = d.isConfirming ? confirmView(d, columns, rows) : choiceView(d, data, columns, rows)
  return { ...view, asks: { ...d, summary: data.summary } }
}
