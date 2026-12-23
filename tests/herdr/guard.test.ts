import assert from 'node:assert/strict'
import { test } from 'node:test'

import before from './guard.json' with { type: 'json' }
import { answers, items, ledgers, saves, screens } from './guard'

// As JSON holds it: without what is undefined.
const plain = (v: unknown) => JSON.parse(JSON.stringify(v))

test("the Mart's stock is as it always was", () => {
  assert.deepEqual(plain(items()), before.items)
})

test('a save of any age, and what its sessions earned, loads as it always did', () => {
  assert.deepEqual(plain(saves()), before.saves)
  assert.deepEqual(plain(ledgers()), before.ledgers)
})

test('each command, asked the lines in guard.ts, answers, offers and saves what it always did', async () => {
  assert.deepEqual(plain(await answers()), before.answers)
})

test('every screen is, cell by cell, as it always was', async () => {
  assert.deepEqual(plain(await screens()), before.screens)
})
