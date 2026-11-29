import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import fs from 'node:fs';
import path from 'node:path';

const cnamePath = path.resolve(__dirname, './public/CNAME');
const hasCustomDomain =
  fs.existsSync(cnamePath) && fs.readFileSync(cnamePath, 'utf8').trim() !== '';

export default defineConfig({
  base: hasCustomDomain ? '/' : './',
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
});
