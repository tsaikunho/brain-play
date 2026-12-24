<script setup>
import { games, gameUrl } from '../shared/games'
import { getMascot, groupPhoto } from '../shared/mascot'

const cards = games.map(game => ({ ...game, friend: getMascot(game.mascot) }))
</script>

<template>
  <main class="home">
    <header class="hero">
      <h1>Brain Play</h1>
      <p>和四位好朋友一起動動腦！</p>
      <img class="group-photo" :src="groupPhoto" width="2080" height="900" alt="樂樂龍、甜甜兔、聰聰熊和咪咪貓在草地上的合照" />
    </header>

    <section aria-labelledby="games-title">
      <h2 id="games-title">選一個遊戲吧</h2>
      <ul class="game-grid">
        <li v-for="game in cards" :key="game.id">
          <a class="game-card" :class="`theme-${game.color}`" :href="gameUrl(game.id)">
            <img :src="game.friend.images.peek.src" alt="" loading="lazy" />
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
