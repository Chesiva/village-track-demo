import { defineConfig } from 'vite';

// Relative base so the same build works at a domain root or under a
// GitHub Pages project path such as /village-track-demo/.
export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    chunkSizeWarningLimit: 1200,
  },
});
