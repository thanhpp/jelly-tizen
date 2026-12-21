// Runs Vite with PLATFORM set, so the npm scripts work in any shell, Windows included.
//   node scripts/vite.mjs [vite args...]
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'

// Vite doesn't export its bin, so it's found next to its package.json.
const pkg = createRequire(import.meta.url).resolve('vite/package.json')
const vite = join(dirname(pkg), 'bin', 'vite.js')
const run = spawnSync(process.execPath, [vite, ...process.argv.slice(2)], {
  stdio: 'inherit',
  env: { ...process.env, PLATFORM: 'tizen' },
})
process.exit(run.status ?? 1)
