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
  address, status: status as Seen['status'], focused: address === 'a', folder: null, isLocal: true, ...more,
})

// The feed with what it did, looked at at the times given, in seconds unless told otherwise.
function open(git: (folder: string, args: string[]) => Promise<string> = async () => '') {
  const did: string[] = []
  const box = { did, now: 1_000_000_000, gits: 0 }
  const feed = createFeed({
    mood: event => void did.push(event),
    earn: (xp, isWork) => void did.push(`+${xp}${isWork ? ' work' : ''}`),
    cheer: () => void did.push('cheer'),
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
  assert.deepEqual(await says('working', 'blocked', 'working', 'done'), ['turn-start', 'blocked', 'turn-start', 'turn-answer', '+2'])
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

test('an error earns nothing and stops the run, and the next turn earns again', async () => {
  const { says } = open()
  assert.deepEqual(await says('working', 'error', 'idle'), ['turn-start', 'wake'])
  assert.deepEqual(await says('working', 'done'), ['turn-start', 'turn-answer', '+2'])
})

test('an agent first seen at rest earns nothing, nor one closed in the middle of a turn or replaced', async () => {
  const { says, see } = open()
  assert.deepEqual(await says('done', 'idle'), [])
  await see(1000, agent('a', 'working'))
  assert.deepEqual(await see(1000), ['wake'])
  assert.deepEqual(await says('idle'), [])
})

test('only the agent looked at moves the party, and every one earns', async () => {
  const { see } = open()
  const at = (address: string, a: string, b: string, c = 'idle') =>
    [agent('a', a), agent('b', b), agent('c', c)].map(x => ({ ...x, focused: x.address === address }))
  assert.deepEqual(await see(0, ...at('a', 'working', 'blocked', 'working')), ['turn-start'])
  assert.deepEqual(await see(1000, ...at('b', 'working', 'blocked', 'working')), ['blocked'])
  assert.deepEqual(await see(1000, ...at('c', 'working', 'working', 'working')), ['turn-start'])
  assert.deepEqual(await see(1000, ...at('a', 'working', 'working', 'working')), [], 'both work: the party runs on')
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
  assert.deepEqual(await see(5 * MIN - 1, ...two('idle', 'idle')), [])
  assert.deepEqual(await see(1, ...two('idle', 'idle')), ['sleep'])
  assert.deepEqual(await see(9 * MIN, ...two('idle', 'idle')), [], 'once')
  assert.deepEqual(await see(1000, ...two('idle', 'working')), ['wake'])
  await see(1000, ...two('idle', 'blocked'))
  assert.ok(!(await see(6 * MIN, ...two('idle', 'blocked'))).includes('sleep'), 'one waits for the person')
})

// A repository of its own, and a turn of an agent in it doing `work`. Times are git's: the clock as it is.
function repository(t: TestContext) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'pokemon feed '))
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }))
  const run = (...args: string[]) =>
    void execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-C', folder, ...args], { stdio: 'pipe', env: { ...process.env, GIT_EDITOR: 'true' } })
  const exec = (cmd: string, args: string[], opts?: { timeout?: number }) =>
    new Promise<{ code: number; stdout: string }>(resolve =>
      execFile(cmd, args, opts ?? {}, (err, stdout) => resolve({ code: err ? 1 : 0, stdout })))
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
    const see = (status: Seen['status'], now: number) => at.feed.see(all.map(a => ({ ...a, status })), now)
    await see('working', Date.now())
    work()
    await see('done', Date.now())
    await see('done', Date.now() + 1000)
    return at.did.splice(0).filter(d => !d.startsWith('turn')).join()
  }
  run('init', '-b', 'main')
  return { folder, run, commit, before, turn, at }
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

test('two agents in one folder count a commit once, and one counted elsewhere is not counted again', async t => {
  const { folder, commit, turn, at } = repository(t)
  const two = [agent('a', '', { folder }), agent('b', '', { folder })]
  assert.equal(await turn(commit, ...two), '+2,+2,cheer,+10 work')
  const head = () => execFileSync('git', ['-C', folder, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
  assert.equal(await turn(() => (commit(), at.feed.counted(head()))), '+2')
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

test("a repository's own settings run nothing, and git is asked by a list of words, for 5 s at most", async t => {
  const { folder, run, commit, turn } = repository(t)
  const ran = `${folder}.ran`
  const script = `${folder}/.git/run.sh`
  fs.writeFileSync(script, `#!/bin/sh\ntouch '${ran}'\ncat\n`, { mode: 0o755 })
  t.after(() => fs.rmSync(ran, { force: true }))
  assert.equal(await turn(() => {
    commit()
    for (const key of ['core.pager', 'core.fsmonitor', 'diff.external', 'gpg.program', 'core.sshCommand', 'pager.log']) run('config', key, script)
    run('config', 'log.showSignature', 'true')
    // As a signed one, for which `log.showSignature` runs the program above.
    const text = execFileSync('git', ['-C', folder, 'cat-file', 'commit', 'HEAD'], { encoding: 'utf8' })
    const signed = text.replace('\n\n', '\ngpgsig -----BEGIN PGP SIGNATURE-----\n \n x\n -----END PGP SIGNATURE-----\n\n')
    const id = execFileSync('git', ['-C', folder, 'hash-object', '-t', 'commit', '-w', '--stdin'], { input: signed, encoding: 'utf8' }).trim()
    execFileSync('git', ['-C', folder, '-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'core.fsmonitor=false', 'update-ref', '-m', 'commit: signed', 'HEAD', id])
    fs.rmSync(ran, { force: true })
  }), '+2,cheer,+10 work')
  assert.equal(fs.existsSync(ran), false)

  const asked: unknown[] = []
  await gitIn(async (...all) => (asked.push(...all), { code: 0, stdout: '' }))('/a b; $(x)', ['log'])
  const [cmd, args, opts] = asked as [string, string[], object]
  assert.equal(cmd, 'env')
  assert.equal(args[args.indexOf('-C') + 1], '/a b; $(x)')
  assert.ok(args.includes('GIT_OPTIONAL_LOCKS=0'))
  assert.deepEqual(opts, { timeout: 5000 })
})
