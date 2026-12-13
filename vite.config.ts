import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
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
