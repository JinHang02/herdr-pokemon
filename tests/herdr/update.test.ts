// The look for a newer version of the mod, in the whole game on files in memory.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { TestContext } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'

import { away, open, save, STORE, VERSION } from './opened'

const [MINUTE, DAY] = [60_000, 24 * 60 * 60_000]
// As letters, 10 would come before 9.
const [OLDER, OWN, NEWER, NEWEST] = ['8', '9', '10', '11']
const KEPT = '/data/update.json'
const mine = { [STORE]: JSON.stringify({ save, imported: true }), [VERSION]: `${OWN}\n` }

type Opened = Awaited<ReturnType<typeof open>>
// The strip in sight, and `site` in GitHub's place.
async function begin(t: TestContext, it: Opened, site: () => { status?: number; text: string } | Promise<never>) {
  const { box, copy, until, view } = it
  const asked: string[] = []
  const { download } = box
  box.download = url => {
    if (/version\.txt/.test(url)) asked.push(url)
    return download(url)
  }
  box.github = async () => ({ status: 200, ...(await site()) })
  const { mock: logged } = t.mock.method(console, 'error', () => {})
  const close = copy()
  t.after(close)
  await until(view)
  return {
    ...it,
    asked,
    close,
    logged,
    news: () => box.toasts.filter(text => /update/i.test(text)),
    async pass(ms: number) {
      box.later += ms
      await sleep(200)
    },
  }
}
const start = async (t: TestContext, site: Parameters<typeof begin>[2], files: Record<string, string> = {}) =>
  begin(t, await open({ ...mine, ...files }), site)

test('a newer version is told once, a minute after the start, asked for once a day; and so is the next one', async t => {
  let newest = NEWER
  const { game, box, asked, news, pass, logged } = await start(t, () => ({ text: `${newest}\n` }))
  await pass(0)
  assert.deepEqual(asked, [], 'the start is left alone')
  await pass(MINUTE)
  assert.deepEqual(asked, ['https://raw.githubusercontent.com/JinHang02/herdr-pokemon/main/mods/pokemon/version.txt'])
  const [text = ''] = news()
  assert.match(text, /^Pokémon: an update is available\. Click /)
  assert.ok(!text.includes(NEWER), 'nothing of what GitHub answers is shown')
  assert.doesNotMatch(text, /share/)
  assert.equal(box.actions[text], 'pokemon.update')
  const about = await game.version()
  assert.match(about, new RegExp(`^Version ${OWN}\\. An update is available: .*“Pokémon: copy the update line”`))
  assert.ok(!about.includes(NEWER))
  for (let hour = 1; hour < 24; hour++) await (hour % 6 ? void (box.later += 60 * MINUTE) : pass(60 * MINUTE))
  assert.equal(asked.length, 1, 'not again within the day')
  await pass(61 * MINUTE)
  assert.equal(asked.length, 2)
  assert.equal(news().length, 1, 'told of already')
  newest = NEWEST
  await pass(DAY)
  assert.deepEqual([asked.length, news().length], [3, 2])
  assert.equal(logged.callCount(), 0)
})

test('a number too high by mistake is told once, and so is each right one after it', async t => {
  let newest = '99'
  const { game, asked, news, pass } = await start(t, () => ({ text: newest }))
  await pass(MINUTE)
  for (const [told, right] of [NEWER, NEWEST, '12'].entries()) {
    newest = right
    await pass(DAY)
    assert.equal(news().length, told + 2, right)
    await pass(DAY)
    assert.equal(news().length, told + 2, `${right}, a day later`)
  }
  newest = OWN
  await pass(DAY)
  assert.deepEqual([asked.length, news().length], [8, 4], 'taken back')
  assert.equal(await game.version(), `Version ${OWN}.`)
})

test('the same version is no news, nor is an older one, as for a computer that is ahead', async t => {
  let newest = OWN
  const { game, asked, news, pass } = await start(t, () => ({ text: `${newest}\n` }))
  await pass(MINUTE)
  newest = OLDER
  await pass(DAY)
  assert.deepEqual([asked.length, news()], [2, []])
  assert.equal(await game.version(), `Version ${OWN}.`)
})

test('only a version counts, whatever else the site answers, or if nobody does; and none of it is told, or asked for again that day', async t => {
  let site: Parameters<typeof begin>[2] = () => ({ text: '' })
  const { game, asked, news, pass, logged } = await start(t, () => site() as { text: string })
  let days = 0
  for (const [name, answer] of Object.entries({
    'a 404 page': () => ({ status: 404, text: '404: Not Found' }),
    'a version with a bad status': () => ({ status: 500, text: NEWER }),
    'an empty file': () => ({ text: '' }),
    'a very long page': () => ({ text: `${NEWER}<html>${`${NEWER}\n`.repeat(400_000)}` }),
    'two lines': () => ({ text: `${NEWER}\n${NEWER}\n` }),
    'a letter more': () => ({ text: `${NEWER}a` }),
    'a fraction': () => ({ text: `${NEWER}.5` }),
    'less than nothing': () => ({ text: `-${NEWER}` }),
    'another way to write a number': () => ({ text: '1e3' }),
    'far too many digits': () => ({ text: '9'.repeat(400) }),
    words: () => ({ text: 'version 10' }),
    'a line before it': () => ({ text: `\n${NEWER}` }),
    'no network': () => Promise.reject(new Error("raw.githubusercontent.com doesn't answer")),
  })) {
    site = answer
    await pass(days ? DAY : MINUTE)
    assert.deepEqual([asked.length, news()], [++days, []], name)
    await pass(60 * MINUTE)
    assert.equal(asked.length, days, `${name}: not tried again`)
    assert.equal(await game.version(), `Version ${OWN}.`, name)
  }
  for (const [i, end] of ['', '\r\n'].entries()) {
    site = () => ({ text: `${[NEWER, NEWEST][i]}${end}` })
    await pass(DAY)
    assert.equal(news().length, i + 1, JSON.stringify(end))
  }
  assert.equal(logged.callCount(), 0, 'silent in the log too')
})

test('a request that never ends holds nothing up, and the next day has its own', async t => {
  let isStuck = true
  const { game, asked, news, pass } = await start(t, () => (isStuck ? new Promise(() => {}) : { text: NEWER }))
  await pass(MINUTE)
  const { ticks } = game.state() as { ticks?: number }
  await pass(5 * MINUTE)
  assert.equal(asked.length, 1)
  assert.ok((game.state() as { ticks?: number }).ticks! > ticks!, 'the game goes on')
  assert.match(await game.command('pokemon', 'party'), /^Your party/)
  isStuck = false
  await pass(DAY)
  assert.deepEqual([asked.length, news().length], [2, 1])
})

test('turned off it asks nothing, for good; turned on it does again', async t => {
  const { game, box, asked, news, pass } = await start(t, () => ({ text: NEWER }))
  assert.match(await game.switchUpdates(), /the update check is off/)
  await pass(MINUTE)
  await pass(3 * DAY)
  assert.deepEqual([asked, news()], [[], []])
  // Kept on this computer, over a restart, and not in the save.
  const again = await start(t, () => ({ text: NEWER }), { ...box.files })
  await again.pass(MINUTE)
  assert.deepEqual(again.asked, [])
  assert.ok(!box.files[STORE]!.includes('isOff":true'))
  assert.match(await again.game.switchUpdates(), /the update check is on\. It looks .* once a day/)
  await again.pass(MINUTE)
  assert.deepEqual([again.asked.length, again.news().length], [1, 1])
})

test('turned off while it asks, nothing is told', async t => {
  let answer = (_: { text: string }) => {}
  const { game, box, asked, news, pass } = await start(t, () => new Promise<any>(done => (answer = done)))
  await pass(MINUTE)
  assert.equal(asked.length, 1)
  await game.switchUpdates()
  answer({ text: NEWER })
  await pass(0)
  assert.deepEqual(news(), [])
  assert.equal(JSON.parse(box.files[KEPT]!).isOff, true)
})

test('it asks no more within a day after a restart, nor does a second Herdr, nor each copy of the mod', async t => {
  const first = await start(t, () => ({ text: NEWER }))
  t.after(first.copy())
  await first.pass(MINUTE)
  assert.deepEqual([first.asked.length, first.news().length], [1, 1])
  const { files } = first.box
  const second = await begin(t, await open(files), () => ({ text: NEWER }))
  await second.pass(2 * MINUTE)
  assert.deepEqual([second.asked, second.news()], [[], []])
  assert.match(await second.game.version(), /An update is available/, 'known after a restart too')
})

test('of two Herdrs that look at the same moment one asks', async t => {
  const files = { ...mine }
  const [a, b] = [await start(t, () => ({ text: NEWER })), await start(t, () => ({ text: NEWER }))]
  for (const it of [a, b]) it.box.files = files
  await Promise.all([a.pass(MINUTE), b.pass(MINUTE)])
  assert.equal(a.asked.length + b.asked.length, 1)
  assert.equal(a.news().length + b.news().length, 1)
})

test('the copy that asked is closed meanwhile, as in a reload: the next one does not ask again that day', async t => {
  const { copy, close, asked, news, pass } = await start(t, () => new Promise(() => {}))
  await pass(MINUTE)
  assert.equal(asked.length, 1)
  close()
  t.after(copy())
  await pass(5 * MINUTE)
  assert.deepEqual([asked.length, news()], [1, []])
  await pass(DAY)
  assert.equal(asked.length, 2)
})

test('a clock set back does not stop it', async t => {
  const { asked, pass } = await start(t, () => ({ text: OWN }))
  await pass(MINUTE)
  await pass(-400 * DAY)
  await pass(MINUTE)
  assert.equal(asked.length, 2)
  await pass(60 * MINUTE)
  assert.equal(asked.length, 2)
})

test('a copy without a version, or with a damaged one, asks nothing', async t => {
  for (const text of [undefined, '', 'version 2']) {
    const { game, box, asked, pass } = await start(t, () => ({ text: NEWER }))
    if (text === undefined) delete box.files[VERSION]
    else box.files[VERSION] = text
    await pass(MINUTE)
    assert.deepEqual([asked, await game.version()], [[], ''])
  }
})

test('a damaged note of the last time is written anew; one that cannot be written means that it does not ask', async t => {
  const damaged = await start(t, () => ({ text: NEWER }), { [KEPT]: '{"at":' })
  await damaged.pass(MINUTE)
  assert.deepEqual([damaged.asked.length, damaged.news().length], [1, 1])
  const { box, asked, pass, logged } = await start(t, () => ({ text: NEWER }))
  box.full = true
  const before = logged.callCount()
  await pass(MINUTE)
  await pass(MINUTE)
  assert.deepEqual([asked, logged.callCount()], [[], before])
})

test('updated past the version it told of, it says nothing of that one any more', async t => {
  let isDown = false
  const { game, box, news, pass } = await start(t, () =>
    isDown ? Promise.reject(new Error('no network')) : { text: NEWER },
  )
  await pass(MINUTE)
  assert.match(await game.version(), /An update is available/)
  box.files[VERSION] = NEWEST
  assert.equal(await game.version(), `Version ${NEWEST}.`)
  isDown = true
  await pass(DAY)
  assert.equal(await game.version(), `Version ${NEWEST}.`, 'nor after a look that failed')
  assert.equal(news().length, 1)
})

test('with the strip hidden it asks all the same, and about says it; the message waits for the strip, over a restart too', async t => {
  const { game, box, asked, news, pass, close } = await start(t, () => ({ text: NEWER }))
  game.view('strip', 0, 14)
  await pass(MINUTE)
  await pass(MINUTE)
  assert.deepEqual([asked.length, news()], [1, []])
  assert.match(await game.version(), /An update is available/)
  close()
  const again = await start(t, () => ({ text: NEWER }), { ...box.files })
  await again.pass(MINUTE)
  await again.pass(MINUTE)
  assert.deepEqual([again.asked, again.news().length], [[], 1])
})

test('while one of the five windows is open it is told after that, and a click on it still copies', async t => {
  const { game, box, news, pass } = await start(t, () => ({ text: NEWER }))
  game.opened(true)
  await pass(MINUTE)
  assert.deepEqual(news(), [])
  game.opened(false)
  assert.deepEqual([news().length, box.actions[news()[0]!]], [1, 'pokemon.update'])
})

test('with a shared party it says that all its computers have to be updated together', async t => {
  const it = await away(false)
  it.box.files[VERSION] = OWN
  const { game, news, pass } = await begin(t, it, () => ({ text: NEWER }))
  await pass(MINUTE)
  const together = / Do it on every computer that shares the party, at the same time\.$/
  assert.match(news()[0]!, together)
  assert.match(await game.version(), together)
  assert.match(game.copied(), together)
})

test('hidden before its time is over, the message comes again with the strip, until it stood that long or was clicked', async t => {
  let newest = NEWER
  const { game, box, asked, news, pass, view } = await start(t, () => ({ text: newest }))
  const hide = () => game.view('strip', 0, 14)
  await pass(MINUTE)
  await pass(10_000)
  hide()
  assert.deepEqual(box.hidden, news(), 'it goes with the strip')
  await pass(DAY / 2)
  assert.equal(news().length, 1, 'not while it is hidden')
  view()
  await pass(0)
  assert.equal(news().length, 2)
  assert.equal(box.actions[news()[1]!], 'pokemon.update')
  await pass(16_000)
  hide()
  view()
  await pass(0)
  assert.equal(news().length, 2, 'it stood its time')
  newest = NEWEST
  await pass(DAY)
  assert.equal(news().length, 3)
  game.copied()
  hide()
  view()
  await pass(MINUTE)
  assert.deepEqual([asked.length, news().length], [2, 3], 'it was clicked')
})

test('hidden before GitHub answered, the message comes with the strip', async t => {
  let answer = (_: { text: string }) => {}
  const { game, asked, news, pass, view } = await start(t, () => new Promise<any>(done => (answer = done)))
  await pass(MINUTE)
  game.view('strip', 0, 14)
  answer({ text: NEWER })
  await pass(5 * MINUTE)
  assert.deepEqual([asked.length, news()], [1, []])
  view()
  await pass(MINUTE)
  assert.equal(news().length, 1)
})

test('a window opened over the message, or while the strip is hidden: it comes once both allow it', async t => {
  const { game, news, pass, view } = await start(t, () => ({ text: NEWER }))
  await pass(MINUTE)
  await pass(10_000)
  game.opened(true)
  game.view('strip', 0, 14)
  game.opened(false)
  assert.equal(news().length, 1, 'the strip is hidden still')
  game.opened(true)
  view()
  await pass(0)
  assert.equal(news().length, 1, 'a window is open')
  game.opened(false)
  assert.equal(news().length, 2)
})

test('turned off while the message waits for the strip, it does not come', async t => {
  const { game, news, pass, view } = await start(t, () => ({ text: NEWER }))
  await pass(MINUTE)
  game.view('strip', 0, 14)
  await game.switchUpdates()
  view()
  await pass(MINUTE)
  assert.equal(news().length, 1)
})

test('before the game is there, the switch says so', async () => {
  const { game } = await open({})
  assert.equal(await game.switchUpdates(), 'The Pokémon are not here yet.')
})
