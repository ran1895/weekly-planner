import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';

createRoot(document.getElementById('root')!).render(<App />);

// PWA：仅浏览器里注册。file:// 双击打开、以及 Android 壳（资源已打包在 APK 内）都不需要
const inShell = typeof window !== 'undefined' && 'Capacitor' in window;
if (!inShell && 'serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      /* 注册失败不影响主流程 */
    });
  });
}
