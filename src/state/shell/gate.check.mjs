// Self-check for gate.js's PIN check, with the server's PIN answers stubbed:
//   node --conditions=browser src/state/shell/gate.check.mjs
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const src = join(dirname(fileURLToPath(import.meta.url)), '../..')
const noop = (names) => names.map((n) => `export const ${n} = async () => {}`).join('\n')
const STUBS = {
  'services/i18n.js': `export default (s) => s`,
  'services/jellyfinApi.js': `export const getApiKey = () => 'token'`,
  'services/serverPinApi.js': `export const PIN_VALID = 'valid', PIN_WRONG = 'wrong', PIN_LOCKED = 'locked', PIN_NONE = 'none', PIN_UNAVAILABLE = 'unavailable'
    export const getServerPinStatus = async () => globalThis.__status
    export const verifyServerPin = async () => globalThis.__verdict
    ${noop(['removeServerPin', 'removeServerPinFor', 'setServerPin'])}`,
  'utils/setupWizardGate.js': `export const shouldRun = async () => false
    export const deferThisLaunch = () => {}`,
  'state/settings.js': `const values = (globalThis.__settings = {})
    export const all = () => values
    export const update = (changes) => Object.assign(values, changes)`,
  'state/store.js': `const s = { authenticated: true, serverUrl: 'http://jf.test', userId: 'kid', user: { Id: 'kid', Policy: {} } }
    export const getStore = () => s`,
  'state/auth.js': noop(['leaveSession']),
  'state/session.js': noop(['afterSignIn', 'settingsRead']),
  'state/shell/shellState.js': `export const shellApp = () => null`,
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
const { enterApp, submitPin } = await import('./gate.js')

const settle = () => new Promise((r) => setImmediate(r))
// Where enterApp sends the viewer, for what the server says about the account's PIN (null: no answer) and
// whether this device already knows of one.
const enter = async (knownServerPin, status) => {
  globalThis.__status = status
  for (const k of Object.keys(globalThis.__settings)) delete globalThis.__settings[k]
  if (knownServerPin) globalThis.__settings.userPins = { kid: { enabled: true, hash: '', failed: 0, lockedUntil: 0, server: true } }
  const went = []
  await enterApp({ to: (path) => went.push(path) })
  await settle()
  return went[0]
}

let failures = 0
const test = async (name, fn) => {
  try {
    await fn()
    console.log('ok  ', name)
  } catch (e) {
    failures++
    console.log('FAIL', name, '\n', e)
  }
}

await test('A PIN the server holds asks for it', async () => {
  assert.equal(await enter(false, true), '/pin')
  assert.equal(globalThis.__settings.userPins.kid.server, true)
})

await test('A PIN known here still asks when the server does not answer', async () => {
  assert.equal(await enter(true, null), '/pin')
})

await test('A PIN the server cannot judge counts no wrong guess', async () => {
  assert.equal(await enter(true, null), '/pin')
  globalThis.__verdict = { result: 'unavailable' }
  assert.equal(await submitPin('1234'), 'Unable to connect to server')
  assert.equal(globalThis.__settings.userPins.kid.failed, 0)
  globalThis.__verdict = { result: 'valid' }
  assert.equal(await submitPin('1234'), null)
})

await test('A PIN removed on the server opens Home', async () => {
  assert.equal(await enter(true, false), '/home')
})

await test('An account without a PIN opens Home when the server does not answer', async () => {
  assert.equal(await enter(false, null), '/home')
})

console.log(failures ? `\n${failures} failed` : '\nall passed')
process.exit(failures ? 1 : 0)
