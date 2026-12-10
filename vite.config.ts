import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, 'src'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
    build: {
      // Vite 8 collects chunks through rolldown, so the Rollup-era `manualChunks`
      // is deprecated here. Groups below keep heavy vendors in separate, cacheable
      // chunks instead of one ~1.1 MB entry bundle. Order matters: the first group
      // that matches a module captures it.
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'react-vendor',
                test: /node_modules[\\/](react|react-dom|react-is|scheduler)[\\/]/,
                priority: 30,
              },
              {
                name: 'charts',
                test: /node_modules[\\/](recharts|victory-vendor|d3-[^\\/]+|react-redux|reselect|immer|@reduxjs[\\/]toolkit)[\\/]/,
                priority: 20,
              },
              {
                name: 'pdfjs',
                test: /node_modules[\\/]pdfjs-dist[\\/]/,
                priority: 25,
              },
              {
                name: 'pdf-export',
                test: /node_modules[\\/](jspdf|jspdf-autotable|html2canvas|dompurify|canvg|stackblur-canvas|raf|fflate)[\\/]/,
                priority: 20,
              },
              {
                name: 'xlsx',
                test: /node_modules[\\/]xlsx[\\/]/,
                priority: 20,
              },
              {
                name: 'jszip',
                test: /node_modules[\\/]jszip[\\/]/,
                priority: 20,
              },
              {
                name: 'animation',
                test: /node_modules[\\/](framer-motion|motion|motion-dom|motion-utils|gsap|@gsap[\\/]react)[\\/]/,
                priority: 20,
              },
              {
                name: 'icons',
                test: /node_modules[\\/](lucide-react|@phosphor-icons[\\/]react)[\\/]/,
                priority: 15,
              },
              {
                name: 'ui-primitives',
                test: /node_modules[\\/](@radix-ui|@floating-ui|class-variance-authority|tailwind-merge|clsx)[\\/]/,
                priority: 10,
              },
            ],
          },
        },
      },
    },
  };
});
