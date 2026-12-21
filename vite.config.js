import { defineConfig } from 'vite'
import solid from 'vite-plugin-solid'
import legacy from '@vitejs/plugin-legacy'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { eagerParens } from './scripts/eagerParens.mjs'

// The bundle is for Chrome 98 and up (Tizen 7+). TV apps load from file://, where Chrome refuses
// module scripts, so the build emits SystemJS chunks.
const platform = process.env.PLATFORM || 'tizen'
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'))
const src = (p) => resolve(import.meta.dirname, 'src', p)

const shared = {
  base: './',
  define: {
    'process.env.REACT_APP_PLATFORM': JSON.stringify(platform),
    'process.env.REACT_APP_VERSION': JSON.stringify(pkg.version),
    'process.env.NODE_ENV': JSON.stringify(process.env.NODE_ENV || 'production'),
    // The renderer's build flags. Left undefined they stay runtime checks and their code ships.
    __DEV__: false,
    __enableInspector__: false,
    __emitBoundsEvents__: false,
    __enableCompressedTextures__: false,
    // On by default, it draws every SDF text after everything else in the frame, so page text shows
    // through the open sidebar. The app's layering needs text drawn in tree order.
    __renderTextBatching__: false,
    __JELLY_BENCH__: process.env.JELLY_BENCH === '1',
    __JELLY_BENCH_ENDPOINT__: JSON.stringify(process.env.JELLY_BENCH === '1' ? (process.env.JELLY_BENCH_ENDPOINT || '') : ''),
  },
  resolve: {
    alias: [
      { find: /^@moonfin\/app\/src\//, replacement: `${src('')}/` },
      { find: /^@moonfin\/platform-tizen/, replacement: `${src('platform')}/tizen` },
    ],
    dedupe: ['solid-js', '@solidtv/solid', '@solidtv/renderer', '@solidjs/router'],
  },
}

// JSX compiles to @solidtv/solid's universal renderer, not the DOM one.
const solidPlugin = solid({ solid: { moduleName: '@solidtv/solid', generate: 'universal', builtIns: [] } })

const rewriteScripts = (name, rewrite) => ({
  name,
  apply: 'build',
  async writeBundle(options) {
    const dir = join(options.dir, 'assets')
    for (const f of readdirSync(dir).filter((n) => n.endsWith('.js'))) {
      const file = join(dir, f)
      writeFileSync(file, await rewrite(readFileSync(file, 'utf8')))
    }
  },
})

const eagerOutput = rewriteScripts('eager-output', eagerParens)

// Everything index.jsx imports statically goes in one chunk, so launch reads one file and the rest
// waits until something opens it. Splitting it by size makes chunks that import each other, and the
// app never boots.
const bootChunk = { codeSplitting: { groups: [{ name: 'boot', tags: ['$initial'] }] } }

const modernBuild = {
  // chrome98 keeps class fields native. Below it oxc turns every field into a defineProperty
  // helper call, and the renderer's nodes would make tens of thousands of those per key press.
  // The output has no syntax newer than Chrome 94 (Tizen 7).
  target: 'chrome98',
  minify: process.env.NOMIN ? false : 'oxc',
  modulePreload: { polyfill: false },
  outDir: `dist/${platform}`,
  assetsInlineLimit: 0,
  chunkSizeWarningLimit: 4000,
}

// Samsung TVs keep no compiled code between launches, so a single script would be compiled whole
// every time.
const modernTvConfig = {
  ...shared,
  plugins: [
    solidPlugin,
    // The plugin's own modernTargets would bring back the class field helpers.
    legacy({ targets: ['chrome >= 98'], modernTargets: ['chrome >= 98'], renderModernChunks: false, polyfills: false }),
    eagerOutput,
  ],
  build: { ...modernBuild, rolldownOptions: { output: bootChunk } },
}

export default defineConfig(modernTvConfig)
