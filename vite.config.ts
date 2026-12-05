import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    cacheDir: 'node_modules/.vite-test',
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, 'src'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            const path = id.replace(/\\/g, '/');
            if (path.includes('vite/preload-helper')) return 'vite-helper';
            if (!path.includes('/node_modules/')) return;

            if (path.includes('/node_modules/vite/')) return 'vite-helper';
            if (
              path.includes('/node_modules/react/') ||
              path.includes('/node_modules/react-dom/') ||
              path.includes('/node_modules/scheduler/')
            ) {
              return 'react-vendor';
            }
            if (
              path.includes('/node_modules/recharts/') ||
              path.includes('/node_modules/d3-') ||
              path.includes('/node_modules/victory-vendor/')
            ) {
              return 'charts';
            }
            if (path.includes('/node_modules/jspdf')) return 'pdf-core';
            if (
              path.includes('/node_modules/html2canvas') ||
              path.includes('/node_modules/dompurify') ||
              path.includes('/node_modules/canvg') ||
              path.includes('/node_modules/stackblur-canvas/') ||
              path.includes('/node_modules/raf/')
            ) {
              return 'canvas-render';
            }
            if (path.includes('/node_modules/xlsx/')) return 'xlsx';
            if (path.includes('/node_modules/jszip/')) return 'jszip';
            if (
              path.includes('/node_modules/framer-motion/') ||
              path.includes('/node_modules/motion/') ||
              path.includes('/node_modules/gsap')
            ) {
              return 'animation';
            }
            if (path.includes('/node_modules/lucide-react/')) return 'icons';
            if (path.includes('/node_modules/@google/genai/')) return 'ai-sdk';
          },
        },
      },
    },
  };
});
