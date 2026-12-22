/// <reference types="vitest/config" />
import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';

export default defineConfig({
  // CI sets GH_PAGES_BASE to '/<repo-name>/' (plan 12).
  base: process.env.GH_PAGES_BASE ?? '/',
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    target: 'es2020',
    sourcemap: false,
    assetsInlineLimit: 0,
    // three.js alone is ~600 kB minified; plan 01 only requires no chunk > 1 MB.
    chunkSizeWarningLimit: 1024,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three')) return 'three';
          if (id.includes('node_modules/gsap') || id.includes('node_modules/howler'))
            return 'vendor';
          return undefined;
        },
      },
    },
  },
  test: {
    include: ['tests/unit/**/*.spec.ts'],
    environment: 'node',
    passWithNoTests: true,
    coverage: {
      // Plan 11: coverage target applies to pure-logic modules, not Three.js render/scene code
      // (that is covered by the Playwright e2e suite).
      provider: 'v8',
      include: [
        'src/config.ts',
        'src/content.ts',
        'src/loader.ts',
        'src/audio/**/*.ts',
        'src/state/**/*.ts',
        'src/cards/card-layout.ts',
        'src/gifts/box-layout.ts',
        'src/gifts/tear-machine.ts',
        'src/scene/tree-shape.ts',
        'src/scene/ornament-layout.ts',
        'src/interaction/camera-rig.ts',
        'src/ui/strings.ts',
        'src/ui/start-screen.ts',
        'src/ui/fallback.ts',
        'src/ui/music-button.ts',
      ],
      reporter: ['text-summary', 'text', 'html'],
      thresholds: { statements: 80, branches: 80, functions: 80, lines: 80 },
    },
  },
});
