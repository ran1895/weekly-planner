import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// dev:   pnpm dev      ->  http://localhost:5173
// build: pnpm build    ->  单文件 dist/index.html，双击即可用
export default defineConfig({
  base: './',
  plugins: [react(), viteSingleFile()],
  server: {
    host: '127.0.0.1',
    watch: {
      // 编辑器原子写入会留下临时目录，Windows 上监听会 EBUSY
      ignored: ['**/.*.tmpdir/**', '**/.shots/**', '**/dist/**'],
    },
  },
  build: {
    target: 'es2020',
    cssCodeSplit: false,
    assetsInlineLimit: 100_000_000,
  },
});
