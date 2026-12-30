// What the strip and the windows draw of a Pokémon, for every species and form there is, not a few of them.
import { drawn } from './stand-in'

import assert from 'node:assert/strict'
import { test } from 'node:test'

import type { FightSigns } from '../../src/game/bout'
import { deskOf, familyOf } from '../../src/game/desk-read'
import { isWildForm } from '../../src/game/encounter'
import { displayName, emptySave, formName } from '../../src/game/save'
import { initialStatus, layersOf, newScene } from '../../src/game/scene'
import type { Status } from '../../src/game/scene'
import { SPECIES } from '../../src/game/species-data'
import { sourcesOf } from '../../src/herdr/art'
import { FEMALE, FORMS } from '../../src/herdr/art-forms'
import { widthOf } from '../../src/herdr/look'
import { boxed, deskFor, saveOf } from '../desk-sample'
import { creature } from './scenes'

const { drawTags, tagsOf, textWidth } = await import('../../src/herdr/fight-signs')
const { P, SIZES } = await import('../../src/herdr/strip')
const { box } = await import('../../src/herdr/view-box')
const { whereOf } = await import('../../src/herdr/view-dex')

const KINDS = Object.entries(SPECIES).flatMap(([species, { forms }]) =>
  ['regular', ...Object.keys(forms)].map(form => ({ species, form, name: displayName(species, form) })),
)

test('the large picture asked for is of that very form and colour, or its own small one from the strip', () => {
  const wrong: string[] = []
  let small = 0
  for (const { species, form, name } of KINDS)
    for (const isShiny of [false, true])
      for (const gender of ['female', 'male', null] as const) {
        const { sources } = sourcesOf(species, { form, isShiny, gender })!
        const own = `sprite:${isShiny ? 'shiny' : 'regular'}/${form === 'regular' ? species : `${species}-${form}`}`
        // Marshadow's "gen7" looks as the plain one does; its shiny does not.
        const isPlain = form === 'regular' || (species === 'marshadow' && form === 'gen7' && !isShiny)
        const file = isPlain ? `${NAMES.indexOf(species) + 1}` : FORMS[species]?.[form]
        const isHers = gender === 'female' && FEMALE.has(file!)
        const large = sources.slice(0, -1)
        const fits = large.every(
          (path, i) =>
            path ===
            `pokemon/other/${i === large.length - 1 ? 'official-artwork' : 'home'}/${isShiny ? 'shiny/' : ''}${isHers && !i ? 'female/' : ''}${file}.png`,
        )
        if (sources.at(-1) !== own || !fits) wrong.push(`${name} ${isShiny} ${gender}: ${sources.join(' ')}`)
        if (!large.length) small++
      }
  assert.deepEqual([wrong.length, wrong.slice(0, 5)], [0, []])
  // Those the large pictures lack, shiny or not, times the three genders.
  assert.equal(small, 3 * SMALL.length)
  for (const [species, form, isShiny] of SMALL) {
    const { sources } = sourcesOf(species, { form, isShiny })!
    assert.equal(sources.length, 1, `${species} ${form} ${isShiny}: ${sources}`)
  }
  assert.equal(sourcesOf('mew', { form: 'of-a-newer-version' }), null)
})

// By the strip's pictures: the large ones have no such form, or one that looks otherwise.
const both = (species: string, form: string) => [false, true].map(isShiny => [species, form, isShiny] as const)
const SMALL = [
  ...[
    ['lugia', 'shadow'],
    ['spinda', 'blank'],
    ['spinda', 'filled'],
    ['kleavor', 'noble'],
    ...['arcanine', 'electrode', 'lilligant', 'avalugg'].map(species => [species, 'hisui-noble']),
    ...Object.keys(SPECIES.alcremie!.forms)
      .filter(form => form.endsWith('-plain'))
      .map(form => ['alcremie', form]),
  ].flatMap(([species, form]) => both(species!, form!)),
  ...['red', 'orange', 'yellow', 'green', 'blue', 'indigo', 'violet'].map(c => ['minior', `${c}-gen7`, true] as const),
  ['marshadow', 'gen7', true] as const,
  ['pikachu', 'starter', true] as const,
  ['eevee', 'starter', true] as const,
]

test('one that is down lies inside the strip with its sign, whatever its shape', () => {
  const cut: string[] = []
  // What fit() makes of the game's 2,658 sprites: 10 to 47 by 10 to 22 pixels, on a small strip 5 to 27 by 10 to 12.
  for (const [rows, least, most, low, high] of [
    [14, 10, 47, 10, 22],
    [9, 5, 27, 10, 12],
  ] as const)
    for (let width = least; width <= most; width++)
      for (let height = low; height <= high; height++) {
        const status: Status = {
          ...initialStatus(),
          actors: [newScene(60)],
          fight: { party: [{ name: 'x', level: 1, hp: 0, isDown: true }], wild: 100 },
        }
        const look = { phase: 'day', landscape: 'hills', weather: 'clear' } as const
        const { layers } = layersOf(status, [creature(width, height, 1)], 136, rows, look, 160)
        const own = layers.findIndex(l => l.who === 2)
        // The sign of sleep is painted right after it.
        if (layers[own]!.top < 0 || layers[own + 1]!.top < 0) cut.push(`${width}x${height} on ${rows} rows`)
      }
  assert.deepEqual([cut.length, cut.slice(0, 5)], [0, []])
})

const widest = [...KINDS].sort((a, b) => textWidth(b.name, 12.5) - textWidth(a.name, 12.5)).map(it => it.name)
const SPOTS = { foe: { x: 30, up: 22, width: 20 }, party: [2, 20, 40].map(x => ({ x, up: 0 })), pops: [] }
const textsIn = (it: any): string[] =>
  typeof it === 'string' ? [it] : (it?.of?.kids ?? []).flatMap((kid: unknown) => textsIn(kid))

test('every name over a head and at the feet is inside the strip, or ends in dots and is spoken whole', () => {
  const lost: string[] = []
  // From the narrowest there is to where the names at the feet have all the room they want.
  for (const room of [285, 352, 700, 777, 1000, 1400])
    for (const [i, { name }] of KINDS.entries()) {
      const others = [name, widest[i % 3]!, widest[(i % 3) + 1]!]
      // At the narrowest also with all three down, which takes the most room.
      const isDown = i % 2 === 0
      const fight: FightSigns = {
        foe: { name, level: 100, isShiny: true, hp: 50 },
        party: others.map(name => ({ name, level: 100, hp: isDown ? 0 : 50, isDown })),
        moves: null,
        hint: null,
        words: null,
      }
      const tags = tagsOf(
        fight,
        { spots: SPOTS, width: Math.ceil(room / P), height: SIZES.normal / P } as any,
        room,
        false,
      )
      const drawn = drawTags(tags, 0) as any[]
      tags.forEach(({ tag, children }, k) => {
        const where = `${room} ${tag.id} ${name}`
        if (tag.left < 0 || tag.left + tag.w > room) lost.push(`${where}: ${tag.left} + ${tag.w}`)
        const whole = tag.who === 'wild' ? name : others[tag.who as number]!
        const shown = (children as any[]).find(c => textsIn(c)[0] === whole)
        const said = drawn[k].of.accessibility_label?.[0]
        if (said?.startsWith(',') || (shown?.of.text_ellipsis && !said?.includes(whole)))
          lost.push(`${where}: cut and not spoken`)
      })
      const feet = tags.filter(it => typeof it.tag.who === 'number').sort((a, b) => a.tag.left - b.tag.left)
      for (let k = 1; k < feet.length; k++)
        if (feet[k]!.tag.left < feet[k - 1]!.tag.left + feet[k - 1]!.tag.w) lost.push(`${room} ${name}: overlap`)
    }
  assert.deepEqual([lost.length, lost.slice(0, 5)], [0, []])
})

const NAMES = Object.keys(SPECIES)

test('the Pokédex reads every species and form as unseen, seen and caught: its own number, name and types, or nothing', () => {
  const wrong: string[] = []
  for (const state of ['unseen', 'seen', 'caught'] as const) {
    const entry = { seen: 1, caught: state === 'caught' ? 1 : 0, shiny: 0, first: 1 }
    const dex = state === 'unseen' ? {} : Object.fromEntries(NAMES.map(n => [n, entry]))
    const desk = deskOf({
      save: { ...emptySave(), dex },
      cash: 0,
      now: { landscape: 'lake', phase: 'day' },
      isFullMoon: false,
    })
    const ids = desk.regions.map(r => r.id)
    for (const { species, form, name } of KINDS) {
      const number = NAMES.indexOf(species) + 1
      const page = desk.page(number, form)!
      const info = SPECIES[species]!
      const types = (form === 'regular' ? info.types : info.forms[form]!.types).join()
      const fits =
        page.number === number &&
        page.state === state &&
        page.form === form &&
        ids.includes(page.region) &&
        (state === 'unseen'
          ? page.species === null && page.name === null && !page.types.length && !page.forms.length
          : page.species === species &&
            page.name === name &&
            page.types.join() === types &&
            page.forms.join() === Object.keys(info.forms).join())
      const where = whereOf(page, desk).text
      const isNever = state !== 'unseen' && !isWildForm(species, form)
      // Of one not seen not even that it never comes by is told of its form.
      if (!fits || where.startsWith('This form never') !== isNever) wrong.push(`${state} ${name}: ${where}`)
    }
    for (const [i, species] of NAMES.entries()) {
      const steps = (list: ReturnType<typeof familyOf>): typeof list => list.flatMap(s => [s, ...steps(s.next)])
      const family = steps(familyOf(desk, i + 1))
      if (family.length && !family.some(s => s.number === i + 1)) wrong.push(`${state} ${species}: not in its family`)
      for (const s of family)
        if (s.state === 'unseen' && (s.name !== null || s.types.length))
          wrong.push(`${state} ${species}: leaks ${s.number}`)
    }
  }
  assert.deepEqual([wrong.length, wrong.slice(0, 8)], [0, []])
})

test('with a nickname the PC Box says what each species and form is, form and all, clear of the close button', () => {
  const lost: string[] = []
  for (const [n, { species, form, name }] of KINDS.entries()) {
    const desk = deskFor(saveOf({ party: [], box: [boxed('b', species, 50, { form, nickname: 'Bo' })] }))
    for (const size of [
      [480, 307],
      [640, 410],
      [1180, 755],
    ] as [number, number][]) {
      const { parts, ui } = drawn(box, desk, { ...box.start(desk), at: 'b' }, size)
      const over = parts.get('over')
      const said = textsIn({ of: over }).join('')
      const number = String(NAMES.indexOf(species) + 1).padStart(3, '0')
      const isWhole =
        said === `${name}, No. ${number}` || said === name || (form !== 'regular' && said === formName(form))
      const isSpoken = over?.accessibility_label?.[0] === `${name}, No. ${number}`
      const room = ui.sideWidth - (ui.size.isSmall ? 14 : 24) - 62
      if (!isWhole || !isSpoken || widthOf(said) * ui.size.text.strong > room)
        lost.push(`${n} ${name} at ${size[0]}: ${said}`)
    }
  }
  assert.deepEqual([lost.length, lost.slice(0, 8)], [0, []])
})

test('however narrow the strip, the start of every name over a head is to be read', () => {
  const lost = KINDS.filter(({ name }) => {
    const fight: FightSigns = {
      foe: { name, level: 100, isShiny: true, hp: 50 },
      party: [],
      moves: null,
      hint: null,
      words: null,
    }
    const scene = { spots: { ...SPOTS, foe: { x: 9, up: 22, width: 20 } }, width: 18, height: SIZES.normal / P } as any
    const [{ children }] = tagsOf(fight, scene, 126, false) as any
    const shown = children.find((c: any) => textsIn(c)[0] === name)
    return (shown.of.w?.[0] ?? textWidth(name, 12.5)) < Math.min(textWidth(name, 12.5), 50)
  })
  assert.deepEqual(lost, [])
})
