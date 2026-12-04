import { defineConfig } from "vite";

// Builds the `agentdoc` CLI (agent/bin.ts) into ONE self-contained Node
// entry, dist/agent/agentdoc.mjs (+ lazy chunks) — every dependency is
// inlined so the npm package needs no runtime dependencies (mirror of
// cms-ia's vite.agent.config.ts).
const CJS_SHIM = [
  'import { createRequire as __adocRequire } from "node:module";',
  'import { fileURLToPath as __adocPath } from "node:url";',
  'import { dirname as __adocDirname } from "node:path";',
  "const require = __adocRequire(import.meta.url);",
  "const __filename = __adocPath(import.meta.url);",
  "const __dirname = __adocDirname(__filename);",
].join("\n");

export default defineConfig({
  // public/ belongs to the admin build — keep it out of dist/agent/.
  publicDir: false,
  define: {
    __AGENTDOC_BUNDLED__: "true",
    "process.env.NODE_ENV": JSON.stringify("production"),
  },
  ssr: {
    noExternal: true,
  },
  build: {
    ssr: "agent/bin.ts",
    target: "node20",
    outDir: "dist/agent",
    emptyOutDir: true,
    minify: false,
    sourcemap: false,
    rollupOptions: {
      output: {
        format: "es",
        entryFileNames: "agentdoc.mjs",
        // Commands load the engine's modules on demand, so `help` /
        // `version` start instantly.
        chunkFileNames: "chunks/[name]-[hash].mjs",
        banner: (chunk) => (chunk.isEntry ? "#!/usr/bin/env node\n" : "") + CJS_SHIM,
      },
    },
  },
});
