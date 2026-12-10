import { defineConfig } from 'vite';

// Khi chạy `npm run dev`, chuyển tiếp API sang server sự kiện (npm start).
const api = 'http://127.0.0.1:4317';

export default defineConfig({
  server: {
    proxy: { '/state': api, '/stream': api, '/event': api, '/reset': api },
  },
  build: { chunkSizeWarningLimit: 900 },
});
