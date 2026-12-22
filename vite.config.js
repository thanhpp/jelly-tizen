import { defineConfig } from 'vite'
import solid from 'vite-plugin-solid'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'

// Tizen TV apps load from file://, where Chromium blocks ES module scripts, so the build emits
// native SystemJS chunks via Rolldown and bundles SystemJS's minimal loader (s.min.js).
const platform = process.env.PLATFORM || 'tizen'
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'))
const src = (p) => resolve(import.meta.dirname, 'src', p)
const require = createRequire(import.meta.url)
const systemJsSource = () => readFileSync(require.resolve('systemjs/dist/s.min.js'), 'utf8')

const tizenSystemJs = () => {
  let babel
  let dynamicImport
  let modulesSystemJs
  return {
    name: 'tizen-systemjs',
    apply: 'build',
    async renderChunk(code) {
      babel ??= await import('@babel/core')
      dynamicImport ??= (await import('@babel/plugin-transform-dynamic-import')).default
      modulesSystemJs ??= (await import('@babel/plugin-transform-modules-systemjs')).default
      const result = await babel.transformAsync(code, {
        babelrc: false,
        configFile: false,
        compact: false,
        sourceMaps: false,
        comments: false,
        plugins: [dynamicImport, modulesSystemJs],
      })
      return result ? { code: result.code, map: null } : null
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'assets/system.min.js', source: systemJsSource() })
    },
    transformIndexHtml(html) {
      const entryMatch = html.match(/<script\b[^>]*\btype="module"[^>]*\bsrc="([^"]+)"[^>]*><\/script>/)
      if (!entryMatch) return html
      const entrySrc = entryMatch[1]
      const scripts =
        `    <script src="./assets/system.min.js"></script>\n` +
        `    <script id="tizen-entry" data-src="${entrySrc}">System.import(document.getElementById('tizen-entry').getAttribute('data-src'))</script>\n`
      return html.replace(entryMatch[0], '').replace('</body>', `${scripts}  </body>`)
    },
  }
}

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

// Everything index.jsx imports statically goes in one chunk, so launch reads one file and the rest
// waits until something opens it. Splitting it by size makes chunks that import each other, and the
// app never boots.
const bootChunk = { codeSplitting: { groups: [{ name: 'boot', tags: ['$initial'] }] } }

const modernBuild = {
  target: 'chrome120',
  minify: process.env.NOMIN ? false : 'oxc',
  modulePreload: false,
  outDir: `dist/${platform}`,
  assetsInlineLimit: 0,
  chunkSizeWarningLimit: 4000,
}

const modernTvConfig = {
  ...shared,
  plugins: [solidPlugin, tizenSystemJs()],
  build: { ...modernBuild, rolldownOptions: { output: bootChunk } },
}

export default defineConfig(modernTvConfig)
