import { resolve } from "node:path";
import { defineConfig } from "vitest/config";

/**
 * The web tests assert the locale route contract statically (reading the
 * route files) rather than rendering components.
 *
 * Components are rendered to static markup with react-dom/server (esbuild's
 * automatic JSX runtime) rather than through @vitejs/plugin-react, which would
 * make this config ESM-only while the apps/web package is CommonJS.
 */
export default defineConfig({
  // Mirror the tsconfig `@/*` path alias so component tests can import source.
  resolve: { alias: { "@": resolve(process.cwd(), "src") } },
  esbuild: { jsx: "automatic" },
  test: {
    environment: "node",
    globals: true,
    include: ["tests/**/*.test.{ts,tsx}"],
  },
});
