import assert from 'node:assert'
import { test } from 'node:test'

import { atom, createClients, createEngine, h, read, update } from 'claude-code'

import { register } from '../../src/game/register'
import { emptySave } from '../../src/game/save'
import { ART, LIST, member } from '../game/world'

const tick = () => new Promise(resolve => setImmediate(resolve))

test('hooks run in the order registered, each passing its own event down to the host', async () => {
  const engine = createEngine(
    on => {
      on('turn.start', async (_$, e, next) => next({ path: `${e.path}a` }))
      on('turn.start', async (_$, e, next) => next({ path: `${e.path}b` }))
    },
    { turn: { start: async e => e } },
  )
  assert.deepEqual(await engine.call('turn.start', { path: '' }), { path: 'ab' })
})

test('a matcher fires on its own value only, judged on the event as passed down', async () => {
  const engine = createEngine(
    on => {
      on('command.run', async (_$, e, next) => next({ command: e.command.toLowerCase() }))
      on('command.run', { command: 'pokemon' }, async () => ({ text: 'pokemon' }))
    },
    { command: { run: async () => ({ text: 'host' }) } },
  )
  assert.deepEqual(await engine.call('command.run', { command: 'POKEMON' }), { text: 'pokemon' })
  assert.deepEqual(await engine.call('command.run', { command: 'pokedex' }), { text: 'host' })
})

test('update answers the new value, read sees it, and a write asks for a redraw', async () => {
  const count = atom({ plugin: 'pokemon', key: 'count' }, 1)
  const asked: object[] = []
  const engine = createEngine(
    on => {
      on('command.run', async $ => [
        await read($, count),
        await update($, count, (n: number) => n + 1),
        await read($, count),
      ])
    },
    { ui: { invalidate: async e => asked.push(e) } },
  )
  assert.deepEqual(await engine.call('command.run', {}), [1, 2, 2])
  assert.deepEqual(asked, [{ event: 'ui.render' }])
})

test('two updates at once both land', async () => {
  const count = atom({ plugin: 'pokemon', key: 'count' }, 0)
  const add = ($: any) => update($, count, (n: number) => n + 1)
  const engine = createEngine(
    on => {
      on('command.run', async $ => (await Promise.all([add($), add($)]), read($, count)))
    },
    { ui: { invalidate: async () => {} } },
  )
  assert.equal(await engine.call('command.run', {}), 2)
})

test('clock.after and every call back until cancelled', async () => {
  const waits: (() => void)[] = []
  const called: string[] = []
  let timers: Record<string, { cancel: () => void }> = {}
  const engine = createEngine(
    on => {
      on('session.start', async $ => {
        timers = {
          kept: $.clock.after(5, () => called.push('kept')),
          dropped: $.clock.after(5, () => called.push('dropped')),
          every: $.clock.every(5, () => called.push('every')),
        }
      })
    },
    { clock: { sleep: () => new Promise<void>(resolve => waits.push(resolve)) } },
  )
  await engine.call('session.start', {})
  timers.dropped.cancel()
  const pass = async () => {
    for (const wake of waits.splice(0)) wake()
    await tick()
  }
  await pass()
  await pass()
  assert.deepEqual(called, ['kept', 'every', 'every'])
  timers.every.cancel()
  await pass()
  await pass()
  assert.equal(called.length, 3)
})

test('a $ call reaches the host as one event and is answered plainly; an error or a deny rejects', async () => {
  const seen: object[] = []
  const engine = createEngine(
    on => {
      on('session.start', async $ => {
        await $.store.set('save', { a: 1 })
        await $.ui.toast('hi', { timeoutMs: 6000 })
        return $.process.run(['date'], { timeoutMs: 5000 })
      })
      on('turn.start', async $ => $.store.get('save'))
      on('store.keys', async () => ({ deny: 'no keys' }))
      on('turn.complete', async $ => $.store.keys())
    },
    {
      store: {
        set: async e => void seen.push(e),
        get: async () => {
          throw new Error('unreadable')
        },
      },
      ui: { toast: async e => void seen.push(e) },
      process: { run: async e => ({ exitCode: 0, e }) },
    },
  )
  assert.deepEqual(await engine.call('session.start', {}), {
    exitCode: 0,
    e: { argv: ['date'], init: { timeoutMs: 5000 } },
  })
  assert.deepEqual(seen, [
    { key: 'save', value: { a: 1 } },
    { text: 'hi', timeoutMs: 6000 },
  ])
  await assert.rejects(engine.call('turn.start', {}), /unreadable/)
  await assert.rejects(engine.call('turn.complete', {}), /no keys/)
})

test('an error in one hook reaches the caller, and so does a call nothing answers', async () => {
  const engine = createEngine(on => {
    on('turn.start', async () => {
      throw new Error('boom')
    })
  }, {})
  await assert.rejects(engine.call('turn.start', {}), /boom/)
  await assert.rejects(engine.call('turn.complete', {}), /nothing answers turn\.complete/)
})

test('render hands the surface, viewport and place to the hook, and draws nothing where no hook does', async () => {
  const engine = createEngine(on => {
    on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
      if (e.props.isOff) return next(e)
      const { Text } = $.ui.resolve(e)
      return h(Text, { key: 't' }, e.surface, e.viewport.columns, e.place)
    })
  }, {})
  const extra = { surface: 'terminal', viewport: { columns: 80 }, place: 'strip' }
  assert.deepEqual(await engine.render('AbovePrompt', {}, extra), {
    type: 'Text',
    props: { key: 't', children: ['terminal', '80', 'strip'] },
  })
  assert.equal(await engine.render('AbovePrompt', { isOff: true }, extra), null)
})

test('a Client keeps its state while its key is drawn, and takes the props its post is answered with', async () => {
  const posted: unknown[] = []
  const Counter = (p: any, s: any) => {
    s.onKey((e: any) => {
      s.setState((s.state ?? 0) + 1)
      s.post({ key: e.key })
    })
    s.onPointer((e: any) => s.post({ x: e.x }))
    return h(s.elements.Text, null, `${p.name}${s.state ?? 0}`)
  }
  const clients = createClients({ './counter.tsx': Counter }, async (client, data) => {
    posted.push([client.key, data])
    return (data as any).x ? { props: { name: 'answered' } } : {}
  })
  const draw = (name: string) =>
    clients.update(h('Box', null, h('Client', { key: 'c', module: './counter.tsx', props: { name } })))
  const shown = () => clients.get('c')?.tree.props.children[0]
  draw('a')
  assert.equal(shown(), 'a0')
  clients.get('c')?.key({ key: 'up' })
  assert.equal(shown(), 'a1')
  draw('b')
  assert.equal(shown(), 'b1')
  clients.get('c')?.pointer({ type: 'down', x: 3, y: 0 })
  await tick()
  assert.equal(shown(), 'answered1')
  assert.deepEqual(posted, [
    ['c', { key: 'up' }],
    ['c', { x: 3 }],
  ])
  clients.update(null)
  assert.equal(clients.get('c'), undefined)
  draw('a')
  assert.equal(shown(), 'a0')
})

const broken = async () => {
  throw new Error('no window')
}

test('a write is kept and read back when the redraw it asks for fails', async t => {
  const log = t.mock.method(console, 'error', () => {})
  const count = atom({ plugin: 'pokemon', key: 'count' }, 1)
  const engine = createEngine(
    on => {
      on('command.run', async $ => [await update($, count, (n: number) => n + 1), await read($, count)])
    },
    { ui: { invalidate: broken } },
  )
  assert.deepEqual(await engine.call('command.run', {}), [2, 2])
  await tick()
  assert.match(String(log.mock.calls[0]?.arguments), /no window/)
})

test('the game loads and draws its party on a host whose redraw fails', async t => {
  t.mock.method(console, 'error', () => {})
  const store = new Map<string, unknown>([['save', { ...emptySave(), party: [member('pikachu', { next: [] })] }]])
  const files = new Map<string, string>()
  const ok = (text: string) => ({ status: 200, ok: true, headers: {}, text })
  const engine = createEngine(register, {
    session: { start: async () => ({}) },
    command: { register: async () => {} },
    ui: { invalidate: broken, toast: broken, close: async () => {}, blit: async () => ({}) },
    clock: { now: async () => 0, sleep: () => new Promise(() => {}) },
    env: { get: async () => '/home/ash' },
    fs: {
      stat: async () => ({ mtimeMs: Date.now() }),
      read: async e => {
        if (!files.has(e.path)) throw new Error(`no ${e.path}`)
        return files.get(e.path)
      },
      write: async e => void files.set(e.path, e.text),
    },
    process: { run: async () => ({ stdout: '+0800' }) },
    http: { fetch: async e => ok(e.url.endsWith('/pokemon.json') ? JSON.stringify(LIST) : ART) },
    store: {
      get: async e => store.get(e.key),
      set: async e => void store.set(e.key, e.value),
      keys: async () => [...store.keys()],
      delete: async e => void store.delete(e.key),
    },
  })
  await engine.call('session.start', { cwd: '/tmp' })
  await tick()
  const props = { hasSurvey: false, isWorking: false, maxRows: 30, bodyColumns: 80 }
  const drawn = await engine.render('AbovePrompt', props, { surface: 'terminal' })
  assert.match(JSON.stringify(drawn), /"key":"scene"/)
})

test('an interval goes on after its callback throws, and the error is logged', async t => {
  const log = t.mock.method(console, 'error', () => {})
  const waits: (() => void)[] = []
  let calls = 0
  const engine = createEngine(
    on => {
      on('session.start', async $ => {
        $.clock.every(5, () => {
          calls++
          throw new Error('bad tick')
        })
      })
    },
    { clock: { sleep: () => new Promise<void>(resolve => waits.push(resolve)) } },
  )
  await engine.call('session.start', {})
  for (let i = 0; i < 3; i++) {
    for (const wake of waits.splice(0)) wake()
    await tick()
  }
  assert.equal(calls, 3)
  assert.equal(log.mock.callCount(), 3)
})

test('a toast, a redraw or a client post that fails is logged, never an unhandled rejection', async t => {
  const log = t.mock.method(console, 'error', () => {})
  const engine = createEngine(
    on => {
      on('turn.start', async $ => {
        $.ui.toast('hi')
        $.ui.invalidate('ui.render')
        return 'went on'
      })
    },
    { ui: { toast: broken, invalidate: broken } },
  )
  assert.equal(await engine.call('turn.start', {}), 'went on')
  const Poster = (_: unknown, s: any) => {
    s.onKey((e: any) => s.post(e.key))
    return null
  }
  const clients = createClients({ './poster.tsx': Poster }, broken)
  clients.update(h('Client', { key: 'c', module: './poster.tsx' }))
  clients.get('c')?.key({ key: 'up' })
  await tick()
  assert.equal(log.mock.callCount(), 3)
})
