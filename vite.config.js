import { defineConfig } from 'vite';
import fs from 'fs';
import path from 'path';

// Custom plugin to copy PWA assets
function copyPWAAssets() {
  return {
    name: 'copy-pwa-assets',
    writeBundle() {
      const srcDir = path.resolve('public');
      const destDir = path.resolve('../dist');
      
      // Copy icons
      const iconsSrc = path.join(srcDir, 'icons');
      const iconsDest = path.join(destDir, 'icons');
      if (fs.existsSync(iconsSrc)) {
        fs.cpSync(iconsSrc, iconsDest, { recursive: true });
      }
      
      // Copy tessdata
      const tessdataSrc = path.join(srcDir, 'tessdata');
      const tessdataDest = path.join(destDir, 'tessdata');
      if (fs.existsSync(tessdataSrc)) {
        fs.cpSync(tessdataSrc, tessdataDest, { recursive: true });
      }
      
      // Copy sw.js
      const swSrc = path.join(srcDir, 'sw.js');
      const swDest = path.join(destDir, 'sw.js');
      if (fs.existsSync(swSrc)) {
        fs.copyFileSync(swSrc, swDest);
      }
      
      // Copy manifest
      const manifestSrc = path.join(srcDir, 'manifest.webmanifest');
      const manifestDest = path.join(destDir, 'manifest.webmanifest');
      if (fs.existsSync(manifestSrc)) {
        fs.copyFileSync(manifestSrc, manifestDest);
      }
    }
  };
}

// HTTPS config for local preview
const httpsConfig = fs.existsSync('localhost+2.pem') && fs.existsSync('localhost+2-key.pem')
  ? {
      key: fs.readFileSync('localhost+2-key.pem'),
      cert: fs.readFileSync('localhost+2.pem'),
    }
  : false;

export default defineConfig({
  root: '.',
  base: './',
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    minify: 'terser',
    terserOptions: {
      compress: {
        drop_console: true,
        drop_debugger: true
      }
    },
    rollupOptions: {
      output: {
        manualChunks: {
          'tesseract': ['tesseract.js'],
          'idb': ['idb']
        }
      }
    }
  },
  server: {
    port: 5173,
    host: true,
    https: httpsConfig
  },
  preview: {
    port: 4173,
    host: true,
    https: httpsConfig
  },
  plugins: [
    copyPWAAssets()
  ],
  optimizeDeps: {
    exclude: ['tesseract.js']
  },
  worker: {
    format: 'es'
  }
});