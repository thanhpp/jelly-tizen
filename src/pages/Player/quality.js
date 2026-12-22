import $L from '../../services/i18n.js'

export const resolutionName = (width, height) => {
  if (width >= 3200 || height >= 1800) return '4K'
  if (width >= 1600 || height >= 900) return '1080p'
  if (width >= 1200 || height >= 700) return '720p'
  return 'SD'
}

// Built on first use so the labels come out translated.
let presets
const getCappedPresets = () =>
  presets ||
  (presets = [
    { label: $L('4K (60 Mbps)'), value: 60000000, minWidth: 3000, minHeight: 1600 },
    { label: $L('4K (40 Mbps)'), value: 40000000, minWidth: 3000, minHeight: 1600 },
    { label: $L('1080p (20 Mbps)'), value: 20000000, minWidth: 1400, minHeight: 900 },
    { label: $L('1080p (15 Mbps)'), value: 15000000, minWidth: 1400, minHeight: 900 },
    { label: $L('1080p (10 Mbps)'), value: 10000000, minWidth: 1400, minHeight: 900 },
    { label: $L('1080p (8 Mbps)'), value: 8000000, minWidth: 1400, minHeight: 900 },
    { label: $L('1080p (6 Mbps)'), value: 6000000, minWidth: 1400, minHeight: 900 },
    { label: $L('720p (4 Mbps)'), value: 4000000, minWidth: 1000, minHeight: 600 },
    { label: $L('720p (3 Mbps)'), value: 3000000, minWidth: 1000, minHeight: 600 },
    { label: $L('480p (2 Mbps)'), value: 2000000, minWidth: 640, minHeight: 400 },
    { label: $L('360p (1 Mbps)'), value: 1000000, minWidth: 0, minHeight: 0 },
  ])

const bitrateText = (bitrate) => {
  if (bitrate >= 10000000) return `${Math.round(bitrate / 1000000)} Mbps`
  if (bitrate >= 1000000) return `${(bitrate / 1000000).toFixed(1)} Mbps`
  return `${Math.round(bitrate / 1000)} Kbps`
}

const autoPreset = (width, height, bitrate) => {
  const parts = []
  if (width > 0 || height > 0) parts.push(resolutionName(width, height))
  if (bitrate > 0) parts.push(bitrateText(bitrate))
  return { label: parts.length ? `${$L('Auto')} (${parts.join(' · ')})` : $L('Auto'), value: null }
}

// Codecs that need a higher H.264 bitrate for the same picture, up to 20 Mbps sources.
const EFFICIENT_CODECS = ['hevc', 'h265', 'av1', 'vp9']

const referenceBitrate = (bitrate, codec) =>
  bitrate <= 20000000 && EFFICIENT_CODECS.includes(String(codec || '').toLowerCase()) ? bitrate * 1.5 : bitrate

export const getQualityPresets = (mediaSource, currentValue = null) => {
  const capped = getCappedPresets()
  if (!mediaSource) return [autoPreset(0, 0, 0), ...capped]
  const video = (mediaSource.MediaStreams || []).find((st) => st && st.Type === 'Video')
  const srcWidth = Number(video && video.Width) || 0
  const srcHeight = Number(video && video.Height) || 0
  const srcBitrate = Number(mediaSource.Bitrate) || Number(video && video.BitRate) || 0
  const auto = autoPreset(srcWidth, srcHeight, srcBitrate)
  if (mediaSource.SupportsTranscoding === false) {
    return [auto, ...capped.filter((p) => p.value === currentValue)]
  }
  const hasRes = srcWidth > 0 || srcHeight > 0
  const fitsResolution = (p) =>
    !hasRes || (p.minWidth === 0 && p.minHeight === 0) || srcWidth >= p.minWidth || srcHeight >= p.minHeight
  const refBitrate = referenceBitrate(srcBitrate, video && video.Codec)
  const above = refBitrate > 0 ? capped.filter((p) => fitsResolution(p) && p.value > refBitrate).pop() : null
  const limit = above ? above.value : Infinity
  return [auto, ...capped.filter((p) => p.value === currentValue || (fitsResolution(p) && p.value <= limit))]
}
