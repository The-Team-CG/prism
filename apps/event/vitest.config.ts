import path from 'path'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      '@prism/types': path.resolve(__dirname, '../../packages/types/src'),
      '@prism/ui/components': path.resolve(__dirname, '../../packages/ui/src/components/ui'),
      '@prism/ui': path.resolve(__dirname, '../../packages/ui/src'),
      '@prism/api-client': path.resolve(__dirname, '../../packages/api-client/src'),
    },
  },
  test: {
    maxWorkers: 2,
    globals: true,
    environment: 'node',
    setupFiles: [path.resolve(__dirname, '../../packages/ui/test-setup/match-media.ts')],
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    clearMocks: true,
    restoreMocks: true,
    // The portal's .env.local sets this; the API client refuses to guess an origin.
    env: { NEXT_PUBLIC_API_URL: 'http://localhost:4000' },
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      reportsDirectory: './coverage',
      exclude: ['**/components/ui/**', '**/features/pmcm-kit/**', '**/views/**', '**/*cockpit*'],
      thresholds: { lines: 50, statements: 50, functions: 50, branches: 40 },
    },
  },
})
