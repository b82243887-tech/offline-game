import { defineConfig } from 'vite';

// base 用相對路徑，放在 GitHub Pages 子路徑（/offline-game/）也能正常載入
export default defineConfig({
  base: './',
  build: { chunkSizeWarningLimit: 1000 },
});
