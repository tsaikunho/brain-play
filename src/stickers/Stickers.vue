<script setup>
import { computed, nextTick, onUnmounted, ref } from 'vue'
import { homeUrl } from '../shared/games'
import { useKeydown } from '../shared/input'
import { groupPhoto } from '../shared/mascot'
import { albums, buySticker, FIRST_WIN, readRewards, stickers } from '../shared/rewards'
import { play } from '../shared/sound'

const rewards = ref(readRewards())
const chosen = ref(null) // 視窗中的貼紙
const fresh = ref(false) // 剛剛換到
const closeButton = ref(null)
let opener = null

const has = id => rewards.value.owned.includes(id)
const count = album => album.stickers.filter(item => has(item.id)).length
const complete = computed(() => rewards.value.owned.length === stickers.length)
const lacking = item => Math.max(0, item.price - rewards.value.stars)

async function open(item, event) {
  opener = event.currentTarget
  chosen.value = item
  fresh.value = false
  await nextTick()
  closeButton.value.focus()
}
function close() {
  chosen.value = null
  opener?.focus()
}
function buy() {
  fresh.value = buySticker(chosen.value.id)
  rewards.value = readRewards()
  if (!fresh.value) return
  play('win')
  closeButton.value.focus()
}

useKeydown(event => { if (event.key === 'Escape' && chosen.value) close() })
// 按瀏覽器的上一頁回來時，更新星星
const refresh = () => { rewards.value = readRewards() }
window.addEventListener('pageshow', refresh)
onUnmounted(() => window.removeEventListener('pageshow', refresh))
</script>

<template>
  <main class="album-page">
    <header class="album-header">
      <a class="back-link" :href="homeUrl">← 回首頁</a>
      <h1>貼紙簿</h1>
      <p class="wallet">
        <span class="star-count"><b aria-hidden="true">★</b> {{ rewards.stars }} 顆星星</span>
        <span>收集了 {{ rewards.owned.length }} / {{ stickers.length }} 張</span>
      </p>
      <p class="how">玩遊戲過關就能得到星星，選一張喜歡的貼紙換回家！每款遊戲每天第一次過關，多送 {{ FIRST_WIN }} 顆。</p>
    </header>

    <section v-if="complete" class="all-done">
      <img :src="groupPhoto" width="2080" height="900" alt="樂樂龍、甜甜兔、聰聰熊和咪咪貓在草地上的合照" />
      <h2>全部收集完成！謝謝你陪我們一起動動腦！</h2>
    </section>

    <section v-for="album in albums" :key="album.id" class="album" :class="`theme-${album.color}`" :aria-labelledby="`album-${album.id}`">
      <h2 :id="`album-${album.id}`">{{ album.name }} <small>{{ count(album) === album.stickers.length ? '★ 全部收集到了！' : `${count(album)} / ${album.stickers.length}` }}</small></h2>
      <ul>
        <li v-for="item in album.stickers" :key="item.id">
          <button class="sticker" :class="{ owned: has(item.id), ready: !has(item.id) && !lacking(item) }" :aria-label="has(item.id) ? `${item.name}，已收集` : `${item.name}，${item.price} 顆星星`" @click="open(item, $event)">
            <img :src="item.src" alt="" loading="lazy" />
            <span v-if="!has(item.id)" class="price"><b aria-hidden="true">★</b> {{ item.price }}</span>
          </button>
        </li>
      </ul>
    </section>

    <div v-if="chosen" class="sticker-backdrop" @click.self="close">
      <section class="sticker-card" role="dialog" aria-modal="true" :aria-label="chosen.name">
        <div class="big-sticker" :class="{ owned: has(chosen.id), fresh }"><img :src="chosen.src" alt="" /></div>
        <h2>{{ chosen.name }}</h2>
        <p aria-live="polite">
          <template v-if="fresh">換到了！已經貼進貼紙簿。</template>
          <template v-else-if="has(chosen.id)">這張是你的貼紙！</template>
          <template v-else-if="lacking(chosen)">要 {{ chosen.price }} 顆星星，還差 {{ lacking(chosen) }} 顆，再去玩一局吧！</template>
          <template v-else>要用 {{ chosen.price }} 顆星星換這張嗎？你有 {{ rewards.stars }} 顆。</template>
        </p>
        <div class="card-actions">
          <button v-if="!has(chosen.id) && !lacking(chosen)" class="card-button buy" @click="buy">換這張</button>
          <a v-else-if="!has(chosen.id)" class="card-button buy" :href="homeUrl">去玩遊戲</a>
          <button ref="closeButton" class="card-button" @click="close">{{ has(chosen.id) ? '好' : '先不要' }}</button>
        </div>
      </section>
    </div>
  </main>
</template>
