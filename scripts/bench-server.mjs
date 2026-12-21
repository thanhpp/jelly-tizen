import { createServer } from 'node:http'
import { existsSync, readFileSync } from 'node:fs'
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'

const PORT = Number(process.env.BENCH_PORT ?? 8787)
const HOST = process.env.BENCH_HOST || '0.0.0.0'
const OUT_DIR = resolve(process.env.BENCH_OUT_DIR || 'bench-out')
const SESSIONS_ENABLED = process.env.BENCH_SESSIONS === '1'
const ENV_FILE = resolve(import.meta.dirname, '..', '..', 'jellyfin-subs', '.env')
const MAX_BODY_BYTES = 64 * 1024
const SESSIONS_TIMEOUT_MS = 3000
const RUN_ID = /^[A-Za-z0-9_-]{1,64}$/
const STATUSES = new Set(['advancing', 'timeout'])
const DEFAULT_ITEM_ID = '05f5e84484a6fc42a96052f5464fb3de'
const ITEM_ID = process.env.BENCH_ITEM_ID || DEFAULT_ITEM_ID
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
}

const send = (res, code, body) => {
  res.writeHead(code, { ...CORS, 'Content-Type': 'application/json' })
  res.end(JSON.stringify(body))
}

const readBody = (req) =>
  new Promise((resolveBody, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > MAX_BODY_BYTES) {
        reject(Object.assign(new Error('payload too large'), { code: 413 }))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolveBody(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })

const telemetryError = (p) => {
  if (!p || typeof p !== 'object' || Array.isArray(p)) return 'payload must be an object'
  if (typeof p.runId !== 'string' || !RUN_ID.test(p.runId)) return 'runId must match [A-Za-z0-9_-]{1,64}'
  if (!STATUSES.has(p.status)) return 'status must be advancing or timeout'
  if (!Number.isFinite(p.metricMs) || p.metricMs <= 0) return 'metricMs must be a finite number above 0'
  if (!Number.isFinite(p.startedAt)) return 'startedAt must be a finite number'
  if (p.status === 'advancing' && (!Number.isFinite(p.confirmedAt) || p.confirmedAt < p.startedAt)) {
    return 'confirmedAt must be a finite number not below startedAt'
  }
  if (p.status === 'timeout' && p.confirmedAt !== null) return 'confirmedAt must be null for timeout'
  return null
}

const readEnvFile = (file) => {
  const wanted = new Set(['JELLYFIN_URL', 'JELLYFIN_USER', 'JELLYFIN_PASSWORD', 'JELLYFIN_TOKEN', 'JELLYFIN_API_KEY'])
  const values = {}
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*(?:export\s+)?([A-Z_]+)\s*=\s*(.*?)\s*$/)
    if (m && wanted.has(m[1])) values[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2')
  }
  return values
}

const readJellyfinEnv = () => {
  const fromEnv = Object.fromEntries(Object.entries(process.env).filter(([k]) => k.startsWith('JELLYFIN_')))
  return existsSync(ENV_FILE) ? { ...readEnvFile(ENV_FILE), ...fromEnv } : fromEnv
}

const jellyfinAccess = () => {
  const values = readJellyfinEnv()
  const token = values.JELLYFIN_TOKEN || values.JELLYFIN_API_KEY
  if (!values.JELLYFIN_URL || !token) return null
  return { url: values.JELLYFIN_URL.replace(/\/+$/, ''), token }
}

const benchConfig = () => {
  const values = readJellyfinEnv()
  const runId = `bench-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  return {
    ok: true,
    runId,
    serverUrl: (values.JELLYFIN_URL || '').replace(/\/+$/, ''),
    username: values.JELLYFIN_USER || '',
    password: values.JELLYFIN_PASSWORD || '',
    itemId: ITEM_ID,
  }
}

const pickStream = (s) => ({
  type: s.Type,
  codec: s.Codec,
  profile: s.Profile,
  bitDepth: s.BitDepth,
  videoRangeType: s.VideoRangeType,
  channels: s.Channels,
  isDefault: s.IsDefault,
})

const pickSession = (s) => ({
  playMethod: s.PlayState?.PlayMethod,
  container: s.NowPlayingItem?.Container,
  streams: (s.NowPlayingItem?.MediaStreams ?? []).map(pickStream),
  transcoding: s.TranscodingInfo && {
    container: s.TranscodingInfo.Container,
    videoCodec: s.TranscodingInfo.VideoCodec,
    audioCodec: s.TranscodingInfo.AudioCodec,
    isVideoDirect: s.TranscodingInfo.IsVideoDirect,
    isAudioDirect: s.TranscodingInfo.IsAudioDirect,
    transcodeReasons: s.TranscodingInfo.TranscodeReasons ?? [],
  },
})

const snapshotSessions = async () => {
  if (!SESSIONS_ENABLED) return undefined
  const access = jellyfinAccess()
  if (!access) return { error: 'credentials missing' }
  try {
    const res = await fetch(`${access.url}/Sessions`, {
      headers: { 'X-Emby-Token': access.token },
      signal: AbortSignal.timeout(SESSIONS_TIMEOUT_MS),
    })
    if (!res.ok) return { error: `http ${res.status}` }
    const sessions = await res.json()
    return { playing: sessions.filter((s) => s.NowPlayingItem).map(pickSession) }
  } catch {
    return { error: 'request failed' }
  }
}

const handleTelemetry = async (req, res) => {
  let payload
  try {
    payload = JSON.parse(await readBody(req))
  } catch (err) {
    return send(res, err.code === 413 ? 413 : 400, { ok: false, error: err.code === 413 ? err.message : 'invalid JSON' })
  }
  const problem = telemetryError(payload)
  if (problem) return send(res, 400, { ok: false, error: problem })
  const record = {
    runId: payload.runId,
    status: payload.status,
    metricMs: payload.metricMs,
    startedAt: payload.startedAt,
    confirmedAt: payload.confirmedAt,
    meta: payload.meta && typeof payload.meta === 'object' ? payload.meta : undefined,
    receivedAt: new Date().toISOString(),
    jellyfinSession: await snapshotSessions(),
  }
  await mkdir(OUT_DIR, { recursive: true })
  try {
    await writeFile(join(OUT_DIR, `run-${record.runId}.json`), JSON.stringify(record, null, 2), { flag: 'wx' })
  } catch (err) {
    if (err.code === 'EEXIST') return send(res, 409, { ok: false, error: 'runId already recorded' })
    throw err
  }
  send(res, 200, { ok: true, runId: record.runId })
}

const median = (values) => {
  if (!values.length) return null
  const sorted = [...values].sort((a, b) => a - b)
  const mid = sorted.length >> 1
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

const summarize = async () => {
  const files = existsSync(OUT_DIR) ? (await readdir(OUT_DIR)).filter((f) => /^run-.+\.json$/.test(f)) : []
  const runs = []
  let unreadable = 0
  for (const file of files) {
    try {
      const run = JSON.parse(await readFile(join(OUT_DIR, file), 'utf8'))
      runs.push({ runId: run.runId, status: run.status, metricMs: run.metricMs })
    } catch {
      unreadable++
    }
  }
  const valid = runs.filter((r) => r.status === 'advancing')
  return {
    total: runs.length + unreadable,
    valid: valid.length,
    failed: runs.length - valid.length + unreadable,
    medianMs: median(valid.map((r) => r.metricMs)),
    runs,
  }
}

const summaryLine = ({ total, valid, failed, medianMs }) => `runs=${total} valid=${valid} failed=${failed} medianMs=${medianMs}`

const server = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://bench').pathname
  try {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, CORS)
      return res.end()
    }
    if (req.method === 'POST' && (path === '/telemetry' || path === '/')) return await handleTelemetry(req, res)
    if (req.method === 'GET' && path === '/bench-config') return send(res, 200, benchConfig())
    if (req.method === 'GET' && path === '/summary') return send(res, 200, await summarize())
    send(res, 404, { ok: false, error: 'not found' })
  } catch {
    if (!res.headersSent) send(res, 500, { ok: false, error: 'internal error' })
  }
})

process.on('SIGINT', async () => {
  console.log(summaryLine(await summarize()))
  process.exit(0)
})

server.listen(PORT, HOST, () => {
  const { port } = server.address()
  console.log(`bench-server listening on ${HOST}:${port} out=${OUT_DIR} sessions=${SESSIONS_ENABLED ? 'on' : 'off'}`)
})
