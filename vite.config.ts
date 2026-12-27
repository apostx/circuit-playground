import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// Relative base: the same build works on GitHub Pages under /circuit-playground/ and at any other path.
export default defineConfig({
  base: './',
  plugins: [react()],
  // React changes less often than the page, so browsers can keep it.
  build: { rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ }] } } } },
  test: { css: true, include: ['src/**/*.test.{ts,tsx}'] },
})
