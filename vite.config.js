import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  base: './',
  build: {
    rollupOptions: { input: ['index.html', 'game.html', 'stickers.html'] }, // 首頁、遊戲頁、貼紙簿
  },
})
