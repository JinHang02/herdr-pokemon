import assert from 'node:assert/strict'
import { test } from 'node:test'

import { namedKind } from '../../src/game/lookup'

// The windows ask as they are drawn, the first time too, and Herdr stops a drawing after 50 ms.
test('the first look for a species by its name spells out none of the 1,300 others', () => {
  const { normalize } = String.prototype
  let spelled = 0
  String.prototype.normalize = function (...form) {
    spelled++
    return normalize.apply(this, form as [])
  }
  try {
    assert.equal(namedKind(''), null)
    assert.deepEqual(namedKind('alolan raichu'), { dex: 25, species: 'raichu', form: 'alola' })
    assert.equal(namedKind('nidoran f')?.species, 'nidoran-f')
    assert.equal(namedKind('alo'), null)
    assert.ok(spelled < 20, `${spelled} names spelled out`)
  } finally {
    String.prototype.normalize = normalize
  }
})
