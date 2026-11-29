import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  build: {
    // Lazy-loaded ExcelJS chunk is ~930 kB upstream and never downloaded on initial page load
    chunkSizeWarningLimit: 1000,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'vendor-react',
              test: /[\\/]node_modules[\\/](react|react-dom|react-router|react-router-dom)[\\/]/,
            },
            { name: 'vendor-supabase', test: /[\\/]node_modules[\\/]@supabase[\\/]/ },
            {
              name: 'vendor-query-forms',
              test: /[\\/]node_modules[\\/](@tanstack|react-hook-form|@hookform|zod)[\\/]/,
            },
            {
              name: 'vendor-ui',
              test: /[\\/]node_modules[\\/](@radix-ui|lucide-react|i18next|react-i18next)[\\/]/,
            },
            { name: 'vendor-exceljs', test: /[\\/]node_modules[\\/]exceljs[\\/]/ },
            { name: 'vendor-pdf', test: /[\\/]node_modules[\\/](jspdf|jspdf-autotable)[\\/]/ },
            { name: 'vendor-barcode', test: /[\\/]node_modules[\\/](jsbarcode|@zxing)[\\/]/ },
            {
              name: 'vendor-charts',
              test: /[\\/]node_modules[\\/](recharts|d3-|victory-vendor)[\\/]/,
            },
          ],
        },
      },
    },
  },
  server: {
    port: 5173,
    strictPort: true,
  },
});
