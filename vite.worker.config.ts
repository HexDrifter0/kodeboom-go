import { defineConfig } from 'vite';

// The Go sandbox worker is built on its own, to a fixed path (/exec-worker.js), so it gets its own CSP.
// public/go.wasm (built from engine/, see scripts/build-engine.sh) is copied as-is by the main build.
export default defineConfig({
  publicDir: false,
  build: {
    target: 'es2022',
    outDir: 'dist',
    emptyOutDir: false,
    assetsInlineLimit: 0,
    lib: { entry: 'src/exec-worker.ts', formats: ['es'], fileName: () => 'exec-worker.js' },
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
});
