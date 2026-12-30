import assert from 'node:assert/strict'
import { execFile, execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import type { TestContext } from 'node:test'

import { createFeed, gitIn } from '../../src/herdr/feed'
import type { Seen } from '../../src/herdr/feed'

const MIN = 60_000
const agent = (address: string, status: string, more: Partial<Seen> = {}): Seen => ({
  address,
  status: status as Seen['status'],
  focused: address === 'a',
  folder: null,
  isLocal: true,
  ...more,
})

// The feed with what it did, looked at at the times given, in seconds unless told otherwise.
type Out = Parameters<typeof createFeed>[0]
function open(git: Out['git'] = async () => '', pays: Out['pays'] = () => true) {
  const did: string[] = []
  const box = { did, now: 1_000_000_000, gits: 0, commits: [] as string[], since: undefined as number | undefined }
  const feed = createFeed({
    mood: (event, since) => (did.push(event), (box.since = since)),
    earn: (xp, isWork, commit) => (
      did.push(`+${xp}${isWork ? ' work' : ''}`),
      void (commit && box.commits.push(commit))
    ),
    cheer: () => void did.push('cheer'),
    pays,
    git: (folder, args) => (box.gits++, git(folder, args)),
  })
  const see = async (after: number, ...agents: Seen[]) => {
    await feed.see(agents, (box.now += after))
    return did.splice(0)
  }
  // One agent `a`, a second between its statuses, and one more look at the last.
  const says = async (...statuses: string[]) => {
    const all: string[] = []
    for (const status of [...statuses, statuses.at(-1)!]) all.push(...(await see(1000, agent('a', status))))
    return all
  }
  return { ...box, box, feed, see, says }
}

for (const end of ['done', 'idle'])
  test(`a turn that ends ${end} earns 2, once, however long it is looked at`, async () => {
    const { says } = open()
    assert.deepEqual(await says('working', end), ['turn-start', 'turn-answer', '+2'])
    assert.deepEqual(await says(end, 'idle'), [])
  })

test('a question in the middle of a turn earns nothing of its own', async () => {
  const { says } = open()
  assert.deepEqual(await says('working', 'blocked', 'blocked', 'blocked', 'working', 'done'), [
    'turn-start',
    'blocked',
    'turn-start',
    'turn-answer',
    '+2',
  ])
})

test('under a second of rest between two workings is one turn', async () => {
  const { see } = open()
  assert.deepEqual(await see(0, agent('a', 'working')), ['turn-start'])
  assert.deepEqual(await see(500, agent('a', 'idle')), [])
  assert.deepEqual(await see(900, agent('a', 'working')), [])
  assert.deepEqual(await see(500, agent('a', 'idle')), [])
  assert.deepEqual(await see(999, agent('a', 'idle')), [])
  assert.deepEqual(await see(1, agent('a', 'idle')), ['turn-answer', '+2'])
})

test('a turn that ends as the clock is set back is paid at the next look', async () => {
  const { see } = open()
  await see(0, agent('a', 'working'))
  assert.deepEqual(await see(500, agent('a', 'done')), [])
  assert.deepEqual(await see(-60 * MIN, agent('a', 'done')), ['turn-answer', '+2'])
})

test('an error earns nothing and stops the party as a question does, and the next turn earns again', async () => {
  const { says } = open()
  assert.deepEqual(await says('working', 'error', 'idle'), ['turn-start', 'blocked', 'wake'])
  assert.deepEqual(await says('working', 'done'), ['turn-start', 'turn-answer', '+2'])
})

test('an agent first seen at rest earns nothing, nor one closed in the middle of a turn or replaced', async () => {
  const { says, see } = open()
  assert.deepEqual(await says('done', 'idle'), ['wake'], 'it only wakes the party')
  await see(1000, agent('a', 'working'))
  assert.deepEqual(await see(1000), ['wake'])
  assert.deepEqual(await says('idle'), [])
})

test('a commit of a turn whose terminal is closed before its end is paid, once, and the turn is not', async () => {
  const id = 'c'.repeat(40)
  let made = ''
  const { see, box } = open(async () => made)
  const at = agent('a', 'working', { folder: '/repo' })
  await see(0, at)
  made = `${id} HEAD@{${box.now / 1000 + 3}} ${'d'.repeat(40)} commit: Add it\n`
  assert.deepEqual(await see(4000), ['wake', 'cheer', '+10 work'])
  assert.deepEqual(box.commits, [id])
  assert.deepEqual(await see(1000), [])
  await see(1000, at)
  await see(1000)
  assert.deepEqual(box.commits, [id])
})

test('the agent looked at moves the party while none waits, and every one earns', async () => {
  const { see } = open()
  const at = (address: string, a: string, b: string, c = 'idle') =>
    [agent('a', a), agent('b', b), agent('c', c)].map(x => ({ ...x, focused: x.address === address }))
  assert.deepEqual(await see(0, ...at('a', 'working', 'idle', 'working')), ['turn-start'])
  assert.deepEqual(await see(1000, ...at('b', 'working', 'idle', 'working')), ['wake'])
  assert.deepEqual(await see(1000, ...at('c', 'working', 'working', 'working')), ['turn-start'])
  assert.deepEqual(await see(1000, ...at('a', 'working', 'working', 'working')), ['turn-start'])
  await see(1000, ...at('a', 'done', 'done', 'working'))
  assert.deepEqual(await see(1000, ...at('a', 'done', 'done', 'working')), ['turn-answer', '+2', '+2'])
  assert.deepEqual(await see(1000, ...at('c', 'done', 'done', 'working')), ['turn-start'])
  assert.deepEqual(await see(1000, ...at('b', 'done', 'done', 'working')), ['wake'], 'no hop for a turn ended before')
  // The keyboard is in a shell or in the game: the party stays with the agent looked at last.
  assert.deepEqual(await see(1000, ...at('', 'idle', 'blocked', 'working')), ['blocked'])
})

test('all at rest for 5 minutes sleep, and any one that works wakes them', async () => {
  const { see } = open()
  const two = (a: string, b: string) => [agent('a', a), agent('b', b)]
  await see(0, ...two('idle', 'working'))
  // The party would doze off by itself: it is kept awake.
  const kept: string[] = []
  for (let i = 0; i < 12; i++) kept.push(...(await see(MIN, ...two('idle', 'working'))))
  assert.deepEqual(kept, ['wake', 'wake', 'wake'])
  await see(1000, ...two('idle', 'idle'))
  assert.deepEqual(await see(1000, ...two('idle', 'idle')), ['+2'])
  assert.deepEqual(await see(5 * MIN - 1001, ...two('idle', 'idle')), [])
  assert.deepEqual(await see(1, ...two('idle', 'idle')), ['sleep'])
  assert.deepEqual(await see(9 * MIN, ...two('idle', 'idle')), [], 'once')
  assert.deepEqual(await see(1000, ...two('idle', 'working')), ['wake'])
})

test('with the clock set back a day they sleep, are stirred and have a commit paid as before', async () => {
  const DAY = 24 * 60 * MIN
  let made = ''
  const { box, see } = open(async () => made)
  const [rests, works] = [agent('a', 'idle'), agent('b', 'working', { folder: '/work' })]
  await see(0, rests)
  assert.deepEqual([...(await see(-DAY, rests)), ...(await see(5 * MIN, rests))], ['sleep'])
  assert.deepEqual(await see(1000, rests, works), ['wake'])
  await see(-DAY, rests, works)
  assert.deepEqual(await see(4 * MIN, rests, works), ['wake'], 'while the other works')
  made = `${'c'.repeat(40)} HEAD@{${box.now / 1000}} ${'d'.repeat(40)} commit: more`
  assert.deepEqual(await see(MIN, rests, works), ['cheer', '+10 work'])
})

test('the clock set back in a turn, however long that goes on, pays none of the commits made before the turn', async () => {
  let made = ''
  const { box, see } = open(async () => made)
  const works = agent('a', 'working', { folder: '/work' })
  const commit = (id: string, at: number) =>
    (made = `${id.repeat(40)} HEAD@{${Math.floor(at / 1000)}} ${id.repeat(40)} commit: ${id}\n${made}`)
  // By hand, in the hour before.
  for (const [i, id] of [...'abcdef'].entries()) commit(id, box.now - (55 - 10 * i) * MIN)
  await see(0, works)
  assert.deepEqual(await see(MIN, works), [])
  const did = await see(-60 * MIN, works)
  for (let i = 0; i < 70; i++) did.push(...(await see(MIN, works)))
  assert.deepEqual(
    did.filter(d => d !== 'wake'),
    [],
  )
  commit('0', box.now)
  assert.deepEqual(await see(MIN, works), ['cheer', '+10 work'], 'one of the turn is')
})

test('one that waits for the person, in view or not, stops the party until it is answered, whatever the others do', async () => {
  const { see, box } = open()
  const two = (a: string, b: string) => [agent('a', a), agent('b', b)]
  const start = box.now
  await see(0, ...two('working', 'working'))
  assert.deepEqual(await see(1000, ...two('working', 'blocked')), ['blocked'])
  for (let i = 0; i < 100; i++) assert.deepEqual(await see(1000, ...two('working', 'blocked')), [], 'told once')
  assert.deepEqual(await see(1000, ...two('working', 'working')), ['turn-start'])
  assert.equal(box.since, start, 'the same turn goes on')
  await see(1000, ...two('idle', 'blocked'))
  await see(1000, ...two('idle', 'blocked'))
  for (let i = 0; i < 60; i++) assert.deepEqual(await see(MIN, ...two('idle', 'blocked')), [], 'awake for hours')
  assert.deepEqual(await see(1000, ...two('idle', 'idle')), ['wake'])
  assert.deepEqual(await see(5 * MIN, ...two('idle', 'idle')), ['sleep', '+2'])
})

test('a turn that ends while another agent waits is paid and leaves the "!" up', async () => {
  const { see, feed, did } = open()
  const two = (a: string) => [agent('a', a), agent('b', 'blocked')]
  assert.deepEqual(await see(0, ...two('working')), ['blocked'])
  await see(1000, ...two('idle'))
  assert.deepEqual(await see(1000, ...two('idle')), ['+2'])
  await see(20_000, ...two('working'))
  feed.reply('a', 0)
  assert.deepEqual(did.splice(0), ['+2'], 'told by its hook')
  assert.deepEqual(await see(1000, ...two('working')), [])
})

test('one that waited, closed out of view, lets the party go on', async () => {
  const { see } = open()
  assert.deepEqual(await see(0, agent('a', 'idle'), agent('b', 'blocked')), ['blocked'])
  assert.deepEqual(await see(1000, agent('a', 'idle')), ['wake'])
})

test('one that waits on a machine out of reach stops no one, and its turn is still paid', async () => {
  for (const at of ['a', 'den/t1']) {
    const { see } = open()
    const two = (status: string, isAway = false) => [
      agent('a', 'idle', { focused: at === 'a' }),
      agent('den/t1', status, { focused: at !== 'a', isLocal: false, isAway }),
    ]
    await see(0, ...two('working'))
    assert.deepEqual(await see(1000, ...two('blocked')), ['blocked'])
    assert.deepEqual(await see(1000, ...two('blocked', true)), ['wake'], at)
    assert.deepEqual(await see(5 * MIN, ...two('blocked', true)), ['sleep'])
    assert.deepEqual(await see(1000, ...two('blocked')), ['blocked'], 'within reach again')
    await see(1000, ...two('done'))
    assert.ok((await see(1000, ...two('done'))).includes('+2'))
  }
})

test('one that works on a machine out of reach lets the party rest, and is paid once when it is back', async () => {
  for (const at of ['a', 'den/t1']) {
    const { see } = open()
    const two = (status: string, isAway = false) => [
      agent('a', 'idle', { focused: at === 'a' }),
      agent('den/t1', status, { focused: at !== 'a', isLocal: false, isAway }),
    ]
    await see(0, ...two('working'))
    const rest = await see(1000, ...two('working', true))
    assert.deepEqual(rest, at === 'a' ? [] : ['wake'])
    const night = [...(await see(5 * MIN, ...two('working', true))), ...(await see(5 * MIN, ...two('working', true)))]
    assert.deepEqual(night, ['sleep'], at)
    assert.deepEqual(await see(1000, ...two('working')), [at === 'a' ? 'wake' : 'turn-start'], 'within reach again')
    await see(1000, ...two('done'))
    const paid = [...(await see(1000, ...two('done'))), ...(await see(1000, ...two('done', true)))]
    paid.push(...(await see(1000, ...two('done'))))
    assert.equal(paid.filter(p => p === '+2').length, 1)
    // Done while it was out of reach: paid once as well.
    await see(1000, ...two('working'))
    await see(1000, ...two('working', true))
    await see(1000, ...two('done'))
    assert.equal(
      [...(await see(1000, ...two('done'))), ...(await see(1000, ...two('done')))].join().split('+2').length,
      2,
    )
  }
})

test('one left in an error keeps them alert for 5 minutes, then lets them sleep', async () => {
  const { see, says } = open()
  await says('working', 'error')
  assert.deepEqual(await see(4 * MIN, agent('a', 'error')), [])
  assert.deepEqual(
    [...(await see(MIN, agent('a', 'error'))), ...(await see(1000, agent('a', 'error')))],
    ['wake', 'sleep'],
  )
  assert.deepEqual(await see(60 * MIN, agent('a', 'error')), [])
  assert.deepEqual(await see(1000, agent('a', 'working')), ['turn-start'])
})

test('looking at another agent and coming back wake them, for 5 minutes more', async () => {
  const { see, feed } = open()
  const two = (at: string) => [agent('a', 'idle', { focused: at === 'a' }), agent('b', 'idle', { focused: at === 'b' })]
  await see(0, ...two('a'))
  assert.deepEqual(await see(5 * MIN, ...two('a')), ['sleep'])
  assert.deepEqual(await see(1000, ...two('')), [], 'a shell is no agent')
  assert.deepEqual(await see(1000, ...two('b')), ['wake'])
  assert.deepEqual(await see(5 * MIN - 1, ...two('b')), [])
  assert.deepEqual(await see(1, ...two('b')), ['sleep'])
  feed.isBack()
  assert.deepEqual(await see(1000, ...two('b')), ['wake'])
  assert.deepEqual(await see(5 * MIN - 1, ...two('b')), [])
})

test('a run is told with the start of its own turn, whatever came between', async () => {
  const { see, box, feed } = open()
  const two = (a: string, b: string, at: string) => [
    agent('a', a, { focused: at === 'a' }),
    agent('b', b, { focused: at === 'b' }),
  ]
  const start = box.now
  await see(0, ...two('working', 'idle', 'a'))
  assert.equal(box.since, start)
  await see(MIN, ...two('blocked', 'working', 'a'))
  assert.equal(box.since, undefined)
  await see(MIN, ...two('working', 'working', 'a'))
  assert.equal(box.since, start, 'after a question')
  await see(MIN, ...two('working', 'working', 'b'))
  assert.equal(box.since, start + MIN)
  await see(MIN, ...two('working', 'working', 'a'))
  assert.equal(box.since, start, 'looked at again')
  feed.isBack()
  assert.deepEqual(await see(MIN, ...two('working', 'working', 'a')), [], 'awake as it is')
})

test('hours of work with three replies pay three turns, a hop each, and the end of the work pays none', async () => {
  const { see, feed, box, did } = open()
  await see(0, agent('a', 'working'))
  for (let n = 0; n < 3; n++) {
    for (let min = 0; min < 60; min++) assert.deepEqual(await see(MIN, agent('a', 'working')), [])
    feed.reply('a', 500)
    assert.deepEqual(did.splice(0), ['turn-answer', '+2'])
    assert.deepEqual(await see(1000, agent('a', 'working')), ['turn-start'], 'Herdr has it at work still')
    assert.equal(box.since, box.now - 1000, 'the next turn, not the hours before')
  }
  assert.deepEqual(await see(MIN, agent('a', 'idle')), ['wake'])
  assert.deepEqual(await see(MIN, agent('a', 'idle')), [])
})

test('a reply told before the rest, between two looks at it or after it is paid once', async () => {
  for (const before of [0, 1, 2]) {
    const { see, feed, did } = open()
    await see(0, agent('a', 'working'))
    const all: string[] = []
    for (let n = 0; n < 5; n++) {
      if (n === before) feed.reply('a', 100)
      all.push(...did.splice(0), ...(await see(1000, agent('a', 'idle'))))
    }
    assert.deepEqual(all, ['turn-answer', '+2'], `after ${before} looks`)
    assert.deepEqual(await see(1000, agent('a', 'working')), ['turn-start'])
    feed.reply('a', 0)
    assert.deepEqual(did, ['turn-answer', '+2'], 'the next turn is its own')
  }
})

test('replies told late, after the turns they ended, are each paid once', async () => {
  const { see, says, feed, did } = open()
  await says('working', 'idle')
  await see(20_000, agent('a', 'working'))
  // Two replies in this one, of which its end pays one.
  await see(20_000, agent('a', 'idle'))
  assert.deepEqual(await see(1000, agent('a', 'idle')), ['turn-answer', '+2'])
  for (const ago of [42_000, 11_000, 1000]) feed.reply('a', ago)
  assert.deepEqual(did, ['turn-answer', '+2'], 'three replies, two of them paid before')
})

test('a turn stopped by the person takes nothing from the reply of the next', async () => {
  const { see, says, feed, did } = open()
  assert.deepEqual(await says('working', 'idle'), ['turn-start', 'turn-answer', '+2'])
  await see(1000, agent('a', 'working'))
  await see(MIN, agent('a', 'working'))
  feed.reply('a', 0)
  assert.deepEqual(did, ['turn-answer', '+2'])
})

test('a reply of an agent not looked at is paid and moves no one', async () => {
  const { see, feed, did } = open()
  await see(0, agent('a', 'idle'), agent('b', 'working'))
  feed.reply('b', 0)
  assert.deepEqual(did, ['+2'])
})

test('who pays is asked at each payment, with when the turn began, and moods go on without it', async () => {
  const asked: unknown[] = []
  const { see, box } = open(undefined, ({ address, isLocal }, startedAt) => {
    asked.push([address, isLocal, box.now - startedAt])
    return isLocal ? address === 'a' : Promise.resolve(address === 'den/t1')
  })
  const all = (status: string) => [
    agent('b', status, { focused: true }),
    agent('a', status, { focused: false }),
    ...['den/t1', 'den/t2'].map(address => agent(address, status, { isLocal: false })),
  ]
  assert.deepEqual(await see(0, ...all('working')), ['turn-start'])
  assert.deepEqual(await see(MIN, ...all('blocked')), ['blocked'])
  await see(1000, ...all('done'))
  assert.deepEqual(asked, [])
  assert.deepEqual(await see(1000, ...all('done')), ['turn-answer', '+2', '+2'], "a's and den/t1's")
  assert.deepEqual(asked, [
    ['b', true, MIN + 2000],
    ['a', true, MIN + 2000],
    ['den/t1', false, MIN + 2000],
    ['den/t2', false, MIN + 2000],
  ])
})

test("a reply told by the hook and by Herdr's states is still paid once", async () => {
  for (const before of [0, 1, 2]) {
    const { see, feed, did } = open(undefined, ({ isLocal }) => isLocal)
    const two = (status: string) => [agent('a', status), agent('den/t1', status, { isLocal: false })]
    await see(0, ...two('working'))
    const all: string[] = []
    for (let n = 0; n < 5; n++) {
      if (n === before) feed.reply('a', 100)
      all.push(...did.splice(0), ...(await see(1000, ...two('idle'))))
    }
    assert.deepEqual(all, ['turn-answer', '+2'], `after ${before} looks`)
  }
})

// A repository of its own, and a turn of an agent in it doing `work`. Times are git's: the clock as it is.
function repository(t: TestContext) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'pokemon feed '))
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }))
  const run = (...args: string[]) =>
    void execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-C', folder, ...args], {
      stdio: 'pipe',
      env: { ...process.env, GIT_EDITOR: 'true' },
    })
  const exec = (cmd: string, args: string[], opts?: { timeout?: number }) =>
    new Promise<{ code: number; stdout: string; stderr: string }>(resolve =>
      execFile(cmd, args, opts ?? {}, (err, stdout, stderr) => resolve({ code: err ? 1 : 0, stdout, stderr })),
    )
  const at = open(gitIn(exec))
  let count = 0
  const write = () => fs.writeFileSync(`${folder}/file${count}`, String(count++))
  const commit = () => (write(), run('add', '.'), run('commit', '-m', `text ${count}`))
  // Long before the turn, for git's times are whole seconds.
  const old = { GIT_COMMITTER_DATE: '@1000000000 +0000', GIT_AUTHOR_DATE: '@1000000000 +0000' }
  const before = (work: () => void) => {
    Object.assign(process.env, old)
    try {
      work()
    } finally {
      for (const key of Object.keys(old)) delete process.env[key]
    }
  }
  const turn = async (work: () => void, ...agents: Seen[]) => {
    const all = agents.length ? agents : [agent('a', '', { folder })]
    const see = (status: Seen['status'], now: number) =>
      at.feed.see(
        all.map(a => ({ ...a, status })),
        now,
      )
    await see('working', Date.now())
    work()
    await see('done', Date.now())
    await see('done', Date.now() + 1000)
    return at.did
      .splice(0)
      .filter(d => !d.startsWith('turn'))
      .join()
  }
  run('init', '-b', 'main')
  return { folder, run, commit, before, turn, at, exec }
}

test('a commit made in a turn earns 10 and cheers, once', async t => {
  const { run, commit, before, turn, at } = repository(t)
  assert.equal(await turn(commit), '+2,cheer,+10 work', 'the first of a repository')
  assert.equal(at.box.gits, 1, 'git runs once, when the turn ends')
  assert.equal(await turn(() => {}), '+2', 'the same one, a turn later')
  assert.equal(await turn(commit), '+2,cheer,+10 work')
  before(commit)
  assert.equal(await turn(() => {}), '+2', 'one from before the turn')
  assert.equal(await turn(() => run('commit', '--amend', '-m', 'commit: again')), '+2', 'an amend adds no work')
})

test('a commit in the middle of a long turn is paid within a minute, once, for one git a minute', async t => {
  const { folder, commit, at } = repository(t)
  let now = Date.now()
  const see = async (status: string, after = 1000) => {
    await at.feed.see([agent('a', status, { folder })], (now += after))
    return at.did.splice(0)
  }
  await see('working', 0)
  commit()
  const all: string[] = []
  for (let s = 0; s < 60; s++) all.push(...(await see('working')))
  assert.deepEqual(all, ['cheer', '+10 work'])
  assert.equal(at.box.gits, 1)
  for (let s = 0; s < 120; s++) assert.deepEqual(await see('working'), [])
  assert.equal(at.box.gits, 3)
  for (let s = 0; s < 120; s++) await see('blocked')
  assert.equal(at.box.gits, 3, 'a question makes no commit')
  await see('done')
  assert.deepEqual(await see('done'), ['turn-answer', '+2'])
  assert.equal(at.box.gits, 4)
})

test('every commit of a turn earns 10 with one cheer, whatever moves HEAD after it', async t => {
  const { run, commit, before, turn } = repository(t)
  before(() => (commit(), run('branch', 'other')))
  assert.equal(await turn(() => (commit(), commit(), commit())), '+2,cheer,+10 work,+10 work,+10 work')
  assert.equal(await turn(() => (commit(), run('commit', '--amend', '-m', 'again'))), '+2,cheer,+10 work')
  assert.equal(
    await turn(() => (commit(), run('checkout', '-b', 'side'), commit(), run('checkout', 'main'))),
    '+2,cheer,+10 work,+10 work',
  )
  before(() => (run('checkout', 'other'), commit(), run('checkout', 'main')))
  assert.equal(await turn(() => (commit(), run('rebase', 'other'))), '+2,cheer,+10 work')
  assert.equal(await turn(() => (commit(), run('merge', '--no-ff', '-m', 'merged', 'side'))), '+2,cheer,+10 work')
  assert.equal(await turn(() => {}), '+2')
})

test('a checkout, a pull, a rebase and a merge earn nothing', async t => {
  const { folder, run, commit, before, turn } = repository(t)
  before(() => {
    commit()
    run('checkout', '-b', 'side')
    commit()
    run('checkout', 'main')
    commit()
    run('branch', 'other')
  })
  assert.equal(await turn(() => run('checkout', 'side')), '+2')
  assert.equal(await turn(() => run('rebase', 'main')), '+2')
  assert.equal(await turn(() => (run('checkout', 'main'), run('pull', '--no-rebase', folder, 'side'))), '+2')
  before(() => (run('checkout', 'other'), commit()))
  assert.equal(await turn(() => run('merge', '--no-ff', '-m', 'commit: merged', 'main')), '+2')
})

test('a commit that changes nothing earns nothing, and one that takes a change back does', async t => {
  const { run, commit, before, turn } = repository(t)
  const empty = () => run('commit', '--allow-empty', '-m', 'start CI')
  before(commit)
  assert.equal(await turn(() => (empty(), empty(), empty())), '+2')
  assert.equal(await turn(() => (empty(), commit(), empty())), '+2,cheer,+10 work')
  assert.equal(await turn(() => run('revert', '--no-edit', 'HEAD~1')), '+2', 'git calls it a revert, not a commit')
  assert.equal(
    await turn(() => (commit(), run('revert', '--no-commit', 'HEAD'), run('commit', '-m', 'taken back'))),
    '+2,cheer,+10 work,+10 work',
  )
})

test('the commits of a turn that ends in an error earn and cheer, the turn itself does not', async t => {
  const { folder, commit, at } = repository(t)
  const see = (status: string, now = Date.now()) => at.feed.see([agent('a', status, { folder })], now)
  await see('working')
  commit()
  await see('error')
  await see('error', Date.now() + 1000)
  assert.deepEqual(at.did.splice(0), ['turn-start', 'blocked', 'cheer', '+10 work'])
  await see('working')
  await see('done')
  await see('done', Date.now() + 1000)
  assert.deepEqual(at.did, ['turn-start', 'turn-answer', '+2'], 'and not again by the next turn')
})

test('a list of names with no end holds nothing up', async t => {
  const { run, commit, turn } = repository(t)
  run('config', 'log.mailmap', 'true')
  run('config', 'mailmap.file', '/dev/zero')
  assert.equal(await turn(commit), '+2,cheer,+10 work')
})

test('two agents in one folder count a commit once, and one counted elsewhere is not counted again', async t => {
  const { folder, commit, turn, at } = repository(t)
  const two = [agent('a', '', { folder }), agent('b', '', { folder })]
  assert.equal(await turn(commit, ...two), '+2,+2,cheer,+10 work')
  const head = () => execFileSync('git', ['-C', folder, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
  assert.equal(await turn(() => (commit(), at.feed.count(head()))), '+2')
  // A hook knows its first letters alone.
  assert.equal(await turn(() => (commit(), at.feed.count(head().slice(0, 7)))), '+2')
  assert.equal(at.feed.count(head()), false)
  assert.equal(await turn(commit), '+2,cheer,+10 work')
  assert.equal(at.feed.count(head().slice(0, 7)), false, 'nor by a hook after git')
  assert.equal(at.commits.at(-1), head())
})

test('a remote agent, one without a folder, no repository and a git that hangs or is missing earn the turn alone', async t => {
  const { folder, commit, turn, at } = repository(t)
  assert.equal(await turn(commit, agent('a', '', { folder, isLocal: false })), '+2')
  assert.equal(await turn(commit, agent('a', '')), '+2')
  assert.equal(at.box.gits, 0)
  assert.equal(await turn(() => {}, agent('a', '', { folder: `${folder}/none` })), '+2')
  const said = t.mock.method(console, 'error', () => {})
  const hung = open(async () => assert.fail('timed out after 5 s'))
  for (const status of ['working', 'done', 'done']) await hung.see(1000, agent('a', status, { folder: '/x' }))
  assert.equal(said.mock.callCount(), 0)
})

test("a repository's own settings run nothing", async t => {
  const { folder, run, commit, turn } = repository(t)
  const ran = `${folder}.ran`
  const script = `${folder}/.git/run.sh`
  fs.writeFileSync(script, `#!/bin/sh\ntouch '${ran}'\ncat\n`, { mode: 0o755 })
  t.after(() => fs.rmSync(ran, { force: true }))
  assert.equal(
    await turn(() => {
      commit()
      for (const key of [
        'core.pager',
        'core.fsmonitor',
        'diff.external',
        'gpg.program',
        'core.sshCommand',
        'pager.log',
      ])
        run('config', key, script)
      run('config', 'log.showSignature', 'true')
      // As a signed one, for which `log.showSignature` runs the program above.
      const text = execFileSync('git', ['-C', folder, 'cat-file', 'commit', 'HEAD'], { encoding: 'utf8' })
      // Its tree is git's empty one, as a commit has to change something.
      const signed = text
        .replace(/^tree .*/, 'tree 4b825dc642cb6eb9a060e54bf8d69288fbee4904')
        .replace('\n\n', '\ngpgsig -----BEGIN PGP SIGNATURE-----\n \n x\n -----END PGP SIGNATURE-----\n\n')
      const id = execFileSync('git', ['-C', folder, 'hash-object', '-t', 'commit', '-w', '--stdin'], {
        input: signed,
        encoding: 'utf8',
      }).trim()
      execFileSync('git', [
        '-C',
        folder,
        '-c',
        'user.name=t',
        '-c',
        'user.email=t@t',
        '-c',
        'core.fsmonitor=false',
        'update-ref',
        '-m',
        'commit: signed',
        'HEAD',
        id,
      ])
      fs.rmSync(ran, { force: true })
    }),
    '+2,cheer,+10 work,+10 work',
    'it and the signed one',
  )
  assert.equal(fs.existsSync(ran), false)
})

// HEAD's commit is missing, and to fetch it git would run what the repository names.
test('a repository that would have git fetch runs nothing, and each of the two guards is enough', async t => {
  const { folder, run, commit, exec } = repository(t)
  const ran = `${folder}.ran`
  t.after(() => fs.rmSync(ran, { force: true }))
  commit()
  const head = execFileSync('git', ['-C', folder, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
  run('config', 'core.repositoryFormatVersion', '1')
  run('config', 'extensions.partialClone', 'origin')
  run('config', 'protocol.ext.allow', 'always')
  run('config', 'remote.origin.promisor', 'true')
  run('config', 'remote.origin.url', `ext::touch ${ran.replaceAll(' ', '% ')}`)
  fs.rmSync(`${folder}/.git/objects/${head.slice(0, 2)}/${head.slice(2)}`)
  const guards = ['GIT_NO_LAZY_FETCH=1', 'GIT_ALLOW_PROTOCOL=']
  const runs = async (...without: string[]) => {
    fs.rmSync(ran, { force: true })
    await gitIn((cmd, args, opts) =>
      exec(
        cmd,
        args.filter(a => !without.includes(a)),
        opts,
      ),
    )(folder, ['log', '-g', '-1', 'HEAD', '--'])
    return fs.existsSync(ran)
  }
  assert.equal(await runs(...guards), true, 'without them it runs')
  assert.equal(await runs(), false)
  for (const guard of guards) assert.equal(await runs(guard), false, `without ${guard}`)
})

// A Mac without them opens Apple's install window at each `git`.
for (const stderr of [
  'xcode-select: note: No developer tools were found, requesting install.\n',
  'xcrun: error: invalid active developer path (/Library/Developer/CommandLineTools), missing xcrun\n',
])
  test(`git is asked once where it says "${stderr.slice(0, 30)}"`, async () => {
    let asked = 0
    const git = gitIn(async () => (asked++, { code: 1, stdout: '', stderr }))
    assert.equal(await git('/a', ['log']), '')
    assert.equal(await git('/b', ['log']), '')
    assert.equal(asked, 1)
  })

test('any other error leaves git asked again, by a list of words, for 5 s at most', async () => {
  const asked: unknown[] = []
  const git = gitIn(
    async (...all) => (
      asked.push(...all),
      { code: 128, stdout: '', stderr: "fatal: cannot change to '/xcode-select: /x'\n" }
    ),
  )
  await git('/a b; $(x)', ['log'])
  await git('/other', ['log'])
  assert.equal(asked.length, 6)
  const [cmd, args, opts] = asked as [string, string[], object]
  assert.equal(cmd, 'env')
  assert.equal(args[args.indexOf('-C') + 1], '/a b; $(x)')
  assert.ok(args.includes('GIT_OPTIONAL_LOCKS=0'))
  assert.deepEqual(opts, { timeout: 5000 })
})
