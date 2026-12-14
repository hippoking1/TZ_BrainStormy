import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default defineConfig({
  base: './',
  resolve: {
    alias: {
      '@taxonomy': path.resolve(__dirname, '../.agents/skills/event-ideation/references/taxonomy.json'),
      '@sheet-config': path.resolve(__dirname, '../.agents/skills/event-ideation/references/sheet-config.json'),
    },
  },
  server: {
    fs: {
      allow: [path.resolve(__dirname, '..')],
    },
  },
  build: {
    target: 'es2022',
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      output: {
        manualChunks: {
          pdfjs: ['pdfjs-dist'],
          mammoth: ['mammoth'],
          docx: ['docx'],
          tesseract: ['tesseract.js'],
          markdown: ['marked', 'dompurify'],
        },
      },
    },
  },
});
