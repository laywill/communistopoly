// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

/** Every source directory, logic layers and components alike, is held to the 85% bar. */
const CORE_THRESHOLDS = { lines: 85, functions: 85, branches: 85, statements: 85 }

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/tests/setup.ts'],
    include: ['src/**/*.{test,spec}.{js,ts,jsx,tsx}'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      // Measure every source file, not only those a test happens to import, so
      // untested components count as uncovered instead of vanishing (#318)
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['node_modules/', 'src/tests/**', 'src/main.tsx', 'src/vite-env.d.ts'],
      thresholds: {
        // Whole codebase: a ratchet just below the measured level (99.1% lines,
        // 96.4% branches in December 2026, #321). Raise it as coverage improves;
        // never lower it. New code needs tests to keep it green.
        lines: 98,
        functions: 99,
        branches: 95,
        statements: 98,
        'src/components/**': CORE_THRESHOLDS,
        'src/store/**': CORE_THRESHOLDS,
        'src/hooks/**': CORE_THRESHOLDS,
        'src/utils/**': CORE_THRESHOLDS,
        'src/data/**': CORE_THRESHOLDS,
      },
    },
  },
})
