// The avatar pack from the plugin: whether this user may pick from it, the pack itself, and setting a picked avatar as
// the signed-in user's own picture through the media server's normal API.
import { api, getApiKey, getServerType, getServerUrl } from '../services/jellyfinApi.js'
import { pluginAssetUrl, pluginEndpoint } from '../services/serverPlugin.js'
import { platformFetch } from '../services/secureFetch.js'
import { avatarGroups, canChooseAvatar, isUsableWebpBase64 } from '../utils/avatarPack.js'
import { checkSeerr } from './seerr.js'
import { readUser } from './auth.js'
import { getStore } from './store.js'

const TIMEOUT_MS = 15000

export const avatarsAvailable = async () => {
  const { pluginInfo } = await checkSeerr()
  return canChooseAvatar({ ping: pluginInfo, serverType: getServerType(), user: getStore().user })
}

const pluginText = async (path) => {
  const endpoint = pluginEndpoint(getServerUrl(), getApiKey())
  if (!endpoint) throw new Error('This server has no plugin')
  const res = await platformFetch(`${endpoint.base}${path}`, { headers: endpoint.headers }, TIMEOUT_MS)
  if (!res.ok) throw new Error(`The plugin answered ${res.status}`)
  return res.text()
}

export const loadAvatarPack = async () => avatarGroups(JSON.parse(await pluginText('/Moonfin/Avatars')))

const avatarPath = (id, version, tail) => `/Moonfin/Avatars/${encodeURIComponent(id)}${tail}?v=${encodeURIComponent(version)}`

export const avatarThumbUrl = (id, version) => pluginAssetUrl(getServerUrl(), avatarPath(id, version, '/Thumb'))

const refreshUser = () => readUser()

// True once the server has the picture. A failed refresh afterwards doesn't undo that.
export const applyAvatar = async (avatar, version) => {
  try {
    const base64 = (await pluginText(avatarPath(avatar.id, version, '/Base64'))).trim()
    if (!isUsableWebpBase64(base64)) throw new Error(`The plugin sent no usable picture for ${avatar.id}`)
    await api.uploadUserImage(base64, 'image/webp')
  } catch (e) {
    console.warn('[avatars] setting the avatar failed', e)
    return false
  }
  await refreshUser().catch((e) => console.warn('[avatars] reading the user again failed', e))
  return true
}
