import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['fidelity/pdfRaster.test.ts'],
  },
});
