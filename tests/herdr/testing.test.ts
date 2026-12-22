import assert from 'node:assert'
import { test } from 'node:test'

import { h } from 'claude-code'
import { expect } from 'claude-code/testing'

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
