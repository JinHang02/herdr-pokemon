import assert from 'node:assert/strict'
import { test } from 'node:test'

import { createEvents, readNew } from '../../src/herdr/events'
import { createFeed } from '../../src/herdr/feed'
import type { Seen } from '../../src/herdr/feed'
import { marked } from '../../src/herdr/owed'
import { folderKey } from '../../src/hook/folder'

const agent = (address: string, status = 'working', more: Partial<Seen> = {}): Seen => ({
  address,
  status: status as Seen['status'],
  focused: address === 't1',
  folder: null,
  isLocal: true,
  ...more,
})
const NOW = 1_800_000_000_000

// The reader over a file in memory, looked at every 2 s; what the store keeps outlives `again`.
function open() {
  const box = {
    files: {} as Record<string, string>,
    stored: undefined as unknown,
    isOurs: true,
    isFull: false,
    now: NOW,
    reads: 0,
    saves: 0,
    loads: 0,
    did: [] as string[],
    paid: [] as string[],
    agents: [agent('t1'), agent('t2')],
    watched: 't1',
    wait: undefined as unknown,
    // The same for what comes after the reading.
    holds: {} as Record<string, Promise<void>>,
  }
  const start = () => {
    let last: Promise<void> = Promise.resolve()
    return createEvents({
      read: async name => (box.reads++, await box.wait, box.files[name] ?? null),
      now: () => box.now,
      isOurs: async () => (await box.holds.isOurs, box.isOurs),
      load: async () => (box.loads++, await box.holds[`load ${box.loads}`], box.stored),
      // As the host does: one at a time, on what is stored by then, and the pay with it.
      save(to) {
        box.saves++
        const [hold, before] = [box.holds[`save ${box.saves}`], last.catch(() => {})]
        last = before.then(async () => {
          await hold
          const next = to(box.stored)
          if (!next) return
          if (box.isFull) throw new Error('No space left')
          box.stored = JSON.parse(JSON.stringify(next.mark))
          if (next.xp) box.did.push(`+${next.xp}`)
        })
        return last
      },
      count: id => void (box.paid.includes(id) || box.paid.push(id)),
      feel: (h, isQuiet) => void box.did.push(isQuiet ? `${h} quietly` : h),
      clones: n => void box.did.push(`clones ${n}`),
      reply: (terminal, ago) => void box.did.push(`reply ${terminal} ${ago}`),
    })
  }
  let events = start()
  const see = async (after = 2000) => {
    box.now += after
    await events.see(box.agents, box.watched, box.now)
    return box.did.splice(0)
  }
  const line = (more: object = {}) =>
    `${JSON.stringify({ t: box.now + 1000, terminal: 't1', happenings: [], ...more })}\n`
  const add = (...lines: (object | string)[]) => {
    box.files['events.jsonl'] =
      (box.files['events.jsonl'] ?? '') + lines.map(l => (typeof l === 'string' ? l : line(l))).join('')
  }
  // Paid by the feed, which marks it.
  const git = (id: string) => void (box.stored = marked({ hooks: box.stored }, id).hooks)
  return { box, git, see, add, line, again: () => void (events = start()) }
}
const tests = { happenings: ['cheer'], tests: true }

test('a line half written waits for the rest, and is read once', () => {
  const [a, b] = ['{"t":1,"terminal":"t1","happenings":["push"]}\n', '{"t":2,"terminal":"t2","happenings":[]}\n']
  const first = readNew(a + b.slice(0, 10), 0)
  assert.deepEqual(first, { outcomes: [{ t: 1, terminal: 't1', happenings: ['push'] }], offset: a.length })
  assert.deepEqual(readNew(a + b, first.offset), {
    outcomes: [{ t: 2, terminal: 't2', happenings: [] }],
    offset: (a + b).length,
  })
  assert.deepEqual(readNew(a + b, (a + b).length), { outcomes: [], offset: (a + b).length })
})

test('lines that are no outcome are passed over, and take nothing with them', () => {
  const good = { t: 5, terminal: 't1', happenings: ['push'] }
  const lines = [
    '',
    '{',
    'null',
    '7',
    '[]',
    '{}',
    '\0',
    '{"t":"1","terminal":"t1","happenings":[]}',
    '{"t":1,"terminal":1,"happenings":[]}',
    '{"t":1,"terminal":"t1"}',
    '{"t":1e999,"terminal":"t1","happenings":[]}',
    '{"t":-1,"terminal":"t1","happenings":[]}',
    '{"t":1.5,"terminal":"t1","happenings":[]}',
    '{"t":NaN,"terminal":"t1","happenings":[]}',
    `{"t":1,"terminal":"t1","happenings":[],"x":"${'x'.repeat(5000)}"}`,
    `${'['.repeat(400)}`,
    JSON.stringify(good),
  ]
  assert.deepEqual(readNew(`${lines.join('\n')}\n`, 0).outcomes, [good])
  const odd = {
    t: 5,
    terminal: 't1',
    happenings: ['evolve', 'push', 7, 'push', null, 'turn-answer', '__proto__'],
    xp: 1e9,
    tests: 'yes',
    commit: '; rm',
    streak: -1,
  }
  assert.deepEqual(readNew(`${JSON.stringify(odd)}\n`, 0).outcomes, [good])
})

test('what a call did shows for the agent looked at, and is paid for every agent', async () => {
  const { box, see, add } = open()
  assert.deepEqual(await see(), [])
  add(tests)
  assert.deepEqual(await see(), ['+5', 'cheer'])
  add({ ...tests, terminal: 't2' }, { happenings: ['push'], terminal: 't2' })
  assert.deepEqual(await see(), ['+5'])
  add({ happenings: ['tool-error', 'confused'] })
  assert.deepEqual(await see(), ['tool-error', 'confused'])
  box.watched = 't2'
  add({ happenings: ['stash'], terminal: 't2' })
  assert.deepEqual(await see(), ['stash'])
  assert.deepEqual(await see(), [])
})

test("Codex's sessions share one server, with the terminal it was started in: its folder tells whose a call is", async () => {
  const { box, see, add } = open()
  const isCodex = true
  box.agents = [
    agent('t1', 'idle', { folder: '/a', isCodex }),
    agent('t2', 'working', { folder: '/b', isCodex }),
    agent('t3', 'working', { folder: '/a' }),
  ]
  const call = { ...tests, terminal: 't1', folder: folderKey('/b') }
  add(call)
  assert.deepEqual(await see(), ['+5'], 'not the one looked at')
  box.watched = 't2'
  add(call)
  assert.deepEqual(await see(), ['+5', 'cheer'])
  add({ ...call, terminal: 'closed' })
  assert.deepEqual(await see(), ['+5', 'cheer'], 'the terminal it was started in is closed')
  box.watched = 't1'
  add({ ...call, folder: folderKey('/a') })
  assert.deepEqual(await see(), ['+5', 'cheer'], 'another agent in the folder is not Codex')
  box.agents[2]!.isCodex = true
  box.watched = 't3'
  add({ ...call, folder: folderKey('/a') })
  assert.deepEqual(await see(), ['+5', 'cheer'], 'of two in a folder, the one at work')
  add({ ...call, folder: folderKey('/elsewhere') }, { ...call, folder: 7 })
  assert.deepEqual(await see(), [], 'outside Herdr, or no folder')
  box.agents = [agent('t3', 'working', { folder: '/a' })]
  add({ ...call, folder: folderKey('/a') })
  assert.deepEqual(await see(), [], 'a Codex outside Herdr, in the folder of a Claude Code')
  const [first, second] = ['t2', 't1'].map(t => agent(t, 'working', { folder: '/a', isCodex }))
  box.agents = [first!, second!]
  box.watched = 't1'
  assert.deepEqual(await see(), ['+5', 'cheer'], 'one that waited still knows the terminal it came with')
})

test('folders that are alike have keys that are not', () => {
  const names = 'abcdefghijklmnopqrstuvwxyz0123456789'.split('')
  const paths = names.flatMap(a => names.flatMap(b => names.map(c => `/work/app-${a}${b}${c}`)))
  assert.equal(new Set(paths.map(folderKey)).size, paths.length)
})

test('each reply is told once, for every agent, and none from before the game was there', async () => {
  const { box, see, add, again } = open()
  add({ reply: true, t: NOW + 1000 })
  assert.deepEqual(await see(), [], 'its turn may have been paid before a restart')
  add({ reply: true }, { reply: true, terminal: 't2' }, { reply: 'yes' }, { reply: true, terminal: 't7' })
  assert.deepEqual(await see(), ['reply t1 1000', 'reply t2 1000'])
  assert.deepEqual(await see(), [])
  await see(-3_600_000)
  add({ reply: true })
  assert.deepEqual(await see(), ['reply t1 1000'], 'with the clock set back, too')
  add({ reply: true })
  box.now += 2000
  again()
  assert.deepEqual(await see(), [])
})

test('the file is read every 2 s at most, and not without an agent', async () => {
  const { box, see } = open()
  await see()
  for (let i = 0; i < 10; i++) await see(1000)
  assert.equal(box.reads, 6)
  box.agents = []
  await see()
  assert.equal(box.reads, 6)
})

test('an unknown terminal, another machine, a number in the line and a time to come give nothing', async () => {
  const { box, see, add } = open()
  box.agents.push(agent('box/t9', 'working', { isLocal: false }))
  await see()
  add({ ...tests, terminal: 't7' }, { ...tests, terminal: 'box/t9' }, { ...tests, t: box.now + 3_600_000 })
  add({ happenings: [], xp: 1e9 }, { happenings: [], xp: -5 })
  assert.deepEqual(await see(), [])
  add({ ...tests, xp: 1e9 })
  assert.deepEqual(await see(), ['+5'].concat('cheer'))
})

const helped = { happenings: [], tests: 'subagent' }
const [MINUTE, HOUR] = [60_000, 3_600_000]

test("subagents' tests that pass are paid and cheered for once in 5 minutes, whoever ran them and however many", async () => {
  const { box, see, add } = open()
  await see()
  add(helped)
  assert.deepEqual(await see(), ['+5', 'cheer'])
  await see(5 * MINUTE)
  const from = box.now
  add(...Array.from({ length: 20 }, (_, n) => ({ ...helped, t: from + n * 100 })))
  assert.deepEqual(await see(), ['+5', 'cheer'], '20 at once')
  for (let n = 0; n < 20; n++) {
    add({ ...helped, t: box.now })
    assert.deepEqual(await see(), [], 'one after another')
  }
  const later = from + 5 * MINUTE
  add({ ...helped, t: later - 1000 })
  assert.deepEqual(await see(later - 1000 - box.now), [], '4:59 after the one paid, and not saved up')
  add({ ...helped, t: later })
  assert.deepEqual(await see(), ['+5', 'cheer'], '5:00 after it')
})

test('it is when they ended that counts, not when they are read or in which order', async () => {
  const { see, add } = open()
  await see()
  const at = (...minutes: number[]) => minutes.map(m => ({ ...helped, t: NOW + m * MINUTE }))
  add(...at(0, 4, 5, 9, 10))
  assert.deepEqual(await see(HOUR), ['+15'], 'after an hour away: paid, and no news')
  add(...at(74, 67, 73, 79, 74.9, 66))
  assert.equal((await see(20 * MINUTE)).filter(did => did.startsWith('+')).join(), '+15', '74, 67 and 79')
  add(...at(79, 75, 74, 73, 70))
  assert.deepEqual(await see(), [])
})

test("each terminal has a limit of its own, and the main agent's tests neither feel nor use it up", async () => {
  const { box, see, add } = open()
  await see()
  add(helped, { ...helped, terminal: 't2' }, helped, { ...helped, terminal: 't2' })
  assert.deepEqual(await see(), ['+10', 'cheer'], 'the one of the agent looked at is seen')
  add(tests, helped, tests)
  assert.deepEqual(await see(), ['+10', 'cheer', 'cheer'])
  await see(5 * MINUTE)
  add(tests, helped, tests)
  assert.deepEqual(await see(), ['+15', 'cheer', 'cheer', 'cheer'])
  box.watched = ''
  await see(5 * MINUTE)
  add(helped)
  assert.deepEqual(await see(), ['+5'], 'another agent waits for the person')
})

test('the limit holds over a restart, for two games side by side, and where nothing could be saved', async () => {
  const { box, see, add, again } = open()
  add(helped)
  assert.deepEqual(await see(), ['+5', 'cheer'])
  again()
  add(helped)
  assert.deepEqual(await see(), [])
  again()
  await see(5 * MINUTE)
  add(helped)
  assert.deepEqual(await see(), ['+5', 'cheer'])
  const other = open()
  Object.assign(other.box, { files: box.files, now: box.now, stored: undefined })
  await other.see(0)
  Object.defineProperty(other.box, 'stored', { get: () => box.stored, set: mark => void (box.stored = mark) })
  await see(5 * MINUTE)
  add(helped)
  assert.deepEqual(await see(), ['+5', 'cheer'])
  assert.deepEqual(await other.see(5 * MINUTE + 4000), [], 'the other game paid it')
  await see(5 * MINUTE)
  box.isFull = true
  add(helped)
  await assert.rejects(see(), /No space/)
  assert.deepEqual(box.did, [])
  box.isFull = false
  add({ ...helped, t: box.now + 61_000 })
  assert.deepEqual(await see(62_000), ['+5'], 'the one that was not paid, and no more')
})

test('a clock set back or gone ahead neither pays without end nor holds the pay up for long', async () => {
  const { box, see, add } = open()
  await see()
  // Every minute, for as long.
  const paidIn = async (minutes: number) => {
    let count = 0
    for (let m = 0; m < minutes; m++) {
      add({ ...helped, t: box.now + MINUTE })
      count += (await see(MINUTE)).filter(did => did === '+5').length
    }
    return count
  }
  assert.equal(await paidIn(60), 12)
  await see(-HOUR)
  assert.equal(await paidIn(10), 2, 'set back by an hour')
  await see(365 * 24 * HOUR)
  assert.equal(await paidIn(10), 2, 'a year ahead')
  await see(-365 * 24 * HOUR)
  assert.equal(await paidIn(10), 2, 'and put right')
  add({ ...helped, t: box.now + 365 * 24 * HOUR })
  assert.deepEqual(await see(5 * MINUTE), [], 'a time to come')
  assert.equal(await paidIn(5), 1)
})

test('odd lines and an odd place in the store take no pay from subagents, and give none', async () => {
  for (const paid of [7, 'x', {}, [null, 7, [], {}, { terminal: 't1' }, { terminal: 't1', t: 'x' }, { t: NOW }]]) {
    const { box, see, add } = open()
    box.stored = { head: '', offset: 0, paid: [], helped: paid }
    add('{"t":1,"terminal":"t1","happenings":[],"tests":"subag\n', { ...helped, tests: 'agent' }, { ...helped, t: '1' })
    assert.deepEqual(await see(), [])
    add(helped)
    assert.deepEqual(await see(), ['+5', 'cheer'], JSON.stringify(paid))
  }
})

test("of subagents' runs those of the last minutes alone are kept, and the surplus of an older version goes", async () => {
  const { box, see, add } = open()
  const kept = () => (box.stored as { helped: { t: number }[] }).helped.map(h => box.now - h.t)
  const older = Array.from({ length: 200 }, (_, n) => ({ terminal: 't1', t: NOW - (200 - n) * 5 * MINUTE }))
  box.stored = { head: '', offset: 0, paid: ['abcdef1'], helped: older }
  assert.deepEqual(await see(), [])
  assert.deepEqual([kept(), (box.stored as any).paid], [[5 * MINUTE + 2000], ['abcdef1']])
  // One every 5 minutes, for a day.
  for (let n = 0; n < 288; n++) {
    add({ ...helped, t: box.now })
    assert.deepEqual(await see(5 * MINUTE), ['+5'])
    assert.ok(kept().length <= 2)
  }
  const { saves } = box
  await see(10 * MINUTE)
  assert.deepEqual(kept(), [], 'nothing new was told')
  await see(HOUR)
  assert.equal(box.saves, saves + 1, 'and nothing more is saved')
})

test('of the notes the save holds the time of the first and no more, and one of an older version is read on', async () => {
  const { box, see, add } = open()
  add({ ...tests, commit: 'abcdef1' })
  const file = box.files['events.jsonl']!
  box.stored = { head: file.slice(0, 80), offset: file.length, paid: ['abcdef1'], helped: [] }
  assert.deepEqual(await see(), [], 'read before')
  add(tests)
  assert.deepEqual(await see(), ['+5', 'cheer'])
  assert.equal((box.stored as { head: string }).head, `{"t":${NOW + 1000}`)
})

test('200 kept from a clock a day ahead take nothing from the limit once it is set back, with a save that fails too', async () => {
  const DAY = 24 * HOUR
  for (const fails of [false, true]) {
    const { box, see, add } = open()
    await see(DAY)
    add(...Array.from({ length: 200 }, (_, n) => ({ ...helped, t: box.now - (200 - n) * 5 * MINUTE })))
    assert.deepEqual(await see(), ['+1000'])
    await see(-DAY)
    box.isFull = fails
    add({ ...helped, t: box.now })
    if (fails) await assert.rejects(see(), /No space/)
    else assert.deepEqual(await see(), ['+5', 'cheer'], 'at once')
    box.isFull = false
    const paid: string[] = []
    for (let n = 0; n < 4; n++) {
      add({ ...helped, t: box.now })
      paid.push(...(await see(MINUTE)))
    }
    assert.deepEqual(paid, fails ? ['+5'] : [], `once in 5 minutes${fails ? ', after a save that failed' : ''}`)
    add({ ...helped, t: box.now + 2 * MINUTE })
    assert.deepEqual(await see(2 * MINUTE), ['+5', 'cheer'], 'and again after them')
  }
})

test('a commit is paid once: not when git was first, and not twice from two lines', async () => {
  const { git, see, add } = open()
  await see()
  add({ happenings: ['cheer'], commit: 'aaaaaaa' })
  assert.deepEqual(await see(), ['+10', 'cheer'])
  add({ happenings: ['cheer'], commit: 'aaaaaaa' })
  assert.deepEqual(await see(), [])
  git('bbbbbbb')
  add({ happenings: ['cheer'], commit: 'bbbbbbb' }, { ...tests, commit: 'bbbbbbb' })
  assert.deepEqual(await see(), ['+5', 'cheer'])
  // Several by one call, one of them paid already and one told twice.
  add({ happenings: ['cheer'], commit: 'aaaaaaa ccccccc ddddddd ccccccc' })
  assert.deepEqual(await see(), ['+20', 'cheer'])
})

test('after a restart nothing is read twice, what came meanwhile is paid but not shown, and commits stay counted', async () => {
  const { box, git, see, add, again } = open()
  add(tests)
  await see()
  // One that git saw first, before its hook told of it.
  git('ccccccc')
  add(
    { ...tests, t: NOW + 3000 },
    { happenings: ['cheer'], commit: 'ccccccc' },
    { happenings: ['boulder-start'], t: NOW + 3000 },
  )
  box.paid = []
  again()
  assert.deepEqual(await see(60_000), ['+5'])
  assert.deepEqual(box.paid, ['ccccccc'])
  assert.deepEqual(await see(60_000), [], 'no boulder of a run long gone')
  again()
  assert.deepEqual(await see(), [])
})

test('every commit paid is still known after a restart, up to the last 200', async () => {
  const { box, see, add, again } = open()
  await see()
  const ids = Array.from({ length: 205 }, (_, n) => (0xa000000 + n).toString(16))
  add(...ids.map(commit => ({ happenings: ['cheer'], commit })))
  await see()
  box.paid = []
  again()
  await see()
  assert.deepEqual(box.paid, ids.slice(5))
})

test('a look that comes while the last one still reads is passed over', async () => {
  const { box, see, add } = open()
  await see()
  add(tests)
  let go = () => {}
  box.wait = new Promise<void>(resolve => (go = resolve))
  const { reads } = box
  const first = see()
  assert.deepEqual(await see(), [])
  assert.equal(box.reads, reads + 1)
  go()
  await first
})

test('a clock set back is no reason to wait an hour', async () => {
  const { see, add } = open()
  await see()
  await see(-3_600_000)
  add(tests)
  assert.deepEqual(await see(), ['+5', 'cheer'])
})

test('what an agent did before Herdr lists it is paid once it does, for a minute', async () => {
  const { box, see, add } = open()
  await see()
  add({ ...tests, terminal: 't3' }, { ...tests, terminal: 't4' })
  assert.deepEqual(await see(), [])
  box.agents.push(agent('t3'))
  assert.deepEqual(await see(), ['+5'])
  assert.deepEqual(await see(), [])
  await see(60_000)
  box.agents.push(agent('t4'))
  assert.deepEqual(await see(), [])
})

test('the place in the file survives a rotation, and what was left in the old one is read', async () => {
  const { box, see, add, again } = open()
  add(tests)
  await see()
  add({ happenings: ['push'] })
  box.files['events.old.jsonl'] = box.files['events.jsonl']!
  box.files['events.jsonl'] = ''
  add({ happenings: ['stash'] }, ...Array(20).fill({ happenings: [] }))
  assert.deepEqual(await see(), ['push', 'stash'])
  again()
  assert.deepEqual(await see(), [])
  add(tests)
  assert.deepEqual(await see(), ['+5', 'cheer'])
  // Rotated twice since the last look: what is gone is gone.
  box.files['events.old.jsonl'] = 'x\n'
  box.files['events.jsonl'] = ''
  add({ happenings: ['rebase'] })
  assert.deepEqual(await see(), ['rebase'])
})

test('a place in the store that makes no sense, and a file cut short, pay nothing twice', async () => {
  for (const stored of [
    7,
    'x',
    [],
    { offset: -1 },
    { offset: 1e9 },
    { offset: 'x', head: 7, paid: 'x' },
    { offset: 0.5, paid: [7, 'zzz', null] },
  ]) {
    const { box, see, add } = open()
    box.stored = stored
    await see()
    add(tests)
    assert.ok((await see()).includes('+5'), JSON.stringify(stored))
  }
  const { box, see, add } = open()
  add(tests, tests)
  await see()
  box.files['events.jsonl'] = box.files['events.jsonl']!.slice(0, 80)
  assert.deepEqual(await see(), [])
})

test("a file that is a link or someone else's is not used, one that can't be read is let be", async () => {
  const { box, see, add } = open()
  box.isOurs = false
  add(tests)
  assert.deepEqual(await see(), [])
  assert.equal(box.saves, 0)
  box.isOurs = true
  assert.deepEqual(await see(), ['+5', 'cheer'])
})

test('nothing is paid before the store has it, or a restart would pay it again', async () => {
  const { box, see, add, again } = open()
  await see()
  box.isFull = true
  add(tests)
  await assert.rejects(see(), /No space/)
  assert.deepEqual(box.did, [])
  assert.deepEqual(await see(), [], 'not tried again at once')
  box.isFull = false
  assert.deepEqual(await see(60_000), ['+5'])
  assert.deepEqual(await see(), [])
  box.isFull = true
  add({ happenings: ['cheer'], commit: 'abcdef1' }, { ...tests, terminal: 't2' })
  await assert.rejects(see(), /No space/)
  assert.deepEqual(box.did, [])
  box.isFull = false
  assert.deepEqual(await see(MINUTE), ['+15'], 'all that was found is paid once there is room')
  assert.deepEqual(await see(MINUTE), [])
  again()
  assert.deepEqual(await see(MINUTE), [])
})

// A turn whose two commits git and the hook both tell of, on a full disk.
async function commitsRefused() {
  const { box, git, see, add, again } = open()
  let log = ''
  let feed: ReturnType<typeof createFeed>
  const commit = (letter: string) => {
    log = `${letter.repeat(40)} HEAD@{${Math.ceil(box.now / 1000)}} tree${letter} commit: text\n${log}`
  }
  // Marked before it is paid, as the game does, so not on a full disk.
  const earn = (xp: number, _isWork: boolean, id = '') => {
    if (box.isFull) return
    const was = box.stored
    git(id)
    if (JSON.stringify(box.stored) !== JSON.stringify(was)) box.did.push(`+${xp}`)
  }
  const start = () => void (feed = createFeed({ mood() {}, cheer() {}, pays: () => false, earn, git: async () => log }))
  const look = async (status: string, after = 2000) => {
    box.agents = [agent('t1', status, { folder: '/work' })]
    await feed.see(box.agents, box.now + after)
    return (await see(after)).filter(it => it.startsWith('+'))
  }
  start()
  await look('working')
  commit('a')
  commit('b')
  add({ happenings: ['cheer'], commit: 'aaaaaaa bbbbbbb' })
  box.isFull = true
  // The end of the turn, at which git is looked at, and the time after it.
  const ends = async () => [...(await look('done')), ...(await look('done')), ...(await look('done', MINUTE))]
  return { box, git, add, commit, look, ends, restart: () => (start(), again()) }
}

test('commits whose save is refused are paid once there is room, though git tells of them meanwhile', async () => {
  const { box, git, look, ends, restart } = await commitsRefused()
  await assert.rejects(look('working'), /No space/)
  await assert.rejects(look('working', MINUTE), /No space/, 'git was looked at again')
  assert.deepEqual(box.did, [])
  box.isFull = false
  // Another agent's, paid by a look at git in the middle.
  git('c'.repeat(40))
  assert.deepEqual(await look('working', MINUTE), ['+20'])
  assert.deepEqual(await ends(), [])
  assert.deepEqual((box.stored as { paid: string[] }).paid, ['c'.repeat(40), 'aaaaaaa', 'bbbbbbb'])
  restart()
  assert.deepEqual([...(await look('working', 0)), ...(await ends())], [], 'nor after a restart')
})

test('a restart before commits could be saved pays them once, by whichever tells of them first', async () => {
  // Git tells of those since the turn was first seen, from that very second on.
  for (const after of [0, 5000]) {
    const { box, add, commit, look, ends, restart } = await commitsRefused()
    await assert.rejects(look('working'), /No space/)
    box.isFull = false
    box.now -= 2000
    restart()
    const paid = await look('working', after)
    commit('d')
    paid.push(...(await ends()))
    add({ happenings: ['cheer'], commit: 'ddddddd' }, { happenings: ['cheer'], commit: 'aaaaaaa' })
    paid.push(...(await look('working')), ...(await ends()))
    const xp = paid.reduce((n, it) => n + Number(it), 0)
    assert.equal(xp, 30, `${after} ms later: ${paid}`)
  }
})

test('a test or build still going after 30 s has the boulder until it ends, the time a question is up aside', async () => {
  const { box, see, add } = open()
  await see()
  add({ happenings: ['boulder-start'] })
  assert.deepEqual(await see(), [])
  assert.deepEqual(await see(28_000), [])
  assert.deepEqual(await see(3000), ['boulder-start'])
  box.watched = 't2'
  assert.deepEqual(await see(1000), ['boulder-end'])
  box.watched = 't1'
  assert.deepEqual(await see(1000), ['boulder-start'])
  add({ happenings: ['boulder-end', 'cheer'], tests: true })
  assert.deepEqual(await see(), ['+5', 'boulder-end', 'cheer'])
  // Waiting for a yes is no work.
  add({ happenings: ['boulder-start'] })
  await see()
  box.agents[0]!.status = 'blocked'
  assert.deepEqual(await see(60_000), [])
  box.agents[0]!.status = 'working'
  assert.deepEqual(await see(29_000), [])
  assert.deepEqual(await see(2000), ['boulder-start'])
  // Stopped by the person, its end is never told: the turn's is enough, a blink is not.
  box.agents[0]!.status = 'idle'
  assert.deepEqual(await see(1000), [])
  box.agents[0]!.status = 'working'
  assert.deepEqual(await see(1000), [])
  box.agents[0]!.status = 'idle'
  ;(await see(1000), await see(1000))
  assert.deepEqual(await see(1000), ['boulder-end'])
})

test('a run whose end is never told, a test refused or handed to Monitor, lets go of the boulder after 10 minutes', async () => {
  const { see, add } = open()
  await see()
  add({ happenings: ['boulder-start'] })
  await see()
  assert.deepEqual(await see(31_000), ['boulder-start'])
  assert.deepEqual(await see(560_000), [])
  assert.deepEqual(await see(10_000), ['boulder-end'])
})

test('two long runs side by side hold the boulder until both have ended; an end told first cancels its start', async () => {
  const { see, add } = open()
  await see()
  add({ happenings: ['boulder-start'] }, { happenings: ['boulder-start'] })
  await see()
  assert.deepEqual(await see(31_000), ['boulder-start'])
  add({ happenings: ['boulder-end'] })
  assert.deepEqual(await see(), [])
  add({ happenings: ['boulder-end'] })
  assert.deepEqual(await see(), ['boulder-end'])
  await see()
  add({ happenings: ['boulder-end', 'sparkle'] }, { happenings: ['boulder-start'] })
  assert.deepEqual(await see(), ['sparkle'])
  assert.deepEqual(await see(31_000), [])
  add({ happenings: ['boulder-start'] })
  await see()
  assert.deepEqual(await see(31_000), ['boulder-start'], 'the next one counts')
  add({ happenings: ['boulder-end'] }, { happenings: ['boulder-end'] })
  await see()
  await see()
  // An end with no start, long before this one, is not its end.
  add({ happenings: ['boulder-start'] })
  await see()
  assert.deepEqual(await see(31_000), ['boulder-start'])
})

test('compaction shows from its start to its end, or for 5 minutes', async () => {
  const { box, see, add } = open()
  await see()
  add({ happenings: ['compact-start'] })
  assert.deepEqual(await see(), ['compact-start'])
  add({ happenings: ['compact-end'] })
  assert.deepEqual(await see(), ['compact-end'])
  add({ happenings: ['compact-start'] })
  await see()
  assert.deepEqual(await see(298_000), [])
  assert.deepEqual(await see(3000), ['compact-end'])
  // Another tab looked at is not the end of it.
  add({ happenings: ['compact-start'] })
  await see()
  box.watched = 't2'
  assert.deepEqual(await see(1000), ['compact-end quietly'])
  box.watched = 't1'
  assert.deepEqual(await see(1000), ['compact-start'])
})

test('with the clock set back an hour, a compaction and subagents that never said they ended go as they would have', async () => {
  const { box, see, add } = open()
  await see()
  add({ happenings: ['compact-start'] }, { happenings: ['clone-start'] })
  assert.deepEqual(await see(), ['compact-start', 'clones 1'])
  box.agents[0]!.status = 'done'
  for (let n = 0; n < 3; n++) await see(1000)
  assert.deepEqual([...(await see(-3_600_000)), ...(await see(600_000))], ['compact-end', 'clones 0'])
})

test('subagents are counted for the agent looked at, in the background too, and none 10 minutes into a rest', async () => {
  const { box, see, add } = open()
  await see()
  add(
    { happenings: ['clone-end'] },
    { happenings: ['clone-start'] },
    { happenings: ['clone-start'] },
    { happenings: ['clone-start'], terminal: 't2' },
  )
  assert.deepEqual(await see(), ['clones 2'])
  add({ happenings: ['clone-end'] })
  assert.deepEqual(await see(), ['clones 1'])
  box.agents[0]!.status = 'done'
  ;(await see(1000), await see(1000))
  assert.deepEqual(await see(1000), [], 'one in the background goes on')
  assert.deepEqual(await see(600_000), ['clones 0'])
  box.agents[0]!.status = 'working'
  add({ happenings: ['clone-start'] })
  assert.deepEqual(await see(), ['clones 1'])
  box.agents = [agent('t2')]
  assert.deepEqual(await see(), ['clones 0'])
})

test('a reading that Herdr cut off, so that it never ends, holds up the next ones for a minute only', async () => {
  const { box, see, add } = open()
  box.wait = new Promise(() => {})
  box.now += 2000
  add(tests)
  void see(0)
  await new Promise(setImmediate)
  box.wait = undefined
  assert.deepEqual(await see(), [])
  assert.deepEqual(await see(60_000), ['+5'])
})

// What is paid where the computer sleeps in the middle of a reading, at `at`, and the next one begins before it goes on.
async function sleptAt(at: string, { box, see }: ReturnType<typeof open>, meanwhile = () => {}) {
  let goOn = () => {}
  const did: string[] = []
  const reading = (after?: number) =>
    see(after)
      .then(it => void did.push(...it))
      .catch(() => {})
  box.loads = box.saves = 0
  box.holds[at] = new Promise(resolve => (goOn = resolve))
  void reading()
  await new Promise(setImmediate)
  box.holds = {}
  meanwhile()
  void reading(4 * MINUTE)
  await new Promise(setImmediate)
  goOn()
  await new Promise(setImmediate)
  // Once more, where that one was refused.
  await reading(MINUTE)
  return did
}
const HELD = ['isOurs', 'save 1', 'save 2']

test('a reading held up while the computer slept ends after the next one: what both found is paid once', async () => {
  for (const at of HELD) {
    const it = open()
    await it.see()
    it.add({ happenings: [], reply: true }, { ...tests, commit: 'abcdef1' })
    const did = await sleptAt(at, it)
    assert.deepEqual(
      did.filter(it => /^\+|^reply/.test(it)).map(it => it.slice(0, 5)),
      ['+15', 'reply'],
      at,
    )
    it.add(tests)
    assert.deepEqual(await it.see(), ['+5', 'cheer'], at)
  }
})

test('a line written on waking, before a reading from before the sleep goes on, is paid', async () => {
  const { box, see, add } = open()
  await see()
  let goOn = () => {}
  box.wait = new Promise<void>(resolve => (goOn = resolve))
  const held = see()
  await new Promise(setImmediate)
  box.now += HOUR
  add(tests)
  box.wait = undefined
  goOn()
  assert.deepEqual(await held, ['+5', 'cheer'])
  assert.deepEqual(await see(), [])
})

test("a computer that sleeps while a subagent's run is paid pays it once, and the 5 minutes count from its end", async () => {
  for (const at of HELD) {
    const it = open()
    await it.see()
    const end = it.box.now + 1000
    const ended = (after: number) => it.add({ ...helped, t: end + after })
    ended(0)
    const paid = async (did: Promise<string[]>) => (await did).filter(it => it.startsWith('+'))
    assert.deepEqual(await paid(sleptAt(at, it, () => ended(4 * MINUTE))), ['+5'], at)
    ended(5 * MINUTE - 1)
    assert.deepEqual(await paid(it.see()), [], at)
    // As the store has it, too.
    it.again()
    ended(5 * MINUTE - 1)
    assert.deepEqual(await paid(it.see()), [], at)
    ended(5 * MINUTE)
    assert.deepEqual(await paid(it.see()), ['+5'], at)
  }
})

test('a clock set back while Herdr cut a reading off holds the next one up no longer', async () => {
  const { box, see, add } = open()
  await see()
  box.wait = new Promise(() => {})
  void see()
  box.wait = null
  await see(-3_600_000)
  add(tests)
  assert.deepEqual(await see(), ['+5', 'cheer'])
})
