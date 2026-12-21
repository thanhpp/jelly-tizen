// Self-check for auth.js's single Jellyfin session with the server API and storage stubbed:
//   node --conditions=browser src/state/auth.check.mjs
// Password login and Quick Connect save the endpoint and the session. A restart restores them. A refused
// token returns to sign-in and keeps the endpoint. Sign out clears the credentials, and that stays cleared.
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const src = join(dirname(fileURLToPath(import.meta.url)), '..')
const noop = (names) => names.map((n) => `export const ${n} = () => {}`).join('\n')
const STUBS = {
  'services/storage.js': `const data = (globalThis.__storage = {})
    export const initStorage = async () => {}
    export const getFromStorage = async (k) => (k in data ? JSON.parse(data[k]) : null)
    export const saveToStorage = async (k, v) => { data[k] = JSON.stringify(v) }
    export const removeFromStorage = async (k) => { delete data[k] }`,
  'services/jellyfinApi.js': `const session = (globalThis.__session = { url: null, userId: null, token: null })
    export const logouts = (globalThis.__logouts = [])
    let unauthorized = () => {}
    export const onUnauthorized = (listener) => { unauthorized = listener }
    export const refuseToken = () => unauthorized()
    export const setServer = (u) => { session.url = u }
    export const setAuth = (id, token) => { session.userId = id; session.token = token }
    export const getUserId = () => session.userId
    export const reportCapabilities = () => {}
    export const initDeviceId = async () => {}
    export const api = {
      authenticateByName: async (name, password) => ({ User: { Id: 'u1', Name: name }, AccessToken: 'tok-' + password }),
      authenticateQuickConnect: async (secret) => ({ User: { Id: 'u1', Name: 'quick' }, AccessToken: 'qc-' + secret }),
      getUserConfiguration: async () => {
        if (globalThis.__refuse) { const e = new Error('API Error: 401'); e.status = 401; throw e }
        if (globalThis.__offline) throw new Error('offline')
        return { Id: session.userId, Name: 'user ' + session.userId }
      },
      logout: async () => { logouts.push(session.token) },
    }`,
  'services/i18n.js': `export default (s) => s`,
  'services/animeMarkersApi.js': noop(['clearAnimeMarkerCache']),
  'services/posterBadgesApi.js': noop(['clearPosterBadges']),
  'services/libraryScope.js': noop(['resetLibraryScope']),
  'services/blockedContentGate.js': noop(['resetBlockedContentGate']),
  'services/itemMembershipService.js': noop(['clearMembershipCache']),
  'services/serverSocket.js': noop(['connect', 'disconnect', 'onMessage']) + '\nexport const onConnectionChange = () => () => {}',
  'services/userDataSync.js': noop(['bindTo', 'reset']),
  'services/remoteControl.js': noop(['bindTo', 'reset']) + '\nexport const runPlayerCommand = async () => {}',
  'utils/signInPin.js': noop(['noteProvedSignIn']),
  'state/settingsSync.js': 'export const flushSettingsPush = async () => {}',
  'state/store.js': `const s = (globalThis.__store = {}); export const getStore = () => s`,
  'state/audioPlayer.js': `export const audio = { active: false }\nexport const stop = () => {}`,
  'state/shell/access.js': noop(['stopAccess']),
  'state/serverEvents.js': noop(['stopServerEvents']),
  'state/serverThemes.js': 'export const hydrateServerThemes = async (url) => { globalThis.__hydrated = url }',
  'app/router.js': `export const router = { to: (path) => (globalThis.__routed = path) }`,
}

registerHooks({
  resolve(spec, ctx, next) {
    if ((spec.startsWith('.') || spec.startsWith('file:')) && !/\.(m?js|json)$/.test(spec)) spec += '.js'
    return next(spec, ctx)
  },
  load(url, ctx, next) {
    const rel = url.startsWith('file:') ? fileURLToPath(url).slice(src.length + 1) : ''
    if (STUBS[rel]) return { format: 'module', shortCircuit: true, source: STUBS[rel] }
    return next(url, ctx)
  },
})
const auth = await import('./auth.js')
const { refuseToken } = await import('../services/jellyfinApi.js')

const SERVER = 'http://jf.test'
const saved = () => JSON.parse(globalThis.__storage.auth || 'null')
// A restart keeps storage and forgets everything held in memory.
const restart = () => {
  Object.assign(globalThis.__session, { url: null, userId: null, token: null })
  for (const k of Object.keys(globalThis.__store)) delete globalThis.__store[k]
  globalThis.__routed = null
  globalThis.__offline = false
  globalThis.__refuse = false
}
const wipe = () => {
  for (const k of Object.keys(globalThis.__storage)) delete globalThis.__storage[k]
  restart()
}

let failures = 0
const test = async (name, fn) => {
  wipe()
  try {
    await fn()
    console.log(`ok   ${name}`)
  } catch (e) {
    failures++
    console.log(`FAIL ${name}\n  ${e.message}`)
  }
}

await test('Password login saves the endpoint and the session', async () => {
  await auth.login(SERVER, 'ann', 'pw', { serverName: 'Home' })
  assert.deepEqual(saved(), { serverUrl: SERVER, serverName: 'Home', userId: 'u1', token: 'tok-pw', user: { Id: 'u1', Name: 'ann' } })
  assert.equal(globalThis.__store.authenticated, true)
  assert.equal(globalThis.__session.token, 'tok-pw')
})

await test('Quick Connect saves the endpoint and the session', async () => {
  await auth.completeQuickConnect(SERVER, 'secret', { serverName: 'Home' })
  assert.equal(saved().serverUrl, SERVER)
  assert.equal(saved().token, 'qc-secret')
  assert.equal(globalThis.__store.authenticated, true)
})

await test('A restart restores the saved endpoint and session', async () => {
  await auth.login(SERVER, 'ann', 'pw')
  restart()
  assert.equal(await auth.restore(), true)
  assert.equal(globalThis.__session.url, SERVER)
  assert.equal(globalThis.__session.token, 'tok-pw')
  assert.equal(globalThis.__store.authenticated, true)
})

await test('A restart with auto login off keeps the endpoint and starts at sign-in', async () => {
  await auth.login(SERVER, 'ann', 'pw')
  globalThis.__storage.settings = JSON.stringify({ autoLogin: false })
  restart()
  assert.equal(await auth.restore(), false)
  assert.equal(globalThis.__session.url, SERVER)
  assert.equal(globalThis.__store.authenticated, undefined)
  assert.equal(saved().token, 'tok-pw')
})

await test('A refused token at restart returns to sign-in and keeps the endpoint', async () => {
  await auth.login(SERVER, 'ann', 'pw', { serverName: 'Home' })
  restart()
  globalThis.__refuse = true
  assert.equal(await auth.restore(), false)
  assert.deepEqual(saved(), { serverUrl: SERVER, serverName: 'Home' })
  assert.equal(globalThis.__session.token, null)
  assert.equal(await auth.savedServerUrl(), SERVER)
})

await test('A server that cannot be reached keeps the token for the next start', async () => {
  await auth.login(SERVER, 'ann', 'pw')
  restart()
  globalThis.__offline = true
  assert.equal(await auth.restore(), false)
  assert.equal(saved().token, 'tok-pw')
})

await test('A token refused while signed in goes to the login page and keeps the endpoint', async () => {
  await auth.login(SERVER, 'ann', 'pw', { serverName: 'Home' })
  refuseToken()
  await new Promise((resolve) => setTimeout(resolve, 0))
  assert.equal(globalThis.__routed, '/login')
  assert.deepEqual(saved(), { serverUrl: SERVER, serverName: 'Home' })
  assert.equal(globalThis.__store.authenticated, false)
})

await test('Sign out ends the login, clears the credentials and stays cleared after a restart', async () => {
  await auth.login(SERVER, 'ann', 'pw', { serverName: 'Home' })
  await auth.logout()
  assert.deepEqual(globalThis.__logouts, ['tok-pw'])
  assert.deepEqual(saved(), { serverUrl: SERVER, serverName: 'Home' })
  assert.equal(globalThis.__store.authenticated, false)
  restart()
  assert.equal(await auth.restore(), false)
  assert.equal(globalThis.__session.url, SERVER)
  assert.equal(globalThis.__session.token, null)
})

console.log(failures ? `\n${failures} failed` : '\nall passed')
process.exit(failures ? 1 : 0)
