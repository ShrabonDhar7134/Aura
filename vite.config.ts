import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig(({ mode }) => ({
  base: mode === 'showcase' ? './' : '/',
  plugins: [react()],
  build: { outDir: mode === 'showcase' ? 'dist-showcase' : 'dist', chunkSizeWarningLimit: 1100, target: 'es2022' },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
}));
