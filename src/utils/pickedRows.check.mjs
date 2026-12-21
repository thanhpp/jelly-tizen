// Self-check for how found rows join the saved picked rows: node src/utils/pickedRows.check.mjs
import assert from 'node:assert/strict'
import { makePickedRow, mergeFoundRows } from './pickedRows.js'

const SERVER = 'https://jf.example.com'
const row = (itemId, enabled, name = 'Old name') => makePickedRow({ source: 'collections', serverUrl: SERVER, itemId, name }, enabled, 0)
const found = (itemId, name = 'Marvel') => makePickedRow({ source: 'collections', serverUrl: SERVER, itemId, name }, false, 0)
const ids = (rows) => rows.map((r) => r.id)

// A saved row takes the current name and stays switched on, and nothing is added for it.
{
  const saved = [row('a', true)]
  const out = mergeFoundRows(saved, [found('a')])
  assert.deepEqual(ids(out.rows), ids(saved))
  assert.equal(out.rows[0].name, 'Marvel')
  assert.equal(out.rows[0].enabled, true)
  assert.equal(out.added.length, 0)
  assert.equal(out.changed, true)
}

// Gone from the list: the saved row is dropped, and what's new comes back switched off.
{
  const out = mergeFoundRows([row('gone', true)], [found('a')])
  assert.deepEqual(ids(out.rows), [])
  assert.deepEqual(ids(out.added), [found('a').id])
}

// A list that came back empty leaves its rows alone.
{
  const saved = [row('a', true), row('b', true)]
  const out = mergeFoundRows(saved, [])
  assert.deepEqual(out.rows, saved)
  assert.equal(out.changed, false)
}

// An item listed twice is added once.
{
  const out = mergeFoundRows([], [found('s1'), found('s1')])
  assert.deepEqual(ids(out.added), [found('s1').id])
}

console.log('pickedRows ok')
