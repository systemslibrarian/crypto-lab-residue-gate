import { defineConfig } from 'vitest/config';
import pyodideAssets from 'crypto-lab-hidden-bit/vite-pyodide';
import pythonKit from 'crypto-lab-hidden-bit/vite-python-kit';

export default defineConfig({
  base: '/crypto-lab-residue-gate/',
  plugins: [
    pyodideAssets(),
    pythonKit({ fileName: 'residue-gate-python-kit.zip', prefix: 'residue-gate-python-kit' }),
  ],
  build: {
    outDir: 'dist',
    sourcemap: true,
    rollupOptions: { input: { index: 'index.html' } },
  },
  test: { include: ['src/**/*.test.ts'], testTimeout: 30000 },
});
