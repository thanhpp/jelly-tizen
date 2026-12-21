import assert from 'node:assert/strict'
import { getQualityPresets } from './quality.js'

const values = (list) => list.map((p) => p.value)
const all = [null, 60000000, 20000000, 10000000, 8000000, 4000000, 2000000, 1000000]

const motherTucker = {
  Bitrate: 8749250,
  SupportsTranscoding: true,
  MediaStreams: [{ Type: 'Video', Width: 1920, Height: 1080, BitRate: 8500000 }],
}
assert.deepEqual(values(getQualityPresets(motherTucker)), [null, 8000000, 4000000, 2000000, 1000000])

const ultrawide4k = {
  Bitrate: 45000000,
  SupportsTranscoding: true,
  MediaStreams: [{ Type: 'Video', Width: 3840, Height: 1600 }],
}
assert.deepEqual(values(getQualityPresets(ultrawide4k)), [null, 20000000, 10000000, 8000000, 4000000, 2000000, 1000000])

const highBitrate4k = {
  Bitrate: 70000000,
  SupportsTranscoding: true,
  MediaStreams: [{ Type: 'Video', Width: 3840, Height: 2160 }],
}
assert.deepEqual(values(getQualityPresets(highBitrate4k)), all)

const noTranscode = {
  Bitrate: 70000000,
  SupportsTranscoding: false,
  MediaStreams: [{ Type: 'Video', Width: 3840, Height: 2160 }],
}
assert.deepEqual(values(getQualityPresets(noTranscode)), [null])
assert.deepEqual(values(getQualityPresets(noTranscode, 10000000)), [null, 10000000])

assert.deepEqual(values(getQualityPresets(motherTucker, 20000000)), [null, 20000000, 8000000, 4000000, 2000000, 1000000])

assert.deepEqual(values(getQualityPresets()), all)
assert.deepEqual(values(getQualityPresets(null)), all)

console.log('quality ok')
