// The pictures of the Mart's items, the ferry tickets and the eight islands: drawn for this mod, one coloured SVG file each.
// build.mjs writes them into mods/pokemon/goods/, where Herdr can load them.
                                     

                                                 
import { FREE_BALL, itemById } from './game/items.js'
                                                      
import { TRAVEL_REGIONS } from './game/travel-regions.js'
                                       
import { contrast, mix } from './look.js'

const FOLDER = 'mods/pokemon/goods'
const DARK = '#241a30'
const INK = '#17131a'
const WHITE = '#ffffff'

// The sign of a type on each stone.
const STONES                           = {
  'fire-stone': 'type_fire',
  'water-stone': 'type_water',
  'thunder-stone': 'type_electric',
  'leaf-stone': 'type_grass',
  'ice-stone': 'type_ice',
  'moon-stone': 'type_dark',
  'sun-stone': 'type_normal',
  'shiny-stone': 'gem',
  'dusk-stone': 'type_ghost',
  'dawn-stone': 'type_psychic',
}
// In 48 by 48. "C" is the item's colour, "S" its shade, "H" its light.
const SHAPES = {
  ball: `<circle cx="24" cy="24" r="18" fill="#fff"/><path d="M6 24a18 18 0 0 1 36 0z" fill="C"/><path d="M24 6a18 18 0 0 1 18 18h-9c0-8-3-14-9-18z" fill="S"/><path d="M6 24h36" stroke="#2A2433" stroke-width="4"/><circle cx="24" cy="24" r="18" stroke="#2A2433" stroke-width="3" fill="none"/><circle cx="24" cy="24" r="6" fill="#fff" stroke="#2A2433" stroke-width="3"/>`,
  plate: `<rect x="9" y="7" width="30" height="34" rx="7" fill="C"/><path d="M9 28 32 7h7v6L9 40z" fill="H"/><circle cx="15" cy="13" r="2" fill="S"/><circle cx="33" cy="35" r="2" fill="S"/>`,
  crown: `<path d="M7 38 5 15l11 8 8-14 8 14 11-8-2 23z" fill="C"/><path d="M7 31h34l-.7 8H7.700z" fill="S"/><circle cx="24" cy="35" r="2.500" fill="H"/>`,
  scale: `<path d="M24 5c12 4 17 13 17 21 0 10-8 17-17 17S7 36 7 26C7 18 12 9 24 5z" fill="C"/><path d="M24 5c12 4 17 13 17 21 0 10-8 17-17 17z" fill="S"/><path d="M24 14c6 3 9 8 9 13s-4 9-9 9-9-4-9-9 3-10 9-13z" fill="H"/>`,
  disc: `<circle cx="24" cy="24" r="19" fill="C"/><path d="M24 5a19 19 0 0 1 19 19H24z" fill="H"/><circle cx="24" cy="24" r="8" fill="S"/><circle cx="24" cy="24" r="3" fill="#fff"/>`,
  shield: `<path d="M24 5 41 11v13c0 10-7 16-17 20C14 40 7 34 7 24V11z" fill="C"/><path d="M24 5 41 11v13c0 10-7 16-17 20z" fill="S"/><path d="M24 13 33 16v8c0 5-3 8-9 11-6-3-9-6-9-11v-8z" fill="H"/>`,
  gadget: `<rect x="7" y="12" width="34" height="28" rx="6" fill="C"/><path d="M7 30h34v4a6 6 0 0 1-6 6H13a6 6 0 0 1-6-6z" fill="S"/><path d="M16 12V7M32 12V7" stroke="S" stroke-width="4" stroke-linecap="round"/><circle cx="24" cy="24" r="8" fill="H"/>`,
  cloth: `<path d="M8 8c10 4 22 4 32 0 1 12-1 20 1 32-6-3-9 2-13-1-4 4-8-1-11 2-3-2-6 0-10-1 3-11 0-20 1-32z" fill="C"/><path d="M18 11c1 10-1 20 0 29M31 11c-1 9 1 18 0 28" stroke="S" stroke-width="3" fill="none"/>`,
  tooth: `<path d="M12 8c8-4 17-4 24 1 2 14-4 26-15 35C14 34 10 20 12 8z" fill="C"/><path d="M26 6c4 0 7 1 10 3 2 14-4 26-15 35 7-12 8-26 5-38z" fill="S"/>`,
  claw: `<path d="M8 33C8 17 20 6 41 6 31 13 28 20 28 30c0 7-5 12-11 12-5 0-9-4-9-9z" fill="C"/><path d="M41 6C31 13 28 20 28 30c0 7-5 12-11 12 6-7 4-25 24-36z" fill="S"/>`,
  pouch: `<path d="M17 15h14c8 7 11 13 11 19 0 6-5 9-18 9S6 40 6 34c0-6 3-12 11-19z" fill="C"/><path d="M15 6c6 3 12 3 18 0l-2 9H17z" fill="H"/><path d="M15 15h18" stroke="S" stroke-width="4" stroke-linecap="round"/>`,
  cream: `<path d="M9 30h30l-5 13H14z" fill="S"/><path d="M8 30c0-6 4-8 7-9-1-6 4-7 7-8 0-4 2-6 5-8 0 4 3 5 3 8 4 2 5 5 4 8 4 2 6 5 6 9z" fill="C"/><path d="M15 26c6 0 11-1 16-4" stroke="H" stroke-width="3" stroke-linecap="round" fill="none"/>`,
  oval: `<path d="M24 4c9 0 15 13 15 23 0 9-6 16-15 16S9 36 9 27C9 17 15 4 24 4z" fill="C"/><path d="M30 6c6 4 9 13 9 21 0 9-6 16-15 16 9-7 11-23 6-37z" fill="S"/><ellipse cx="18" cy="17" rx="3" ry="6" fill="#fff"/>`,
  berry: `<path d="M24 13c9-5 17 0 15 9-2 9-8 17-15 21C17 39 11 31 9 22c-2-9 6-14 15-9z" fill="C"/><path d="M12 11c5 0 8-2 12-6 4 4 7 6 12 6-4 5-8 6-12 5-4 1-8 0-12-5z" fill="#4E9B45"/><path d="M17 24v1M24 22v1M31 24v1M20 31v1M28 31v1" stroke="H" stroke-width="3" stroke-linecap="round"/>`,
  cord: `<path d="M14 40c-9-8-6-24 5-24 12 0 12 16 3 16-8 0-6-22 12-25" stroke="S" stroke-width="8" stroke-linecap="round" fill="none"/><path d="M14 40c-9-8-6-24 5-24 12 0 12 16 3 16-8 0-6-22 12-25" stroke="C" stroke-width="4" stroke-linecap="round" fill="none"/>`,
  apple: `<path d="M24 15c8-5 18-1 17 10-1 9-7 18-12 18-2 0-3-1-5-1s-3 1-5 1C14 43 8 34 7 25 6 14 16 10 24 15z" fill="C"/><path d="M33 13c5 1 9 5 8 12-1 9-7 18-12 18 6-9 8-20 4-30z" fill="S"/><path d="M24 15c0-5 2-8 6-10" stroke="#6B4A2E" stroke-width="3" stroke-linecap="round" fill="none"/><ellipse cx="15" cy="22" rx="3" ry="4.500" fill="H"/>`,
  pot: `<path d="M33 20c10-3 11 12 0 13" stroke="S" stroke-width="4" fill="none"/><path d="M12 25 4 18" stroke="S" stroke-width="6" stroke-linecap="round"/><path d="M10 20h26c1 14-5 21-13 21S9 34 10 20z" fill="C"/><path d="M10 20c2-7 24-7 26 0z" fill="H"/><circle cx="23" cy="12" r="3" fill="S"/><path d="m24 24-3 5 4 3-2 5" stroke="S" stroke-width="2" fill="none"/>`,
  shard: `<path d="M22 4 39 17l-5 22-17 5L7 25z" fill="C"/><path d="M22 4 39 17 24 22z" fill="H"/><path d="M39 17l-5 22-17 5 7-22z" fill="S"/>`,
  block: `<path d="M5 17 24 8l19 9-19 9z" fill="H"/><path d="M5 17v15l19 9V26z" fill="C"/><path d="M43 17v15l-19 9V26z" fill="S"/>`,
  scroll: `<path d="M12 8h24v32H12z" fill="#F2E6C8"/><rect x="7" y="4" width="34" height="8" rx="4" fill="C"/><rect x="7" y="36" width="34" height="8" rx="4" fill="S"/><path d="M18 18h12M18 24h12M18 30h7" stroke="C" stroke-width="3" stroke-linecap="round"/>`,
  ring: `<circle cx="24" cy="25" r="15" stroke="C" stroke-width="8" fill="none"/><path d="M24 10a15 15 0 0 1 15 15" stroke="H" stroke-width="8" fill="none"/><path d="M12 12l5 5M34 36l5 4M9 28l5 0" stroke="S" stroke-width="4" stroke-linecap="round"/>`,
  candy: `<path d="M14 24 4 14v20zM34 24l10-10v20z" fill="S"/><circle cx="24" cy="24" r="13" fill="C"/><path d="M16 15c6 3 10 9 11 21" stroke="H" stroke-width="5" fill="none"/>`,
  bell: `<path d="M24 6c9 0 13 7 13 15 0 7 2 10 5 13H6c3-3 5-6 5-13 0-8 4-15 13-15z" fill="C"/><path d="M27 6c7 1 10 8 10 15 0 7 2 10 5 13H30c2-9 1-19-3-28z" fill="S"/><circle cx="24" cy="38" r="5" fill="S"/><path d="M24 7V3" stroke="S" stroke-width="4" stroke-linecap="round"/>`,
}
const SHAPE_OF                                      = {
  [FREE_BALL]: 'ball',
  'great-ball': 'ball',
  'ultra-ball': 'ball',
  'net-ball': 'ball',
  'dusk-ball': 'ball',
  'timer-ball': 'ball',
  'metal-coat': 'plate',
  'kings-rock': 'crown',
  'dragon-scale': 'scale',
  'deep-sea-scale': 'scale',
  'prism-scale': 'scale',
  'up-grade': 'disc',
  'dubious-disc': 'disc',
  protector: 'shield',
  electirizer: 'gadget',
  magmarizer: 'gadget',
  'reaper-cloth': 'cloth',
  'deep-sea-tooth': 'tooth',
  'razor-fang': 'tooth',
  sachet: 'pouch',
  'whipped-dream': 'cream',
  'razor-claw': 'claw',
  'oval-stone': 'oval',
  'strawberry-sweet': 'berry',
  'linking-cord': 'cord',
  'tart-apple': 'apple',
  'sweet-apple': 'apple',
  'cracked-pot': 'pot',
  'chipped-pot': 'pot',
  'black-augurite': 'shard',
  'peat-block': 'block',
  'scroll-of-darkness': 'scroll',
  'scroll-of-waters': 'scroll',
  'galarica-cuff': 'ring',
  'galarica-wreath': 'ring',
  'rare-candy': 'candy',
  'lucky-egg': 'oval',
  'soothe-bell': 'bell',
  everstone: 'shard',
}

// Invented shapes, not the games' maps, in 124 by 82: the coast, and a landmark each, so that an island is known before
// its name is read.
const ISLANDS                                                      = {
  kanto: [
    `M20 44C14 28 34 14 54 20s22-8 40-4 24 22 14 36-28 12-44 16-38-4-44-24z`,
    `<path d="M40 54v-6" stroke="#6B4A2E" stroke-width="3"/><circle cx="40" cy="44" r="7" fill="#3F9A55"/><path d="M54 50v-6" stroke="#6B4A2E" stroke-width="3"/><circle cx="54" cy="40" r="7" fill="#3F9A55"/><path d="M66 54V38l10-8 10 8v16z" fill="#fff"/><path d="m63 39 13-11 13 11z" fill="#7A1F14"/>`,
  ],
  johto: [
    `M12 40c2-18 24-26 42-22s16 10 32 6 28 6 24 24-26 20-46 18-54-6-52-26z`,
    `<path d="M58 54V44h12v10zM55 45l9-7 9 7zM57 37l7-6 7 6zM59 30l5-5 5 5zM63 25v-7h2v7z" fill="#8C3B2A"/><path d="M42 54v-6" stroke="#6B4A2E" stroke-width="3"/><circle cx="42" cy="44" r="7" fill="#3F9A55"/><path d="M86 53v-6" stroke="#6B4A2E" stroke-width="3"/><circle cx="86" cy="43" r="7" fill="#3F9A55"/>`,
  ],
  hoenn: [
    `M24 24c14-14 32-8 46-10s36 4 36 22-8 18-12 28-22 6-34 2-30 6-38-8-10-22 2-34z`,
    `<path d="m38 53 18-30 9 13 6-8 14 25z" fill="#8A5A44"/><path d="m56 23 6 9-6 4-7-2z" fill="#F2622E"/><path d="M26 54q8-7 16 0t16 0 16 0 16 0" stroke="#fff" stroke-width="3" fill="none"/>`,
  ],
  sinnoh: [
    `M10 48c0-14 18-16 26-26s30-14 48-6 32 20 24 34-22 14-40 16-58 4-58-18z`,
    `<path d="m38 53 18-30 9 13 6-8 14 25z" fill="#7C78A8"/><path d="m56 23 6 9-6 4-7-2z" fill="#fff"/><path d="m72 53 12-20 14 20z" fill="#9A96C4"/><path d="m84 33 5 7-5 2-4-2z" fill="#fff"/>`,
  ],
  unova: [
    `M22 20c18-10 34 0 48-6s36 8 34 26 4 22-18 26-26-8-44 0-32-8-30-22-6-16 10-24z`,
    `<path d="M42 54V36h9v18zM53 54V26h11v28zM66 54V32h9v22zM77 54V40h9v14z" fill="#5A6478"/><path d="M57 31h3M57 37h3M57 43h3M69 38h3M69 44h3M45 42h3" stroke="#FFD75E" stroke-width="3"/>`,
  ],
  kalos: [
    `M16 34C24 16 44 12 62 16s34-4 42 12 0 34-18 38-26 0-42 2-36-14-28-34z`,
    `<path d="M52 54q9-8 11-34h2q2 26 11 34h-7q-5-8-10 0z" fill="#4B5C8C"/><path d="M57 42h14" stroke="#4B5C8C" stroke-width="3"/><path d="M38 53v-6" stroke="#6B4A2E" stroke-width="3"/><circle cx="38" cy="43" r="7" fill="#3F9A55"/><path d="M88 53v-6" stroke="#6B4A2E" stroke-width="3"/><circle cx="88" cy="43" r="7" fill="#3F9A55"/>`,
  ],
  alola: [
    `M20 50c-8-12 6-22 18-26s18-14 36-10 36 14 34 30-16 14-26 20-54 2-62-14z`,
    `<path d="M50 54q6-14 2-26" stroke="#7A5230" stroke-width="4" fill="none"/><path d="M52 28q-12-6-16 5 8-4 16-5zm0 0q-6-12 6-14-3 8-6 14zm0 0q12-7 17 4-8-3-17-4zm0 0q8 2 8 12-5-7-8-12z" fill="#2F8F55"/><path d="m66 54 12-18 12 18z" fill="#8A4A32"/>`,
  ],
  galar: [
    `M26 22C40 8 62 16 76 14s28 16 26 32-20 16-32 20-28-4-42-2S8 34 26 22z`,
    `<path d="M64 54V28" stroke="#fff" stroke-width="4"/><path d="M64 28 62 10l5 1zm0 0 17 6-3 4zm0 0-14 11-2-4z" fill="#fff"/><circle cx="64" cy="28" r="3" fill="#7A3A62"/><path d="M28 54q12-12 24 0zM76 54q10-10 22 0z" fill="#4E9B5B"/>`,
  ],
}

// By day, in 160 by 100: where a species comes by most.
const SKY =
  '<path d="M0 0h160v100H0z" fill="#9fd8ff"/><path d="M0 34h160v66H0z" fill="#c9ebff"/><circle cx="98" cy="19" r="10" fill="#fff0a8"/>'
const tree = (x        , y        ) =>
  `<g transform="translate(${x} ${y}) scale(1.05)"><path d="M-2 32h4v7h-4z" fill="#6b4a2f"/><path d="M0 0l-9 20H9zM0 10l-11 22h22z" fill="#2f7a45"/></g>`
const SCENES                            = {
  meadow: `<path d="M0 62q40-12 80-4t80-4v46H0z" fill="#7cc65a"/><path d="M0 76q50-10 160 0v24H0z" fill="#5fb046"/><path d="M24 84v.1M52 91v.1M118 86v.1" stroke="#fff" stroke-width="5" stroke-linecap="round"/><path d="M38 92v.1M98 93v.1M136 92v.1" stroke="#ffd75e" stroke-width="5" stroke-linecap="round"/>`,
  hills: `<circle cx="38" cy="104" r="52" fill="#d9a86a"/><circle cx="118" cy="112" r="62" fill="#c08a4e"/><path d="M0 84q70-12 160 2v14H0z" fill="#8fae4d"/>`,
  mountains: `<path d="M-8 84 40 26l46 58z" fill="#8e97a8"/><path d="M58 84 108 18l58 66z" fill="#77819a"/><path d="M29 39.500 40 26l11 14-6 4-5-4-5 4zM95 35l13-17 15 17-8 5-7-5-6 5z" fill="#fff"/><path d="M0 82h160v18H0z" fill="#7aa460"/>`,
  lake: `<path d="M0 58q40-14 80-6t80-4v20H0z" fill="#6db15a"/><path d="M0 64h160v36H0z" fill="#3f9be0"/><path d="M18 74h22M62 81h26M112 72h24M30 91h18M104 92h30" stroke="#fff" stroke-width="2.500" stroke-linecap="round" opacity=".7"/>`,
  forest: `<path d="M0 60h160v40H0z" fill="#4f9a52"/>${tree(14, 34)}${tree(46, 28)}${tree(84, 33)}${tree(118, 26)}${tree(148, 34)}<path d="M0 86q80-9 160 0v14H0z" fill="#66b35c"/>`,
}

// ── Where they are ──

/**
 * The picture of an item or a ticket, by its id in the Mart and the Bag; null for one there is none of, as Herdr logs an
 * error for a missing file.
 * @param isBig for 200 points and more; otherwise for a row or a button.
 */
export const goodPath = (id        , isBig = false)                =>
  Object.hasOwn(STONES, id) || Object.hasOwn(SHAPE_OF, id) || TRAVEL_REGIONS.some(r => id === `ticket-${r.id}`)
    ? `${FOLDER}/${id}${isBig ? '-big' : ''}.svg`
    : null
/** @param as `far`: without its colours, for one that is still closed. `big`: over its card, at the bottom of a square. */
export const islandPath = (id          , as                ) => `${FOLDER}/island-${id}${as ? `-${as}` : ''}.svg`
/** Eight wide to five high. */
export const scenePath = (id           ) => `${FOLDER}/scene-${id}.svg`

// ── For the build ──

const inkOn = (c       ) => (contrast(c, INK) > contrast(c, WHITE) ? INK : WHITE)

// Nearly black is lost on a dark card, and nearly white on a light one.
const colourOf = (id        ) => {
  const color = (itemById(id)?.color ?? '#e3350d')         
  const onWhite = contrast(color, WHITE)
  return onWhite > 9 ? mix(color, WHITE, 0.25) : onWhite < 1.1 ? mix(color, DARK, 0.12) : color
}

function stone(c       , sign        ) {
  const ink = inkOn(c)
  const mark = sign.replace(/^<svg[^>]*>|<\/svg>\s*$/g, '').replaceAll('#000', ink)
  return `<path d="M23 3 40 12l4 20-15 13L9 39 4 17z" fill="${c}"/><path d="M23 3 40 12 26 15z" fill="${mix(c, WHITE, 0.5)}"/><path d="M4 17 23 3l3 12-14 7z" fill="${mix(c, WHITE, 0.3)}"/><path d="M40 12l4 20-15 13 4-15z" fill="${mix(c, DARK, 0.28)}"/><path d="M29 45 9 39l3-17 21 8z" fill="${mix(c, DARK, 0.14)}"/><g transform="translate(13 14) scale(.9)" fill="${ink}">${mark}</g>`
}
// Its pale rim: where Herdr scales a picture it mixes a straight edge with the black of the clear pixel beside it.
const ticket = (c       ) =>
  `<path d="M4 13h40v7a4 4 0 0 0 0 8v7H4v-7a4 4 0 0 0 0-8z" fill="${mix(c, DARK, 0.12)}" stroke="${mix(c, DARK, 0.12)}" stroke-opacity=".02" stroke-width="2"/><path d="M8 17h22v14H8z" fill="#FFF8E8"/><path d="M34 16v16" stroke="#fff" stroke-width="2" stroke-dasharray="3 3"/><path d="M11 26h16l-3 4H14zM19 25v-7l6 7z" fill="#1F3E7A"/>`
const shape = (c       , name                     ) =>
  SHAPES[name]
    .replaceAll('"C"', `"${c}"`)
    .replaceAll('"S"', `"${mix(c, DARK, 0.28)}"`)
    .replaceAll('"H"', `"${mix(c, WHITE, 0.5)}"`)

function island(id          , c       , isFar         ) {
  const [coast, landmark] = ISLANDS[id]
  const [shallows, beach, land] = isFar ? ['#2F8996', '#4C808A', '#5E8F98'] : ['#5FC1C9', '#F5E3B3', c]
  const dim = landmark.replace(/(fill|stroke)="#[0-9A-Fa-f]+"/g, '$1="#0B3F48"')
  return `<path d="${coast}" transform="translate(-8 -4) scale(1.13)" fill="${shallows}"/><path d="${coast}" transform="translate(0 2)" fill="${beach}"/><path d="${coast}" transform="translate(6 1) scale(.9)" fill="${land}"/>${isFar ? `<g opacity=".28">${dim}</g>` : landmark}`
}

const file = (inner        , box        , width        , height        ) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${box}" fill="none">${inner}</svg>\n`

/** Each picture's file, by its name. @param icons those of icons.ts, for the signs on the stones. */
export function goodsFiles(icons                        )                         {
  const goods                     = [
    ...Object.entries(STONES).map(([id, sign])                   => [id, stone(colourOf(id), icons[`${sign}.svg`] )]),
    ...Object.entries(SHAPE_OF).map(([id, name])                   => [id, shape(colourOf(id), name)]),
    ...TRAVEL_REGIONS.map((r)                   => [`ticket-${r.id}`, ticket(r.color         )]),
  ]
  // Herdr keeps a picture in memory at the size its file names: a small one for the rows, a big one for the one chosen.
  // The small one is as large as the ticket of the Region at 250 percent.
  return Object.fromEntries([
    ...goods.flatMap(([id, inner]) => [
      [`${id}.svg`, file(inner, '0 0 48 48', 144, 144)],
      [`${id}-big.svg`, file(inner, '0 0 48 48', 240, 240)],
    ]),
    // The coast is wider than the island's own box. No file is smaller than it is drawn: Herdr mixes into the edge of an
    // enlarged picture what lies beside it in its memory, and that is a line.
    ...TRAVEL_REGIONS.flatMap(({ id, color }) => {
      const near = island(id, color         , false)
      return [
        [`island-${id}.svg`, file(near, '-6 -6 136 94', 204, 141)],
        [`island-${id}-far.svg`, file(island(id, color         , true), '-6 -6 136 94', 204, 141)],
        [`island-${id}-big.svg`, file(near, '-20 -65 152 152', 240, 240)],
      ]
    }),
    ...Object.entries(SCENES).map(([id, land]) => [
      `scene-${id}.svg`,
      file(
        `<clipPath id="c"><rect width="160" height="100" rx="15"/></clipPath><g clip-path="url(#c)">${SKY}${land}</g>`,
        '0 0 160 100',
        208,
        130,
      ),
    ]),
  ])
}
