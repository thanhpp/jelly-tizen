import $L from '../../services/i18n.js'

// Built on first use so the labels come out translated.
let presets
const getAllPresets = () =>
  presets ||
  (presets = [
    { label: $L('Auto'), value: null },
    { label: $L('4K (60 Mbps)'), value: 60000000, minWidth: 3000, minHeight: 1600 },
    { label: $L('1080p (20 Mbps)'), value: 20000000, minWidth: 1400, minHeight: 900 },
    { label: $L('1080p (10 Mbps)'), value: 10000000, minWidth: 1400, minHeight: 900 },
    { label: $L('720p (8 Mbps)'), value: 8000000, minWidth: 1000, minHeight: 600 },
    { label: $L('720p (4 Mbps)'), value: 4000000, minWidth: 1000, minHeight: 600 },
    { label: $L('480p (2 Mbps)'), value: 2000000, minWidth: 640, minHeight: 400 },
    { label: $L('360p (1 Mbps)'), value: 1000000, minWidth: 0, minHeight: 0 },
  ])

export const getQualityPresets = (mediaSource, currentValue = null) => {
  const all = getAllPresets()
  if (!mediaSource) return all
  if (mediaSource.SupportsTranscoding === false) {
    return all.filter((p) => p.value === null || (currentValue != null && p.value === currentValue))
  }
  const video = (mediaSource.MediaStreams || []).find((st) => st && st.Type === 'Video')
  const srcWidth = Number(video && video.Width) || 0
  const srcHeight = Number(video && video.Height) || 0
  const srcBitrate = Number(mediaSource.Bitrate) || Number(video && video.BitRate) || 0
  const hasRes = srcWidth > 0 || srcHeight > 0
  return all.filter((p) => {
    if (p.value === null || p.value === currentValue) return true
    if (hasRes && !((p.minWidth === 0 && p.minHeight === 0) || srcWidth >= p.minWidth || srcHeight >= p.minHeight)) return false
    if (srcBitrate > 0 && p.value >= srcBitrate) return false
    return true
  })
}
