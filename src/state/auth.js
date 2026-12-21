// Sign-in state for the one Jellyfin server: restoring the saved session, signing in and out, and
// a refused token. The saved record is { serverUrl, serverName, userId, token, user }; without
// userId and token it is just the endpoint, which signing out and an expired token both leave.
import $L from '../services/i18n.js'
import * as jellyfinApi from '../services/jellyfinApi.js'
import { initStorage, getFromStorage, saveToStorage, removeFromStorage } from '../services/storage.js'
import { clearAnimeMarkerCache } from '../services/animeMarkersApi.js'
import { clearPosterBadges } from '../services/posterBadgesApi.js'
import { resetLibraryScope } from '../services/libraryScope.js'
import { resetBlockedContentGate } from '../services/blockedContentGate.js'
import { clearMembershipCache } from '../services/itemMembershipService.js'
import * as serverSocket from '../services/serverSocket.js'
import * as userDataSync from '../services/userDataSync.js'
import * as remoteControl from '../services/remoteControl.js'
import { stopServerEvents } from './serverEvents.js'
import { parseUrl } from '../utils/urlCompat.js'
import { noteProvedSignIn } from '../utils/signInPin.js'
import { getStore } from './store.js'
import { audio, stop as stopAudio } from './audioPlayer.js'
import { stopAccess } from './shell/access.js'
import { router } from '../app/router.js'
import { flushSettingsPush } from './settingsSync.js'
import { hydrateServerThemes } from './serverThemes.js'

const SESSION_KEY = 'auth'
const LOGOUT_WAIT_MS = 5000

let stopSession = null

const store = () => getStore()

const serverNameFor = (url, name) => {
  if (name) return name
  try {
    return parseUrl(url).hostname
  } catch (e) {
    return $L('Media Server')
  }
}

const readSaved = async () => {
  await initStorage()
  return (await getFromStorage(SESSION_KEY)) || null
}

export const savedServerUrl = async () => (await readSaved())?.serverUrl || null

// Drops the credentials and the user, and keeps the endpoint so sign-in opens on the same server.
const keepOnlyEndpoint = async () => {
  const saved = await readSaved()
  if (saved?.serverUrl) await saveToStorage(SESSION_KEY, { serverUrl: saved.serverUrl, serverName: saved.serverName })
  else await removeFromStorage(SESSION_KEY)
}

const restoresSession = (settings) => settings.autoLogin !== false && settings.alwaysAuthenticate !== true

// The session socket, watched-state sync and remote control belong to whoever is signed in.
const startSession = () => {
  if (stopSession) stopSession()
  serverSocket.connect()
  userDataSync.bindTo(serverSocket.onMessage, jellyfinApi.getUserId())
  remoteControl.bindTo(serverSocket.onMessage)
  const stopReporting = serverSocket.onConnectionChange((open) => {
    if (open) jellyfinApi.reportCapabilities({ unlessRecent: true })
  })
  stopSession = () => {
    stopServerEvents()
    stopReporting()
    remoteControl.reset()
    userDataSync.reset()
    serverSocket.disconnect()
    stopSession = null
  }
}

// These hold one account's answers, and some are keyed by bare item id, so they'd follow the
// user onto the next account.
const clearSessionCaches = () => {
  clearAnimeMarkerCache()
  clearPosterBadges()
  resetLibraryScope()
  resetBlockedContentGate()
  clearMembershipCache()
}

const setSignedIn = ({ url, name, user }) => {
  clearSessionCaches()
  const s = store()
  s.serverUrl = url
  s.serverName = name || ''
  s.serverType = 'jellyfin'
  s.user = user
  s.userId = user ? user.Id : ''
  s.authenticated = !!user
  if (!user) return
  startSession()
}

const setSignedOut = () => {
  clearSessionCaches()
  if (stopSession) stopSession()
  stopAccess()
  const s = store()
  s.authenticated = false
  s.user = null
  s.userId = ''
}

// Runs before the first frame, so it only reads local storage.
export const hydrateStartupThemes = async (settings) => {
  if (!settings.customThemeId || !restoresSession(settings)) return
  const url = await savedServerUrl()
  if (url) await hydrateServerThemes(url)
}

// Restores the saved session unless auto login is off. A refused token goes back to sign-in with the
// endpoint kept; a server that can't be reached keeps the token for the next start.
// `readSignInAhead` sends what signing in will read along with the user's own read.
export const restore = async (readSignInAhead) => {
  await initStorage()
  await jellyfinApi.initDeviceId()
  const saved = await readSaved()
  if (!saved?.serverUrl) return false
  jellyfinApi.setServer(saved.serverUrl)
  const settings = (await getFromStorage('settings')) || {}
  if (!saved.userId || !saved.token || !restoresSession(settings)) return false
  jellyfinApi.setAuth(saved.userId, saved.token)
  if (readSignInAhead) readSignInAhead()
  try {
    const user = await jellyfinApi.api.getUserConfiguration()
    setSignedIn({ url: saved.serverUrl, name: saved.serverName, user })
    return true
  } catch (e) {
    console.warn('[auth] saved session could not be restored')
    if (e && e.status === 401) await keepOnlyEndpoint()
    jellyfinApi.setAuth(null, null)
    return false
  }
}

// Boot starts the restore before it builds the app, so the server answers while the screen is being
// made.
let restoring = null
export const startRestore = (readSignInAhead) => {
  restoring = restore(readSignInAhead)
  // The startup page handles a failure, which can come before that page is listening.
  restoring.catch(() => {})
}
export const startedRestore = () => restoring || restore()

export const finishSignIn = async (server, result, options = {}) => {
  const name = serverNameFor(server, options.serverName)
  jellyfinApi.setAuth(result.User.Id, result.AccessToken)
  await saveToStorage(SESSION_KEY, { serverUrl: server, serverName: name, userId: result.User.Id, token: result.AccessToken, user: result.User })
  setSignedIn({ url: server, name, user: result.User })
  return result
}

export const login = async (server, username, password, options = {}) => {
  jellyfinApi.setServer(server)
  const result = await jellyfinApi.api.authenticateByName(username, password)
  await finishSignIn(server, result, options)
  if (password) noteProvedSignIn(server, result.User.Id)
  return result
}

// Signs in with a Quick Connect code the caller has seen approved.
export const completeQuickConnect = async (server, secret, options = {}) => {
  jellyfinApi.setServer(server)
  const result = await jellyfinApi.api.authenticateQuickConnect(secret)
  await finishSignIn(server, result, options)
  noteProvedSignIn(server, result.User.Id)
  return result
}

// Music belongs to whoever started it, so a change of account stops it.
const stopMusic = () => {
  if (audio.active) stopAudio()
}

export const readUser = async () => {
  store().user = await jellyfinApi.api.getUserConfiguration()
}

// Leaves the account without forgetting it, so the saved session can sign in again (Time's up, Forgot PIN).
export const leaveSession = () => {
  stopMusic()
  jellyfinApi.setAuth(null, null)
  setSignedOut()
}

// Ends the login on the server. Sign-out doesn't wait more than a few seconds on a server it can't reach.
const endLogin = async () => {
  let timer
  try {
    await Promise.race([jellyfinApi.api.logout(), new Promise((resolve) => { timer = setTimeout(resolve, LOGOUT_WAIT_MS) })])
  } catch (e) {
    console.warn('[auth] Ending the login on the server failed:', e)
  } finally {
    clearTimeout(timer)
  }
}

// Clears the saved credentials and the session, which stay gone across a restart. The endpoint stays.
export const logout = async () => {
  await remoteControl.runPlayerCommand('stop')
  stopMusic()
  await flushSettingsPush().catch(() => {})
  await endLogin()
  await keepOnlyEndpoint()
  leaveSession()
}

// The server refused the signed-in token: credentials go, the endpoint stays, and sign-in opens.
let expiring = false
export const expireSession = async () => {
  if (expiring || !store() || !store().authenticated) return
  expiring = true
  try {
    console.warn('[auth] The server refused the session token, sign-in needed')
    await keepOnlyEndpoint()
    leaveSession()
    router.to('/login', {}, { inHistory: false })
  } finally {
    expiring = false
  }
}
jellyfinApi.onUnauthorized(expireSession)
