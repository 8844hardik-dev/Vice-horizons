import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';

function copyRootModelsPlugin() {
  return {
    name: 'copy-root-models',
    closeBundle() {
      const outDir = 'dist';
      if (!fs.existsSync(outDir)) return;
      for (const file of fs.readdirSync('.')) {
        if (/\.(glb|gltf|hdr|exr)$/i.test(file)) {
          fs.copyFileSync(file, path.join(outDir, file));
        }
      }
    }
  };
}

export default defineConfig({
  base: './',
  plugins: [copyRootModelsPlugin()],
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
    minify: 'esbuild',
    rollupOptions: {
      output: {
        manualChunks: {
          three: ['three'],
          rapier: ['@dimforge/rapier3d-compat']
        }
      }
    }
  },
  server: {
    port: 5173,
    open: true
  }
});
