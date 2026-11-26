import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// 构建时间戳，显示在 ⋯ 菜单里，用来判断手机/浏览器是不是还在跑旧版
const BUILD = new Date()
  .toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false })
  .replace(/\//g, '-');

// dev:   pnpm dev      ->  http://localhost:5173
// build: pnpm build    ->  单文件 dist/index.html，双击即可用
export default defineConfig({
  base: './',
  define: {
    __BUILD__: JSON.stringify(BUILD),
  },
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
