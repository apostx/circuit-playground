import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// Relative base: the same build works on GitHub Pages under /circuit-playground/ and at any other path.
export default defineConfig({
  base: './',
  plugins: [react()],
  test: { css: true, include: ['src/**/*.test.{ts,tsx}'] },
})
