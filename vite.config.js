import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'react-vendor',
              test: /node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/,
              priority: 30
            },
            {
              name: 'supabase-vendor',
              test: /node_modules[\\/]@supabase[\\/]/,
              priority: 25
            },
            {
              name: 'recharts-vendor',
              test: /node_modules[\\/](recharts|d3-|victory-vendor|decimal\.js-light|es-toolkit)[\\/]/,
              priority: 20
            },
            {
              name: 'date-vendor',
              test: /node_modules[\\/]date-fns[\\/]/,
              priority: 15
            },
            {
              name: 'icons-vendor',
              test: /node_modules[\\/]lucide-react[\\/]/,
              priority: 10
            }
          ]
        }
      }
    }
  }
});