// Packages the Tizen build as an unsigned wgt. Signing, installing and launching are done with
// separate tooling that owns the certificate.
//
//   node scripts/package.mjs [--dist <dir>]
//
// The dist defaults to dist/tizen.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { zipSync } from 'fflate'
import { TEXT_FILE, renamed } from './releaseNames.mjs'
import { normalizeIndexHtml } from './stageHtml.mjs'

const NAME = process.env.JELLY_BENCH === '1' ? 'JellyTizen-bench' : 'JellyTizen'
const root = fileURLToPath(new URL('..', import.meta.url))
const args = process.argv.slice(2)
const option = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback)

const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
const meta = join(root, 'packaging', 'tizen')
const out = join(root, 'out')
const dist = resolve(root, option('--dist', 'dist/tizen'))
if (!existsSync(join(dist, 'index.html'))) throw new Error(`no build in ${dist}`)

const filesIn = (dir) => readdirSync(dir, { recursive: true }).filter((f) => statSync(join(dir, f)).isFile())

const stage = () => {
  const dir = join(out, NAME)
  rmSync(dir, { recursive: true, force: true })
  cpSync(dist, dir, { recursive: true })
  writeFileSync(join(dir, 'index.html'), normalizeIndexHtml(readFileSync(join(dir, 'index.html'), 'utf8')))
  cpSync(join(meta, 'icon.png'), join(dir, 'icon.png'))
  cpSync(join(meta, 'service'), join(dir, 'service'), { recursive: true })
  const config = readFileSync(join(meta, 'config.xml'), 'utf8').replace(/(<widget\b[^>]*\bversion=")[^"]*/, `$1${version}`)
  writeFileSync(join(dir, 'config.xml'), config)
  for (const file of filesIn(dir)) {
    const path = join(dir, file)
    if (TEXT_FILE.test(file)) writeFileSync(path, renamed(readFileSync(path, 'utf8')))
    if (renamed(file) !== file) {
      mkdirSync(join(dir, renamed(file), '..'), { recursive: true })
      renameSync(path, join(dir, renamed(file)))
    }
  }
  return dir
}

mkdirSync(out, { recursive: true })
const dir = stage()
const wgt = join(out, `${NAME}.wgt`)
rmSync(wgt, { force: true })
const entries = Object.fromEntries(filesIn(dir).map((f) => [f.split(sep).join('/'), readFileSync(join(dir, f))]))
writeFileSync(wgt, zipSync(entries, { level: 6 }))
console.log(`${wgt} (${(statSync(wgt).size / 1048576).toFixed(1)} MB)`)
