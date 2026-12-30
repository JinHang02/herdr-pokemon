// Two things of the game in the same moment: the strip is hidden or changes its size in the middle of another.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { TestContext } from 'node:test'

import { emptySave, SAVE_VERSION, xpForLevel } from '../../src/game/save'
import { FORMAT } from '../../src/herdr/shared'
import { member } from '../game/world'
import { LEAD, seeded, world } from './far'

async function shared(t: TestContext, starters: object = {}, more: object = {}) {
  const random = seeded(3)
  t.mock.method(Math, 'random', random)
  const w = world(random, new Date(2026, 11, 23, 10).getTime())
  t.mock.method(Date, 'now', w.now)
  const { cores, advance } = w
  const mon = (species: string, extra: object = {}) =>
    member(species, { id: species, gender: 'male', next: [], xp: xpForLevel(20), ...extra })
  const save = {
    ...emptySave(),
    version: SAVE_VERSION,
    earned: 40_000,
    party: [mon('eevee'), mon('charizard')],
    bag: { 'water-stone': 1, 'great-ball': 4 },
    journey: {
      current: 'kanto',
      tickets: ['johto'],
      starters: { kanto: { species: 'charmander' }, johto: { species: 'chikorita' }, ...starters },
    },
    ...more,
  }
  cores.put('a', { format: FORMAT, state: 'live', writers: {}, store: JSON.stringify({ save }) })
  const saved = () => JSON.parse(cores.get('a').value.store).save
  const here: any = await w.player('a')
  let isHidden = false
  // As Herdr goes on: it draws when asked, and a window looks at the desk.
  const goOn = async (ms: number) => {
    for (let gone = 0; gone < ms; gone += 50) {
      await advance(50)
      here.desk()
      if (here.due()) (await (isHidden ? here.hide() : here.draw()), await here.draw('screen'))
    }
  }
  const until = async (check: () => unknown, what: string) => {
    for (let n = 0; n < 2000 && !check(); n++) await goOn(50)
    assert.ok(check(), what)
  }
  const asked = async <T>(work: Promise<T>): Promise<T> => {
    let isIn = false
    void work.finally(() => (isIn = true))
    await until(() => isIn, 'it answers')
    return work
  }
  const hide = async (to: boolean) => ((isHidden = to), await (to ? here.hide() : here.draw()))
  // What covers the strip, such as a crossing.
  const cover = async () => (await here.draw('screen'))?.type ?? null
  const inBall = async () => {
    here.use('great-ball')
    here.wild('caterpie')
    await until(() => here.glance().wild?.isOut, 'one is out')
    for (let n = 0; n < 400 && here.glance().ball !== 'wobble'; n++) {
      if (!here.glance().ball) await here.click()
      await goOn(50)
    }
    assert.equal(here.glance().ball, 'wobble')
  }
  await here.draw('screen')
  return { ...w, here, saved, goOn, until, asked, hide, cover, inBall }
}

test('the strip hidden under an evolution that plays over a window: the window goes on showing what is so', async t => {
  const { here, saved, goOn, until, asked, hide } = await shared(t)
  // One that is out stands still for the window, and holds up nothing asked for in it.
  here.wild('caterpie')
  await until(() => here.glance().wild?.isOut, 'one is out')
  await here.window(true)
  const into = { number: 134, form: 'regular' }
  void here.act({ do: 'evolve', id: 'eevee', into, item: 'water-stone', as: 'eevee|regular' })
  await until(() => here.glance().film, 'it plays')
  await goOn(1000)
  await hide(true)
  await goOn(3000)
  assert.equal(saved().party[0].species, 'vaporeon')
  assert.equal(here.desk().party[0].species, 'vaporeon')
  assert.ok(((await asked(here.act({ do: 'name', id: 'charizard', name: 'Zed' }))) as any).isDone)
  assert.equal(here.desk().party[1].name, 'Zed')
  await hide(false)
  await until(() => !here.glance().film, 'it ends')
  assert.equal(here.desk().party[0].species, 'vaporeon')
})

test('one that has just come evolves before the strip has drawn it: its evolution plays all the same', async t => {
  const { here, saved, goOn, until, asked } = await shared(t)
  await asked(here.command('pokemon', 'deposit eevee'))
  await goOn(3000)
  void here.command('pokemon', 'add eevee')
  await until(() => saved().party.length === 2, 'it came')
  assert.equal(here.glance().walkers, 1, 'the strip has drawn it already')
  void here.command('pokemon', 'give water-stone eevee')
  await until(() => here.glance().film, 'it plays')
  await until(() => !here.glance().film, 'it ends')
  assert.equal(here.desk().party[1].species, 'vaporeon')
})

const slow = async (t: TestContext, artMs: number) => {
  const box = [member('pikachu', { id: 'pikachu', gender: 'male' })]
  const it = await shared(t, {}, { box, bag: { 'water-stone': 1, 'thunder-stone': 1 } })
  it.line.artMs = artMs
  await it.here.window(true)
  return it
}

test('one put in the party in a window and evolved there before its picture has come: its evolution plays', async t => {
  const { here, goOn, until, asked } = await slow(t, 3000)
  await asked(here.act({ do: 'move', id: 'pikachu', to: 'party' }))
  await goOn(500)
  const into = { number: 26, form: 'regular' }
  void here.act({ do: 'evolve', id: 'pikachu', into, item: 'thunder-stone', as: 'pikachu|regular' })
  await until(() => here.glance().film, 'it plays')
  assert.equal(here.glance().film, 'pikachu Raichu')
})

test('an evolution asked for in a window plays over it, also when the new picture takes longer than the answer', async t => {
  const { here, until, asked } = await slow(t, 7000)
  const into = { number: 134, form: 'regular' }
  await asked(here.act({ do: 'evolve', id: 'eevee', into, item: 'water-stone', as: 'eevee|regular' }))
  assert.equal(here.glance().film, undefined, 'the answer has waited for it')
  await until(() => here.glance().film, 'it plays')
})

test('the strip hidden while the ball wobbles: the Bag has it used up, as nobody sees the ball', async t => {
  const { here, saved, goOn, until, hide, inBall } = await shared(t)
  const owned = () => here.desk().bag.find((i: any) => i.id === 'great-ball').count
  await inBall()
  await until(() => saved().bag['great-ball'] === 3, 'it is kept')
  assert.equal(owned(), 4, 'the ball is still shut')
  await hide(true)
  await goOn(1000)
  assert.equal(owned(), 3)
  await hide(false)
  await until(() => !here.glance().ball, 'the throw ends')
  assert.equal(owned(), 3)
})

for (const [from, to] of [
  ['normal', 'small'],
  ['small', 'normal'],
] as const)
  test(`the size goes from ${from} to ${to} while the ball wobbles: it lies on the ground, inside the strip`, async t => {
    const { here, goOn, asked, inBall } = await shared(t)
    await asked(here.command('pokemon', `size ${from}`))
    // The write of the catch takes long: the ball wobbles until then.
    await inBall()
    void here.command('pokemon', `size ${to}`)
    for (let n = 0; n < 60 && here.glance().size !== to; n++) await goOn(50)
    const { scene } = (await here.draw()).props.children.find((c: any) => c.type === 'Raster').props
    assert.ok(['wobble', 'caught'].includes(here.glance().ball), here.glance().ball)
    const ball = scene.layers.find((l: any) => l.glide?.id === 'ball')
    assert.equal(ball.top + ball.img.height, scene.height - 1)
  })

test('sailing with the strip hidden is over at once: no crossing comes when the strip does', async t => {
  const { here, goOn, asked, hide, cover } = await shared(t)
  await hide(true)
  assert.equal(await asked(here.command('pokemon', 'travel johto')), 'Sailed to Johto.')
  await goOn(20_000)
  await hide(false)
  assert.equal(await cover(), null)
})

test('restart over the question for a first partner, and then no: it is said where that waits', async t => {
  const { here, goOn, asked } = await shared(t, { johto: 'due' })
  const line = 'Your first partner waits in the Region window.'
  await goOn(1000)
  assert.equal(here.toasts.includes(line), false)
  await asked(here.command('pokemon', 'restart'))
  await asked(here.command('pokemon', 'restart no'))
  await goOn(1000)
  assert.equal(here.toasts.filter((text: string) => text === line).length, 1)
})

test('the menu of a Pokémon closes for a crossing and for a question: it does not come back after them', async t => {
  const { here, goOn } = await shared(t, { johto: undefined })
  const opens = async () => {
    await here.click(undefined, true, LEAD)
    assert.equal(here.glance().menu, 'eevee')
  }
  await opens()
  await here.window(true)
  void here.act({ do: 'sail', to: 'johto' })
  await goOn(10_000)
  assert.deepEqual([here.glance().region, here.glance().sailedAt, here.glance().menu], ['johto', undefined, null])
  // The question for the first partner there waits for the window to close.
  await opens()
  await here.window(false)
  assert.equal(here.glance().menu, null)
})
