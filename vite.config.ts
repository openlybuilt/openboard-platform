import { defineConfig } from 'vite';

const productionApiOrigin = 'https://openboard-backend.openly-d31.workers.dev';

export default defineConfig({
  plugins: [{
    name: 'check-production-sync-origin',
    apply: 'build',
    configResolved({ env }) {
      if (env.PROD && env.VITE_CLERK_ENABLED === 'true' &&
          env.VITE_WHITEBOARD_API_URL?.replace(/\/$/, '') !== productionApiOrigin) {
        throw new Error(`Set VITE_WHITEBOARD_API_URL to ${productionApiOrigin} for a production build with sign-in.`);
      }
    },
  }],
});
