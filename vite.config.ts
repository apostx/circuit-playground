import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

/** Fonts for other scripts than English are only kept once a translated page has used them. */
const RARE = /devanagari|vietnamese/

/** A short number that changes with the text. */
const digest = (text: string) => [...text].reduce((sum, c) => (Math.imul(sum, 31) + c.codePointAt(0)!) >>> 0, 7).toString(36)

/** Tells the service worker which files to keep for days without a network. */
const offline = (): Plugin => ({
  name: 'offline',
  apply: 'build',
  enforce: 'post',
  generateBundle(_, bundle) {
    const worker = bundle['sw.js']
    const page = bundle['index.html']
    if (worker?.type !== 'chunk' || page?.type !== 'asset') throw new Error('The build has no page or no service worker.')
    const files = [...Object.keys(bundle).filter((name) => name.startsWith('assets/') && !RARE.test(name)).sort(), 'favicon.svg', 'manifest.webmanifest', 'icons/icon-192.png']
    worker.code = worker.code.replace('__FILES__', files.join(' ')).replace('__VERSION__', digest(`${files} ${page.source}`))
  },
})

// Relative base: the same build works on GitHub Pages under /circuit-playground/ and at any other path.
export default defineConfig({
  base: './',
  plugins: [react(), offline()],
  build: {
    rolldownOptions: {
      input: { index: 'index.html', sw: 'src/worker.ts' },
      output: {
        // A service worker only looks after the folder that it is in, and below. Its name must stay the same.
        entryFileNames: ({ name }) => (name === 'sw' ? 'sw.js' : 'assets/[name]-[hash].js'),
        // React changes less often than the page, so browsers can keep it.
        codeSplitting: { groups: [{ name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ }] },
      },
    },
  },
  // Some tests play whole levels thousands of times faster than real time, which still takes seconds.
  test: { css: true, include: ['src/**/*.test.{ts,tsx}'], testTimeout: 30_000 },
})
