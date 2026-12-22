import assert from 'node:assert/strict'
import { getQualityPresets } from './quality.js'

const values = (list) => list.map((p) => p.value)
const all = [null, 60000000, 40000000, 20000000, 15000000, 10000000, 8000000, 6000000, 4000000, 3000000, 2000000, 1000000]

const motherTucker = {
  Bitrate: 8749250,
  SupportsTranscoding: true,
  MediaStreams: [{ Type: 'Video', Width: 1920, Height: 1080, BitRate: 8500000 }],
}
assert.deepEqual(values(getQualityPresets(motherTucker)), [null, 10000000, 8000000, 6000000, 4000000, 3000000, 2000000, 1000000])

const ultrawide4k = {
  Bitrate: 45000000,
  SupportsTranscoding: true,
  MediaStreams: [{ Type: 'Video', Width: 3840, Height: 1600 }],
}
assert.deepEqual(values(getQualityPresets(ultrawide4k)), all)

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

assert.deepEqual(values(getQualityPresets(motherTucker, 20000000)), [null, 20000000, 10000000, 8000000, 6000000, 4000000, 3000000, 2000000, 1000000])

assert.deepEqual(values(getQualityPresets()), all)
assert.deepEqual(values(getQualityPresets(null)), all)

const wonka = (Codec) => ({
  Bitrate: 6228699,
  SupportsTranscoding: true,
  MediaStreams: [{ Type: 'Video', Width: 1920, Height: 804, Codec }],
})
for (const codec of ['hevc', 'H265', 'av1', 'vp9']) {
  assert.deepEqual(values(getQualityPresets(wonka(codec))), [null, 10000000, 8000000, 6000000, 4000000, 3000000, 2000000, 1000000])
}
assert.deepEqual(values(getQualityPresets(wonka('h264'))), [null, 8000000, 6000000, 4000000, 3000000, 2000000, 1000000])

assert.equal(getQualityPresets(wonka('hevc'))[0].label, 'Auto (1080p · 6.2 Mbps)')
assert.equal(getQualityPresets()[0].label, 'Auto')

console.log('quality ok')
