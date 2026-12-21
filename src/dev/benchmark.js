const DEFAULT_TIMEOUT_MS = 30000
const DEFAULT_SOAK_MS = 7000
const POST_TIMEOUT_MS = 10000
const MIN_SOAK_ADVANCE_MS = 4000

const config = { endpoint: null, timeoutMs: DEFAULT_TIMEOUT_MS, runId: null, itemId: null }
let run = null
let autoRunStarted = false
let pendingErrors = []

const defineEndpoint = () => (typeof __JELLY_BENCH_ENDPOINT__ !== 'undefined' ? __JELLY_BENCH_ENDPOINT__ : null)

const queryEndpoint = () => {
  try {
    return new URLSearchParams(globalThis.location?.search ?? '').get('benchEndpoint')
  } catch {
    return null
  }
}

const resolveEndpoint = () => config.endpoint || globalThis.__JELLY_BENCH_ENDPOINT__ || defineEndpoint() || queryEndpoint()

const baseEndpoint = (endpoint) => String(endpoint || '').replace(/\/+$/, '').replace(/\/telemetry$/, '')

const newRunId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`

const normalizeError = (err) => {
  if (err && typeof err === 'object') {
    return {
      code: err.code ?? null,
      type: err.type != null ? String(err.type) : null,
      message: err.message != null ? String(err.message) : String(err),
    }
  }
  return { code: null, type: null, message: String(err) }
}

const postTelemetry = async (endpoint, payload) => {
  const res = await fetch(`${baseEndpoint(endpoint)}/telemetry`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(POST_TIMEOUT_MS),
  })
  const body = await res.json().catch(() => null)
  return res.status === 200 && body?.ok === true && body.runId === payload.runId
}

const exitApplication = () => {
  try {
    window.tizen.application.getCurrentApplication().exit()
    return true
  } catch {
    return false
  }
}

const buildSoakMeta = (current) => {
  const s = current.soak
  if (!s) return {}
  const soakMs = Math.round((performance.now() - s.soakStartTs) * 100) / 100
  const advancedMs = Math.max(0, s.endPositionMs - s.startPositionMs)
  const sustainedOk = advancedMs >= MIN_SOAK_ADVANCE_MS && current.errors.length === 0 && s.stalls === 0
  return {
    soakMs,
    startPositionMs: s.startPositionMs,
    endPositionMs: s.endPositionMs,
    advancedMs,
    playheadTicks: s.playheadTicks,
    rebuffers: s.rebuffers,
    stalls: s.stalls,
    sustainedOk,
  }
}

const finish = async (current, status, confirmedAt) => {
  const endpoint = resolveEndpoint()
  const soakMeta = buildSoakMeta(current)
  const baseMeta = { ...current.meta, ...soakMeta }
  const meta = current.errors.length ? { ...baseMeta, errors: current.errors } : baseMeta
  const payload = {
    runId: current.runId,
    status,
    metricMs: (confirmedAt ?? performance.now()) - current.startedAt,
    startedAt: current.startedAt,
    confirmedAt,
    meta,
  }
  let acked = false
  if (endpoint) {
    try {
      acked = await postTelemetry(endpoint, payload)
    } catch {
      acked = false
    }
  }
  console.log(`[bench] run=${payload.runId} status=${status} metricMs=${payload.metricMs.toFixed(1)} acked=${acked}`)
  if (!acked) return { ...payload, acked, exited: false }
  const exited = exitApplication()
  if (!exited) console.error('[bench] tizen application exit unavailable')
  return { ...payload, acked, exited }
}

export const configureBenchmark = (options = {}) => {
  if (options.endpoint) config.endpoint = options.endpoint
  if (Number.isFinite(options.timeoutMs) && options.timeoutMs > 0) config.timeoutMs = options.timeoutMs
}

export const recordPlaybackError = (err) => {
  const entry = normalizeError(err)
  if (run && !run.settled) run.errors.push(entry)
  else if (!run) pendingErrors.push(entry)
}

export const recordPlaybackTick = (positionMs) => {
  if (!run || run.settled || !run.soak) return
  if (Number.isFinite(positionMs)) run.soak.endPositionMs = positionMs
  run.soak.playheadTicks += 1
}

export const recordPlaybackRebuffer = () => {
  if (!run || run.settled || !run.soak) return
  run.soak.rebuffers += 1
}

export const recordPlaybackStall = () => {
  if (!run || run.settled || !run.soak) return
  run.soak.stalls += 1
}

export const markPlaybackStart = (meta = {}) => {
  if (run) return run.runId
  const runId = config.runId || newRunId()
  const itemMeta = config.itemId ? { itemId: config.itemId } : {}
  config.runId = null
  const current = {
    runId,
    startedAt: performance.now(),
    meta: { ...itemMeta, ...meta },
    errors: pendingErrors,
    settled: false,
    result: null,
    soak: null,
    soakTimer: null,
  }
  pendingErrors = []
  current.timer = setTimeout(() => settle(current, 'timeout', null), config.timeoutMs)
  run = current
  return current.runId
}

export const markPlaybackAdvancing = (meta = {}) => {
  if (!run || run.settled || run.soak) return null
  const current = run
  const confirmedAt = performance.now()
  clearTimeout(current.timer)
  current.meta = { ...current.meta, ...meta }
  const startPositionMs = Number.isFinite(meta?.positionMs) ? meta.positionMs : 0
  current.soak = {
    soakStartTs: confirmedAt,
    startPositionMs,
    endPositionMs: startPositionMs,
    playheadTicks: 1,
    rebuffers: 0,
    stalls: 0,
  }
  current.soakTimer = setTimeout(() => settle(current, 'advancing', confirmedAt), DEFAULT_SOAK_MS)
  return current.runId
}

export const startBenchmarkAutoRun = async ({ login }) => {
  if (autoRunStarted) return null
  autoRunStarted = true
  const endpoint = resolveEndpoint()
  if (!endpoint) {
    console.error('[bench] missing benchmark endpoint')
    return null
  }
  const res = await fetch(`${baseEndpoint(endpoint)}/bench-config`, {
    signal: AbortSignal.timeout(POST_TIMEOUT_MS),
  })
  if (!res.ok) throw new Error(`bench-config HTTP ${res.status}`)
  const body = await res.json()
  if (!body?.ok || !body.runId || !body.serverUrl || !body.username || !body.itemId) {
    throw new Error('invalid bench-config response')
  }
  config.runId = body.runId
  config.itemId = body.itemId
  await login(body.serverUrl, body.username, body.password || '')
  window.location.hash = `#/player/${encodeURIComponent(body.itemId)}`
  return body
}

const settle = (current, status, confirmedAt) => {
  if (current.settled) return current.result
  current.settled = true
  clearTimeout(current.timer)
  clearTimeout(current.soakTimer)
  current.result = finish(current, status, confirmedAt)
  return current.result
}
