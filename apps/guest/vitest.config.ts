import path from "path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
      "@prism/types": path.resolve(__dirname, "../../packages/types/src"),
      "@prism/ui/components": path.resolve(__dirname, "../../packages/ui/src/components/ui"),
      "@prism/ui": path.resolve(__dirname, "../../packages/ui/src"),
      "@prism/api-client": path.resolve(__dirname, "../../packages/api-client/src"),
    },
  },
  test: {
    maxWorkers: 2,
    globals: true,
    environment: "node",
    setupFiles: [path.resolve(__dirname, "../../packages/ui/test-setup/match-media.ts"), path.resolve(__dirname, "../../packages/ui/test-setup/radix-dom.ts")],
    include: ["src/**/*.test.{ts,tsx}"],
    clearMocks: true,
    restoreMocks: true,
    coverage: {
      provider: "v8",
      reporter: ["text", "lcov"],
      reportsDirectory: "./coverage",
      exclude: ["**/guest-shared/**"],
      thresholds: { lines: 50, statements: 50, functions: 50, branches: 40 },
    },
  },
});
