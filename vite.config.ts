import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: './',
  server: {
    // 本地联调：先 `npm run api:dev` 起本地接口，再把 /api 代理过去；线上由 Vercel Functions 直接承接
    proxy: { '/api': { target: 'http://127.0.0.1:4188', changeOrigin: false } },
  },
});
