// What another computer changed, first read by a write of this one's own, is on its strip at once though nobody there
// moves.
import assert from 'node:assert/strict'
import { test } from 'node:test'

import type { Act } from '../../src/game/desk'
import { emptySave, SAVE_VERSION } from '../../src/game/save'
import { CLEAR } from '../../src/game/sprite'
import { FORMAT } from '../../src/herdr/shared'
import { member } from '../game/world'
import { seeded, world } from './far'

type Player = Awaited<ReturnType<ReturnType<typeof world>['player']>>
const say = (args: string) => (it: Player) => it.command('pokemon', args)
const act = (what: Act) => (it: Player) => it.act(what)
const into = { number: 134, form: 'regular' }

// How tall it is, the region's label, and who is there.
const seenIn = (drawn: any) => {
  if (!drawn) return null
  const all = drawn.props.children.flat()
  const { rows, scene } = all.find((c: any) => c.type === 'Raster').props
  const label = all.find((c: any) => c.key === 'region' || c.props?.props?.act === 'tickets')?.props.props.rows[0].text
  // By a colour that only one of them has, brighter or darker as it wakes or sleeps.
  const looks = scene.layers
    .filter((l: any) => l.who > 0)
    .map((l: any) => (l.img.pixels.some((c: number) => c !== CLEAR && c >> 16 && c & 255) ? 'Vaporeon' : 'another'))
  return { rows, label, looks }
}

// `off` and the size are each computer's own.
for (const [what, change, isSeen] of [
  ['sails', act({ do: 'sail', to: 'johto' }), true],
  ['has one evolve', act({ do: 'evolve', id: 'e', as: 'eevee|regular', into, item: 'water-stone' }), true],
  ['adds one', say('add pichu'), true],
  ['names one', act({ do: 'name', id: 'e', name: 'Bo' }), false],
  ['hides its strip', say('off'), false],
  ['makes its strip small', say('size small'), false],
] as [string, (it: Player) => Promise<unknown>, boolean][])
  for (const own of ['a write', 'a purchase'])
    test(`the other computer ${what}, and ${own} here is the first to read it: it is drawn at once`, async t => {
      const random = seeded(1)
      t.mock.method(Math, 'random', random)
      const w = world(random)
      t.mock.method(Date, 'now', w.now)
      const journey = {
        current: 'kanto',
        tickets: ['johto'],
        starters: { kanto: { species: 'charmander' }, johto: { species: 'chikorita' } },
      }
      const party = [member('eevee', { id: 'e', gender: 'male' })]
      const save = { ...emptySave(), version: SAVE_VERSION, earned: 40_000, bag: { 'water-stone': 1 }, party, journey }
      w.cores.put('a', { format: FORMAT, state: 'live', writers: {}, store: JSON.stringify({ save }) })
      const [a, b] = [await w.player('a'), await w.player('b')]
      let shown = seenIn(await b.draw())
      // As Herdr does: only when it is asked to.
      const goOn = async (ms: number, isOver = () => false) => {
        for (let n = 0; n < ms && !isOver(); n += 50) {
          await w.advance(50)
          if (b.due()) shown = seenIn(await b.draw())
        }
      }
      const nameHere = () => b.desk().party[0]!.name
      b.agent('mood', { mood: 'sleep' })
      await goOn(1000)
      const was = shown
      let isIn = false
      void change(a)
      // Long enough for a write over that line, and no look of its own comes in it.
      await goOn(1500)
      assert.deepEqual([shown, nameHere()], [was, 'Eevee'], 'nothing has told it yet')
      const work = own === 'a write' ? b.settle('nothing') : b.act({ do: 'buy', id: 'great-ball', qty: 1 })
      void work.finally(() => (isIn = true))
      await goOn(5000, () => isIn)
      assert.ok(isIn)
      await goOn(400)
      const now = shown
      if (what === 'has one evolve') {
        assert.equal(b.glance().film, 'e Vaporeon', 'its screen plays')
        assert.deepEqual(now, was, 'and the old form stands there until then')
      } else if (isSeen) assert.notDeepEqual(now, was)
      else assert.deepEqual(now, was)
      assert.equal(nameHere(), what === 'names one' ? 'Bo' : 'Eevee')
      await goOn(25_000)
      if (what === 'has one evolve') assert.deepEqual([shown?.looks, nameHere()], [['Vaporeon'], 'Vaporeon'])
      else assert.deepEqual(shown, now, 'and that was all')
    })
