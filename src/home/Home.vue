<script setup>
import { onUnmounted, ref } from 'vue'
import { games, gameUrl, stickersUrl } from '../shared/games'
import { getMascot, groupPhoto } from '../shared/mascot'
import { readRewards, stickers } from '../shared/rewards'

const cards = games.map(game => ({ ...game, friend: getMascot(game.mascot) }))
const rewards = ref(readRewards())
// 按瀏覽器的上一頁回來時，更新星星
const refresh = () => { rewards.value = readRewards() }
window.addEventListener('pageshow', refresh)
onUnmounted(() => window.removeEventListener('pageshow', refresh))
</script>

<template>
  <main class="home">
    <header class="hero">
      <h1>Brain Play</h1>
      <p>和好朋友們一起動動腦！</p>
      <a class="sticker-link" :href="stickersUrl"><b aria-hidden="true">★</b> {{ rewards.stars }} 顆星星<span>貼紙簿 {{ rewards.owned.length }} / {{ stickers.length }} →</span></a>
      <img class="group-photo" :src="groupPhoto" width="2080" height="900" alt="樂樂龍、甜甜兔、聰聰熊和咪咪貓在草地上的合照" />
    </header>

    <section aria-labelledby="games-title">
      <h2 id="games-title">選一個遊戲吧</h2>
      <ul class="game-grid">
        <li v-for="game in cards" :key="game.id">
          <a class="game-card" :class="`theme-${game.color}`" :href="gameUrl(game.id)">
            <img :src="game.friend.images.wave.src" alt="" loading="lazy" />
            <span class="card-text">
              <strong>{{ game.title }}</strong>
              <span>{{ game.subtitle }}</span>
            </span>
          </a>
        </li>
      </ul>
    </section>
  </main>
</template>
