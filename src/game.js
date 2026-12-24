// 遊戲頁入口：game.html?id=g01 ～ g12，只載入該款遊戲的程式與樣式。
import { createApp } from 'vue'
import 'bootstrap/dist/css/bootstrap-reboot.min.css'
import './shared/styles/main.scss'
import { findGame, homeUrl } from './shared/games'
import { getMascot } from './shared/mascot'

const apps = import.meta.glob('./games/*/App.vue')
const game = findGame(new URLSearchParams(location.search).get('id'))

async function open({ id, title, mascot }) {
  document.title = `Brain Play｜${title}`
  document.querySelector('link[rel="icon"]').href = getMascot(mascot).images.peek.src
  const { default: App } = await apps[`./games/${id}/App.vue`]()
  createApp(App).mount('#app')
}

if (game) open(game)
else location.replace(homeUrl) // 沒有這款遊戲就回首頁
