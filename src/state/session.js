// What runs once a user is signed in, from a restored session or a fresh sign-in: the
// libraries for the nav, the settings pull from the server profile, the Seerr check, the
// account's blocked ratings, its access hours and its server messages.
import { loadLibraries, readLibrariesAhead } from './homeRows.js'
import { refreshGameLibraries } from '../utils/gameLibrary.js'
import { pullLatestSettings, syncOnLogin } from './settingsSync.js'
import { watchAppVisible } from './browseCache.js'
import { checkSeerr, checkSeerrOnSignIn, seerrState } from './seerr.js'
import { getStore } from './store.js'
import * as settings from './settings.js'
import { adoptLegacyBlockedRatings, loadParentalControls, parentalScopeKey, setParentalScope } from '../services/parentalControls.js'
import { watchAccess } from './shell/access.js'
import { loadMessages } from './shell/messages.js'
import { notificationChoicesKept, syncNotificationPrefs } from '../services/notificationPrefs.js'
import { startServerEvents } from './serverEvents.js'
import { getApiKey, getServerType, getServerUrl, getUserId } from '../services/jellyfinApi.js'
import { readPinStatusAhead } from '../services/serverPinApi.js'

let loginSync = Promise.resolve()

const readLatestSettings = () => pullLatestSettings().catch((e) => console.warn('[session] settings sync', e))

// Coming back to the front picks up settings and themes changed elsewhere meanwhile.
watchAppVisible((hidden) => {
  const store = getStore()
  if (!hidden && store && store.authenticated) readLatestSettings()
})

// Settles once this sign-in's pull from the server profile is done, whichever way it went.
export const settingsRead = () => loginSync

// Launch sends what signing in reads along with the user's own read, so it's in by the time the sign-in asks.
export const readSignInAhead = () => {
  refreshGameLibraries()
  readLibrariesAhead()
  readPinStatusAhead({ serverUrl: getServerUrl(), accessToken: getApiKey(), userId: getUserId() })
  checkSeerr()
}

export const afterSignIn = async () => {
  const store = getStore()
  // Blocked ratings belong to whoever is signed in on this server.
  setParentalScope(parentalScopeKey(store.serverUrl, store.userId))
  loadParentalControls().then(() => {
    // The list used to be kept once for the whole TV. Whoever signs in takes it.
    const legacy = settings.get('blockedRatings')
    if (Array.isArray(legacy) && adoptLegacyBlockedRatings(legacy)) settings.update({ blockedRatings: undefined })
  })
  // The nav works out each library's route once, so the plugin's game libraries are known before
  // the libraries land. Both are read at once. Best effort, since a server without the plugin
  // still signs in.
  const [, libraries] = await Promise.all([refreshGameLibraries().catch(() => {}), loadLibraries().catch(() => [])])
  store.libraries = libraries
  store.navSection = 'home'
  loginSync = syncOnLogin().catch((e) => console.warn('[session] settings sync', e))
  watchAccess(store.userId)
  checkSeerrOnSignIn()
    .then(() => {
      const state = seerrState()
      store.seerrAvailable = !!(state && state.available)
      store.seerrName = (state && state.displayName) || 'Seerr'
      const info = state && state.pluginInfo
      startServerEvents(info, readLatestSettings)
      if (notificationChoicesKept(info, getServerType())) {
        syncNotificationPrefs(getServerUrl(), getApiKey(), store.userId, info.notificationCenter === true).catch((e) =>
          console.warn('[session] notification choices not synced', e)
        )
      }
    })
    .catch(() => {
      store.seerrAvailable = false
    })
  loadMessages().catch((e) => console.warn('[session] server messages', e))
}
