import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const nextServer = { target: 'http://localhost:3000', changeOrigin: true, ws: true };
const securityHeaders = {
  'Content-Security-Policy': "frame-ancestors 'none'; object-src 'none'; base-uri 'self'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
};

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    headers: securityHeaders,
    proxy: {
      '/api': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
      '/events': nextServer,
      '/emergency': nextServer,
      '/_next': nextServer,
    },
  },
  preview: { headers: securityHeaders },
});
