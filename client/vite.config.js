import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: '/ExerciseTracker/',

  plugins: [react()],
  server: {
    port: 5174,
    proxy: {
      '/exercise-api': {
        target: 'http://localhost:3002',
        changeOrigin: true,
      },
    },
  },
});
