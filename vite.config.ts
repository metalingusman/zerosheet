import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  test: {
    environment: 'node',
    include: [
      'src/**/*.test.ts',
      'fidelity/guard.test.ts',
      'fidelity/rasterEngine.test.ts',
    ],
  },
});
