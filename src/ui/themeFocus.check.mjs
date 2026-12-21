// Focus inks and the theme color key: node --conditions=browser src/ui/themeFocus.check.mjs
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { fileURLToPath } from 'node:url'
import { stubUnloadable } from '../../scripts/stubUnloadable.mjs'

stubUnloadable()
const storage = fileURLToPath(new URL('../services/storage.js', import.meta.url))
registerHooks({
  load(url, ctx, next) {
    if (url.startsWith('file:') && fileURLToPath(url) === storage) {
      return { format: 'module', shortCircuit: true, source: 'export const getFromStorage = async () => null\nexport const saveToStorage = async () => true' }
    }
    return next(url, ctx)
  },
})

const settings = await import('../state/settings.js')
const { theme, themeColorKey, previewTheme } = await import('./theme.js')
const { resolveThemeById } = await import('../theme/themeRegistry.js')
const use = (id, focusBorderColor = '') => {
  previewTheme(id === 'glass' ? null : resolveThemeById(id))
  settings.update({ focusBorderColor })
  return theme()
}

// Moonfin's and Neon Pulse's Focus Color is their accent, so a ring on an accent mark takes the page's ink.
let t = use('moonfin')
assert.equal(t.focus, t.accent)
assert.equal(t.focusOnAccent, t.onBackground)
t = use('neon_pulse')
assert.equal(t.focus, t.accent)
assert.equal(t.focusOnAccent, t.onBackground)
assert.notEqual(t.focusOnAccent, t.accent)
// Glass rings in white, which already stands apart from its blue accent.
t = use('glass')
assert.equal(t.id, 'glass')
assert.equal(t.focusOnAccent, t.focus)
// A Focus Color set apart from the accent is kept on the locked Glass theme.
t = use('glass', '#ff9800')
assert.equal(t.focusOnAccent, '#ff9800ff')

// Core's grid button reads Moonfin's cyan as dark, so its ink is white. Bright orange and white take black.
assert.equal(use('moonfin').onFocus, '#ffffffff')
assert.equal(use('glass', '#ff9800').onFocus, '#000000ff')
assert.equal(use('glass', '#ffffff').onFocus, '#000000ff')
assert.equal(use('glass', '#000000').onFocus, '#ffffffff')

// A setting that isn't a color rebuilds theme() but leaves the key alone. A theme or focus color change moves it.
const before = use('glass')
const key = themeColorKey()
settings.update({ homeRowsSpacing: 'compact' })
assert.notEqual(theme(), before)
assert.equal(themeColorKey(), key)
use('neon_pulse')
assert.notEqual(themeColorKey(), key)
use('glass', '#ff9800')
assert.notEqual(themeColorKey(), key)
previewTheme(null)

console.log('themeFocus ok')
