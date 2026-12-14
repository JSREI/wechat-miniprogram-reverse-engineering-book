import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * GitHub Pages 部署在 https://<user>.github.io/<repo>/ 这样的子路径下，
 * 因此生产构建的 base 由环境变量注入；本地开发与预览保持 "/"。
 * 站点用 HashRouter，深链与刷新不依赖服务端重写，静态托管可直接工作。
 */
const base = process.env.VITE_BASE_PATH || '/';

export default defineConfig({
  base,
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
  },
  build: {
    // 单页教程站点：把体积较大的第三方依赖拆到独立 chunk，便于缓存
    chunkSizeWarningLimit: 600,
    rolldownOptions: {
      output: {
        advancedChunks: {
          groups: [
            { name: 'react', test: /node_modules\/\S*react(-dom|-router-dom)?\// },
            { name: 'markdown', test: /node_modules\/\S*(react-markdown|remark|micromark|mdast|unified)\S*/ },
            { name: 'prism', test: /node_modules\/\S*prism-react-renderer\S*/ },
          ],
        },
      },
    },
  },
});
