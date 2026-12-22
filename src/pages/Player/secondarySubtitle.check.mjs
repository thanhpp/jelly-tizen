// Compare the indexed secondary track with its original inclusive, full-list scan.
import assert from 'node:assert/strict'
import { register } from 'node:module'

register('data:text/javascript,' + encodeURIComponent(`export async function resolve(spec, ctx, next) {
  if (spec.startsWith('.') && !/\\.m?js$/.test(spec)) return next(spec + '.js', ctx)
  return next(spec, ctx)
}`))
const { createSecondaryCueText } = await import('./secondarySubtitle.js')
const scan = (events, ticks, delay = 0) => {
  const lookup = ticks - delay * 10000000
  const lines = []
  events.forEach((event) => {
    if (lookup >= event.StartPositionTicks && lookup <= event.EndPositionTicks) lines.push(event.Text)
  })
  return lines.length ? lines.join('\n') : null
}
const cueText = createSecondaryCueText()
const edge = [
  { StartPositionTicks: 20, EndPositionTicks: 30, Text: 'later' },
  { StartPositionTicks: 0, EndPositionTicks: 100, Text: '' },
  { StartPositionTicks: 10, EndPositionTicks: 20, Text: 'middle' },
  { StartPositionTicks: 20, EndPositionTicks: 20, Text: '' },
  { StartPositionTicks: 200, EndPositionTicks: 210, Text: 'after gap' },
]
for (const t of [-1, 0, 10, 20, 21, 30, 31, 100, 101, 200, 210, 211, 20, NaN, 20]) {
  assert.equal(cueText(edge, t), scan(edge, t), `edge at ${t}`)
}
assert.equal(cueText(edge, 20), 'later\n\nmiddle\n', 'empty overlapping lines preserve list order')
assert.equal(cueText(edge, 20 + 10000000, 1), scan(edge, 20 + 10000000, 1))

let seed = 12345
const rand = (n) => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) % n)
for (let round = 0; round < 120; round++) {
  const events = Array.from({ length: 30 + rand(80) }, (_, i) => {
    const start = rand(500)
    return { StartPositionTicks: start, EndPositionTicks: start + rand(100), Text: rand(5) ? `line ${i}` : '' }
  })
  if (round % 2) events.sort((a, b) => a.StartPositionTicks - b.StartPositionTicks)
  let t = 0
  for (let step = 0; step < 300; step++) {
    t += rand(5) === 0 ? -rand(200) : rand(30)
    const delay = (rand(5) - 2) / 10000000
    assert.equal(cueText(events, t, delay), scan(events, t, delay), `round ${round}, step ${step}`)
  }
}
assert.equal(cueText([], 10), null)
assert.equal(cueText(edge, 20), scan(edge, 20), 'switching back to a track rebuilds its index')
console.log('secondarySubtitle ok')
