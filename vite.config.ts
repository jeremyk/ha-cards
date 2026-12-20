import { readFileSync } from "node:fs";
import { defineConfig } from "vitest/config";

const { version } = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8"));

// One self-contained ES module (Lit bundled in) that Home Assistant loads as a
// dashboard resource. HACS picks it up from the GitHub release as ha-cards.js.
export default defineConfig({
  define: { __VERSION__: JSON.stringify(version) },
  build: {
    lib: {
      entry: "src/index.ts",
      formats: ["es"],
      fileName: () => "ha-cards.js",
    },
    outDir: "dist",
    target: "es2022",
    sourcemap: false,
    minify: true,
  },
  test: {
    environment: "happy-dom",
    globals: true,
    include: ["test/**/*.test.ts"],
    // Times in tests read as the house's own clock
    env: { TZ: "America/Los_Angeles" },
  },
});
