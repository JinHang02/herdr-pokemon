import assert from 'node:assert'
import { registerHooks } from 'node:module'
import { test } from 'node:test'

import { createEngine, h } from 'claude-code'
import { expect, mock, test as gameTest } from 'claude-code/testing'

// [matcher, received that matches, its arguments, received that doesn't]
const CASES: [string, unknown, unknown[], unknown][] = [
  ['toBe', NaN, [NaN], 0],
  ['toEqual', { a: [1], b: undefined }, [{ a: [1] }], { a: [1, 2] }],
  ['toEqual', new Map([[1, 2]]), [new Map([[1, 2]])], new Map([[1, 3]])],
  ['toEqual', { a: 'xy' }, [{ a: expect.stringMatching(/y/) }], { a: 'x' }],
  ['toEqual', [1, 2], [expect.arrayContaining([2])], [1]],
  ['toEqual', 1, [expect.any(Number)], '1'],
  ['toMatchObject', { a: 1, b: [{ c: 2, d: 3 }] }, [{ b: [{ c: 2 }] }], { b: [] }],
  ['toMatchObject', { a: undefined }, [{ a: undefined }], {}],
  ['toEqual', /a/, [/a/], /b/],
  ['toBeNull', null, [], undefined],
  ['toBeUndefined', undefined, [], null],
  ['toBeDefined', null, [], undefined],
  ['toContain', 'abc', ['b'], 'ac'],
  ['toContain', new Set([1]), [1], [2]],
  ['toContainEqual', [{ a: 1 }], [{ a: 1 }], [{ a: 2 }]],
  ['toHaveLength', [1, 2], [2], [1]],
  ['toHaveProperty', { a: { b: 1 } }, ['a.b'], { a: {} }],
  ['toHaveProperty', { a: 1 }, ['a', 1], { a: 2 }],
  ['toMatch', 'abc', [/b/g], 'ac'],
  ['toMatch', 'a.c', ['.'], 'ac'],
  ['toBeGreaterThan', 2, [1], 1],
  ['toBeGreaterThanOrEqual', 1, [1], 0],
  ['toBeLessThan', 0, [1], 1],
  ['toBeLessThanOrEqual', 1, [1], 2],
  ['toThrow', () => assert.fail(), [], () => {}],
]

for (const [name, match, args, mismatch] of CASES)
  test(`${name} ${args.map(String)}`, () => {
    expect(match)[name](...args)
    expect(mismatch).not[name](...args)
    assert.throws(() => expect(mismatch)[name](...args), assert.AssertionError)
    assert.throws(() => expect(match).not[name](...args), assert.AssertionError)
  })

test('what a matcher cannot judge fails under .not too, and a message leads a failure', () => {
  assert.throws(() => expect(undefined).not.toContain('a'), assert.AssertionError)
  assert.throws(() => expect(undefined).not.toMatch('a'), assert.AssertionError)
  assert.throws(() => expect(() => {}).not.toThrow('a'), assert.AssertionError)
  assert.throws(() => expect(1, 'the count').toBe(2), /^AssertionError.*the count: expected 1 toBe 2/)
})

test("h draws as the engine's JSX does", () => {
  const Tag = (props: object) => ({ tag: props })
  assert.deepStrictEqual(h('Box', null, false, null, undefined, true, [['a', 0]], ''), {
    type: 'Box',
    props: { children: ['a', '0', ''] },
  })
  assert.deepStrictEqual(h(Tag, { key: 'k' }, 'x'), { tag: { key: 'k', children: ['x'] } })
})

test('mock.clock resolves waits in the order due, each at its own time and run out before the next', async () => {
  const told: [string, number][] = []
  let $: any
  let clock: any
  const engine = createEngine(
    on => {
      on('session.start', async engineCalls => void ($ = engineCalls))
      clock = mock.clock(on, { now: 100 })
    },
    {},
  )
  await engine.call('session.start', {})
  const tell = async (what: string) => told.push([what, await $.clock.now()])
  $.clock.after(30, () => void tell('late'))
  $.clock.after(10, () => {
    void tell('early')
    $.clock.after(10, () => void tell('started on the way'))
  })
  $.clock.after(31, () => void tell('past the end'))
  await clock.advance(30)
  assert.deepEqual(told, [
    ['early', 110],
    ['started on the way', 120],
    ['late', 130],
  ])
  assert.equal(clock.now(), 130)
})

test("a test's copy of the game shares no module with another", async () => {
  const loaded: string[] = []
  const hooks = registerHooks({
    load(url, context, next) {
      if (url.includes('/src/game/')) loaded.push(url)
      return next(url, context)
    },
  })
  for (const n of [901, 902]) await import(`../../src/game/register.ts?test=${n}`)
  hooks.deregister()
  const of = (n: number) => loaded.filter(url => url.endsWith(`.ts?test=${n}`)).length
  assert.ok(of(901) > 30, `only ${of(901)} modules of its own`)
  assert.equal(of(902), of(901))
  assert.equal(loaded.length, 2 * of(901))
})

gameTest('find refuses a field it does not know', async ($, on) => {
  on('ui.render', async () => ({ type: 'Text', children: ['engine'] }))
  const drawn = await $.ui.mount({ surface: 'terminal', component: 'Spinner', props: { word: 'Baking' } })
  assert.equal((await drawn.find({ type: 'Text' })).text, 'engine')
  await assert.rejects(drawn.find({ key: 'x' }), /find/)
})
