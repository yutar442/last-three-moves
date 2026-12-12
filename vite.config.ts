import { defineConfig } from 'vite';

// base './' → dist 폴더를 어느 경로에 올려도 열린다(GitHub Pages 등).
export default defineConfig({
  base: './',
  server: { host: true },
});
