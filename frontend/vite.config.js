import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In development the Vite server forwards /api to the backend, so the page and the API
// share one site (localhost:5173) just like in production, where the backend serves the
// built frontend itself. That keeps the login cookie same-site everywhere.
const API_TARGET = process.env.API_PROXY_TARGET || 'http://localhost:4000';

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': API_TARGET,
      '/health': API_TARGET,
    },
  },
});
