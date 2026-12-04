// Shared Vite config of the example extensions (each example's
// vite.config.ts calls it). Adapted from AgentCRM external/vite.extension.ts.
// What matters:
//
//   1. Library mode, ONE ESM file `bundle.js` default-exporting
//      defineTheme / defineComponents / defineModule({...}).
//   2. The runtime specifiers are external — at runtime the host (admin or
//      CLI) maps them to its own instances (public/runtime/*.js stubs): one
//      React, the same theme helpers. Never bundle react / react-dom.
//   3. inlineDynamicImports: only bundle.js is loaded, chunks would 404.
//   4. Production JSX (no jsxDEV: the host doesn't map react/jsx-dev-runtime).

import { defineConfig, type UserConfig } from "vite";

export const RUNTIME_EXTERNALS = ["react", "react/jsx-runtime", "react-dom", "react-i18next", "@agent-doc/runtime"];

export function extensionConfig(entry: string): UserConfig {
  return defineConfig({
    esbuild: { jsx: "automatic", jsxDev: false },
    define: { "process.env.NODE_ENV": JSON.stringify("production") },
    logLevel: "warn",
    build: {
      lib: { entry, formats: ["es"], fileName: () => "bundle.js" },
      outDir: "dist",
      emptyOutDir: true,
      sourcemap: false,
      minify: true,
      rollupOptions: { external: RUNTIME_EXTERNALS, output: { inlineDynamicImports: true } },
    },
  });
}
