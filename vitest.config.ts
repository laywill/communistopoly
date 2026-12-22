// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

/**
 * Floor for each source directory, logic layers and components alike. A glob
 * threshold applies to the files it matches taken together, not to each file,
 * so it guards against one directory sliding while the global ratchet below
 * is carried by the others.
 */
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
        // Whole codebase: a ratchet just below the measured level (December 2026,
        // #321: 99.1% lines, 99.6% functions, 96.4% branches, 98.4% statements).
        // Raise it as coverage improves; never lower it. Functions and statements
        // have the least headroom, so untested new code trips them first.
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
