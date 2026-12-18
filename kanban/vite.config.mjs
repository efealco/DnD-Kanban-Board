import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // Set VITE_BASE=/DnD-Kanban-Board/ for the GitHub Pages build (see .github/workflows/deploy.yml).
  base: process.env.VITE_BASE ?? '/',
  plugins: [react()],
  build: { outDir: 'build', cssMinify: 'esbuild' },
  server: { port: 3000 },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['./src/test/setup.ts'],
  },
});
