// Self-check for playbackFallback.js: node src/pages/Player/playbackFallback.check.mjs
import assert from 'node:assert/strict'
import { errorMessage, errorStep } from './playbackFallback.js'

const web = (c) => errorStep({ tizen: false, playMethod: 'DirectPlay', hlsSupported: true, ...c }).step
const tz = (c) => errorStep({ tizen: true, playMethod: 'DirectPlay', ...c }).step

// Paused errors wait, except a start that timed out or one before the source opened.
assert.equal(web({ paused: true, readyState: 2 }), 'ignore')
assert.equal(web({ elementPaused: true, readyState: 2 }), 'ignore')
assert.equal(web({ elementPaused: true, readyState: 2, isLive: true }), 'transcode', 'a channel that fails reads as paused')
assert.equal(web({ paused: true, readyState: 0 }), 'transcode')
assert.equal(web({ elementPaused: true, readyState: 2, startTimedOut: true }), 'transcode')
// Live recovery, the trailer skip and audio-only.
assert.equal(web({ liveEngaged: true }), 'recover')
assert.equal(web({ skipTo: 'feature' }), 'skip')
assert.deepEqual(errorStep({ tizen: false, audioOnly: true, playMethod: 'DirectPlay' }), { step: 'fail', message: 'Audio playback failed for this track on this device.' })
// Tiers: direct to transcode, then hls.js H.264 (tier 2), one retry (tier 3), then the code's message.
assert.deepEqual(errorStep({ tizen: false, code: 3, playMethod: 'DirectStream' }), {
  step: 'transcode',
  message: 'Transcoding failed. The server may not support this format.',
  plain: 'The video format is not supported by this TV.',
})
assert.equal(web({ triedTranscode: true }), 'fail', 'a direct stream that already tried')
const t2 = errorStep({ tizen: false, playMethod: 'Transcode', hlsSupported: true, code: 4 })
assert.equal(t2.step, 'h264')
assert.equal(t2.tier2, true)
assert.equal(t2.message, 'H.264 transcoding fallback failed.')
const t3 = errorStep({ tizen: false, playMethod: 'Transcode', hlsSupported: true, forceHlsJs: true, hlsRetries: 0 })
assert.equal(t3.step, 'h264')
assert.equal(t3.tier2, false)
assert.equal(t3.message, 'Transcoding failed after retry. Try restarting the app.')
assert.equal(web({ playMethod: 'Transcode', forceHlsJs: true, hlsRetries: 1 }), 'fail')
assert.equal(web({ playMethod: 'Transcode', hlsSupported: false }), 'fail')
assert.equal(errorMessage(1), 'Playback was aborted.')
assert.equal(errorMessage(2), 'A network error occurred. Check your connection.')
assert.equal(errorMessage(9), 'An unknown playback error occurred.')
assert.equal(errorMessage(null), 'Playback failed.')

// Tizen: a stream that ran reopens once, then the transcode, then the one message.
assert.equal(tz({ played: true, type: 'PLAYER_ERROR_NOT_SUPPORTED_FILE' }), 'reopen')
assert.equal(tz({ played: true, paused: true }), 'reopen')
assert.equal(tz({ liveEngaged: true }), 'recover')
assert.equal(tz({ skipTo: 'x' }), 'skip')
assert.equal(tz({ played: true, reopened: true }), 'transcode')
assert.equal(tz({ played: false }), 'transcode')
assert.equal(tz({ triedTranscode: true }), 'fail')
assert.equal(tz({ playMethod: 'Transcode', played: true }), 'fail')
assert.equal(errorStep({ tizen: true, playMethod: 'Transcode' }).message, 'Playback failed. The file format may not be supported.')
// A stalled direct stream skips the reopen.
assert.equal(tz({ stalled: true, played: true }), 'transcode')
assert.equal(tz({ stalled: true, played: true, triedTranscode: true }), 'reopen')
