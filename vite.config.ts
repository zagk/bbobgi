import { defineConfig } from 'vite';

export default defineConfig({
  // GitHub Pages 등 하위 경로에 올려도 동작하도록 상대 경로를 사용합니다.
  base: './',
  server: {
    port: 1235,
  },
});
