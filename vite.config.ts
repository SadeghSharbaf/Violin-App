import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import type { Plugin } from 'vite'

const packageInfo: { version: string } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'))

function offlineShell(): Plugin {
  const publicFiles = [
    'manifest.webmanifest',
    'icons/crescendo-violin-16.png',
    'icons/crescendo-violin-32.png',
    'icons/crescendo-violin-48.png',
    'icons/crescendo-violin-apple-180.png',
    'icons/crescendo-violin-192.png',
    'icons/crescendo-violin-512.png',
    'icons/crescendo-violin-maskable-512.png',
    'icons/crescendo-violin.ico',
  ]
  return {
    name: 'crescendo-offline-shell',
    apply: 'build',
    generateBundle: {
      order: 'post',
      async handler(_options, bundle) {
        const worker = await readFile(new URL('./src/service-worker.js', import.meta.url), 'utf8')
        const hash = createHash('sha256').update(worker)
        const files = Object.keys(bundle).filter((file) => /\.(?:html|js|css|woff2|png|jpe?g|webp|svg)$/.test(file)).sort()
        if (!files.includes('index.html')) throw new Error('Crescendo offline shell requires index.html')
        for (const file of files) {
          const output = bundle[file]
          if (!output) throw new Error('Missing static asset: ' + file)
          hash.update(file).update(output.type === 'chunk' ? output.code : output.source)
        }
        for (const file of publicFiles) hash.update(file).update(await readFile(new URL('./public/' + file, import.meta.url)))
        const shellScripts = new Set<string>()
        const visit = (file: string) => {
          const output = bundle[file]
          if (output?.type !== 'chunk' || shellScripts.has(file)) return
          shellScripts.add(file)
          for (const dependency of output.imports) visit(dependency)
        }
        for (const output of Object.values(bundle)) {
          if (output.type === 'chunk' && output.isEntry) visit(output.fileName)
        }
        const precache = [...files.filter((file) => !file.endsWith('.js') || shellScripts.has(file)), ...publicFiles]
        const source = 'const BUILD_VERSION = ' + JSON.stringify(hash.digest('hex')) + '\n'
          + 'const STATIC_FILES = ' + JSON.stringify([...files, ...publicFiles]) + '\n'
          + 'const PRECACHE_FILES = ' + JSON.stringify(precache) + '\n' + worker
        this.emitFile({ type: 'asset', fileName: 'sw.js', source })
      },
    },
  }
}

export default defineConfig(({ mode }) => {
  const { VITE_BASE_PATH } = loadEnv(mode, process.cwd(), 'VITE_')
  return {
    base: VITE_BASE_PATH?.trim() || './',
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    define: { __APP_VERSION__: JSON.stringify(packageInfo.version) },
    plugins: [react(), tailwindcss(), offlineShell()],
  }
})
