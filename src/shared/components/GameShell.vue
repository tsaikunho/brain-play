<script setup>
// Brain Play 共用外框：首頁、遊戲面板、角色對話、開始／結算視窗與說明視窗。
// 各遊戲只需提供棋盤（slot）與遊戲邏輯；標題、角色與配色由 shared/games.js 決定。
import { computed, onMounted, ref, watch } from 'vue'
import { ArrowLeft, RotateCcw, Volume2, VolumeX, HelpCircle, X } from 'lucide-vue-next'
import DailyButton from './DailyButton.vue'
import { useAdvice } from '../advice'
import { getMascot, preloadMascot } from '../mascot'
import { homeUrl, stickersUrl } from '../games'
import { useKeydown } from '../input'
import { earnStars } from '../rewards'
import { soundOn, toggleSound } from '../sound'

const props = defineProps({
  session: { type: Object, required: true }, // useGame() 的回傳值
  stats: { type: Array, default: () => [] }, // [{ label, value, accent }]
  progress: { type: Number, default: null },
  result: { type: Object, default: () => ({}) }, // { title, text, items:[{label,value}], stars, badge, again }
  chip: { type: String, default: '' },
  dirty: { type: Boolean, default: false }, // 遊戲中已有操作，離開前需確認
  daily: { type: Object, default: null }, // useDaily() 的回傳值；有給就會加上「今日挑戰」
  hideResult: { type: Boolean, default: false }, // 結束後想讓玩家看棋盤時，先收起結算視窗
})
const emit = defineEmits(['start', 'reset'])

const { game, difficulties, difficulty, state, action, message, isBest, toggleHelp } = props.session
const { name: mascotName, images: mascot } = getMascot(game.mascot)
const showHelp = ref(false)
const current = computed(() => mascot[action.value])
const won = computed(() => state.value === 'won')
// 沒有自訂星星的遊戲：過關 2 顆，破紀錄 3 顆
const stars = computed(() => props.result.stars ?? (won.value ? (isBest.value ? 3 : 2) : undefined))
const reward = ref(null) // 這一局得到的星星
const { advice, ...track } = useAdvice(game.code.toLowerCase(), difficulties, difficulty)
watch(state, now => {
  reward.value = now === 'won' ? earnStars(game.code.toLowerCase(), stars.value) : null
  if (now === 'won') track.won(stars.value)
  if (now === 'lost') track.lost()
})

function setHelp(value) {
  showHelp.value = value
  toggleHelp(value)
}
// 每日挑戰：開始前先切換亂數，再請遊戲出題
const isDaily = computed(() => Boolean(props.daily?.isDaily.value))
const dailyDone = computed(() => (props.daily?.dailyBest.value === undefined ? '' : `${props.daily.dailyBest.value} ${props.daily.unit}`))
function start(today = false) {
  if (advice.value && state.value !== 'playing') track.clear() // 看到建議但沒有換，先不再提醒
  props.daily?.openDaily(today)
  emit('start')
}
function reset() {
  props.daily?.openDaily(false)
  emit('reset')
}
const resultText = computed(() => (isDaily.value && won.value ? `今日挑戰 ${props.daily.dailyScore.value} ${props.daily.unit}，今天最佳 ${dailyDone.value}！` : props.result.text))
// 遊戲中已有操作時，先確認再離開
const confirmLeave = text => state.value !== 'playing' || !props.dirty || window.confirm(text)

// 依建議換難度：回到開始畫面，看清楚新難度再開始
function takeAdvice() {
  const { id } = advice.value
  track.clear()
  difficulty.value = id
  reset()
}
// 中途放棄（重新開始或離開）
function giveUp() {
  if (state.value === 'playing' && props.dirty) track.gaveUp()
}
function chooseDifficulty(id) {
  if (id === difficulty.value || !confirmLeave('更改難度會重新開始目前遊戲，確定嗎？')) return
  difficulty.value = id
  reset()
}
// 遊戲中先回到難度選擇；已在難度選擇時回到首頁
function goBack() {
  if (state.value === 'ready') location.assign(homeUrl)
  else if (confirmLeave('返回難度選擇會結束目前遊戲，確定嗎？')) {
    giveUp()
    reset()
  }
}
function restart() {
  if (!confirmLeave('要重新開始這一局嗎？')) return
  giveUp()
  start()
}
function onKeydown(event) {
  if (event.key === 'Escape' && showHelp.value) setHelp(false)
}

useKeydown(onKeydown)
onMounted(() => preloadMascot(game.mascot))
</script>

<template>
  <main class="app-shell" :class="[`is-${state}`, `theme-${game.theme}`]">
    <section class="title-panel">
      <a class="game-tag" :href="homeUrl">← 回首頁</a>
      <i class="cloud cloud-a"></i><i class="cloud cloud-b"></i>

      <h1 class="logo" :aria-label="game.title">
        <span aria-hidden="true" class="logo-text" :data-text="game.title"><b v-for="(char, i) in game.title" :key="i">{{ char }}</b></span>
      </h1>
      <p class="ribbon ribbon-red">{{ game.subtitle }}</p>

      <div class="hero-group">
        <div class="hero">
          <span v-for="(item, i) in game.deco" :key="i" class="deco" :class="[`deco-${i}`, `bg-${item.color}`]" aria-hidden="true">
            <component :is="item.icon" v-if="item.icon" :stroke-width="2.6" />
            <template v-else>{{ item.text }}</template>
          </span>
          <img class="hero-mascot" :src="mascot.wave.src" :alt="mascot.wave.alt" />
        </div>

        <div class="title-actions">
          <button class="pill-button pill-yellow pill-large" @click="start()">{{ state === 'ready' ? '開始遊戲' : '重新開始' }}</button>
          <button class="pill-button pill-green" @click="setHelp(true)">遊戲說明</button>
          <button v-if="advice && state === 'ready'" class="pill-button advice-button" @click="takeAdvice">{{ advice.text }} →</button>
          <DailyButton v-if="daily && state === 'ready'" :done="dailyDone" @click="start(true)" />
          <slot name="title-actions" />
        </div>
      </div>

      <div class="difficulty-panel">
        <h2 class="ribbon ribbon-purple">選擇難度</h2>
        <div class="difficulty-options">
          <button
            v-for="(item, i) in difficulties"
            :key="item.id"
            class="difficulty-card"
            :class="[`difficulty-${i}`, { active: difficulty === item.id }]"
            :aria-pressed="difficulty === item.id"
            @click="chooseDifficulty(item.id)"
          >
            <b>{{ item.label }}</b>
            <span class="difficulty-stars" aria-hidden="true">{{ '★'.repeat(i + 1) }}</span>
            <small>{{ item.description }}</small>
            <em>{{ item.detail }}</em>
          </button>
        </div>
      </div>
    </section>

    <section class="game-panel">
      <header class="game-header">
        <button class="round-button" :aria-label="state === 'ready' ? '返回首頁' : '返回難度選擇'" @click="goBack"><ArrowLeft :size="22" /></button>
        <h2 class="game-name">{{ isDaily ? '今日挑戰' : game.code }} {{ game.title }}</h2>
        <div class="header-actions">
          <button class="round-button" aria-label="遊戲說明" @click="setHelp(true)"><HelpCircle :size="20" /></button>
          <button class="round-button" :aria-label="soundOn ? '關閉音效' : '開啟音效'" @click="toggleSound"><Volume2 v-if="soundOn" :size="20" /><VolumeX v-else :size="20" /></button>
          <button class="round-button" aria-label="重新開始" @click="restart"><RotateCcw :size="20" /></button>
        </div>
      </header>

      <div class="mascot-stage">
        <div class="mascot-slot">
          <img :key="current.src + action" class="stage-mascot" :src="current.src" :alt="current.alt" />
        </div>
        <div class="speech-bubble" aria-live="polite">
          <strong>{{ mascotName }}：</strong>
          <span>{{ message }}</span>
        </div>
        <span v-if="chip" :key="chip" class="stage-chip">{{ chip }}</span>
      </div>

      <div class="play-card">
        <div v-if="stats.length" class="stats-row" :style="{ '--cols': stats.length }">
          <div v-for="item in stats" :key="item.label" class="stat-card" :class="{ 'stat-accent': item.accent }">
            <small>{{ item.label }}</small><strong>{{ item.value }}</strong>
          </div>
        </div>
        <div v-if="progress !== null" class="progress-track" role="progressbar" aria-label="目標進度" aria-valuemin="0" aria-valuemax="100" :aria-valuenow="progress"><span :style="{ width: `${progress}%` }"></span></div>

        <div class="board-area">
          <slot name="board" />

          <div v-if="state === 'ready'" class="board-overlay">
            <div class="overlay-card">
              <img class="overlay-mascot" :src="mascot.peek.src" :alt="mascot.peek.alt" />
              <h3 class="ribbon ribbon-blue">準備好了嗎？</h3>
              <p>{{ game.readyText }}</p>
              <button class="pill-button pill-yellow" @click="start()">開始遊戲</button>
            </div>
          </div>
          <div v-else-if="(state === 'won' || state === 'lost') && !hideResult" class="board-overlay">
            <div class="overlay-card">
              <img class="overlay-mascot" :src="won ? mascot.win.src : mascot.lose.src" :alt="won ? mascot.win.alt : mascot.lose.alt" />
              <h3 class="ribbon" :class="won ? 'ribbon-red' : 'ribbon-blue'">{{ result.title || (won ? '太棒了！' : '再試一次！') }}</h3>
              <p v-if="resultText">{{ resultText }}</p>
              <p v-if="stars !== undefined" class="result-stars" :aria-label="`${stars} 顆星`">
                <span v-for="n in 3" :key="n" :class="{ off: n > stars }">★</span>
              </p>
              <strong v-if="result.badge" class="result-badge">{{ result.badge }}</strong>
              <div v-if="result.items?.length" class="result-items">
                <div v-for="item in result.items" :key="item.label" class="result-item"><small>{{ item.label }}</small><strong>{{ item.value }}</strong></div>
              </div>
              <a v-if="reward" class="reward-link" :href="stickersUrl">得到 {{ reward.gained + reward.bonus }} 顆星星{{ reward.bonus ? `（今天首次過關 +${reward.bonus}）` : '' }}<br />共 {{ reward.stars }} 顆，去換貼紙 →</a>
              <button v-if="advice" class="pill-button advice-button" @click="takeAdvice">{{ advice.text }} →</button>
              <div class="overlay-actions">
                <button class="pill-button pill-yellow" @click="start()">{{ isDaily ? '玩新的一局' : result.again || '再玩一次' }}</button>
                <slot name="result-actions" />
                <a class="pill-button pill-blue" :href="homeUrl">返回首頁</a>
              </div>
            </div>
          </div>
        </div>

        <div class="tip-row">
          <p>💡 {{ game.tip }}</p>
          <div class="tip-actions"><slot name="tip-actions" /></div>
        </div>
      </div>

      <slot name="controls" />
    </section>

    <div v-if="showHelp" class="modal-backdrop" @click.self="setHelp(false)">
      <section class="help-modal" role="dialog" aria-modal="true" aria-label="遊戲說明">
        <button class="round-button modal-close" aria-label="關閉" @click="setHelp(false)"><X :size="20" /></button>
        <div class="help-heading">
          <img :src="mascot.think.src" :alt="mascot.think.alt" />
          <h2>遊戲說明</h2>
        </div>
        <ol>
          <li v-for="line in game.help" :key="line">{{ line }}</li>
        </ol>
        <button class="pill-button pill-yellow" @click="setHelp(false)">知道了！</button>
      </section>
    </div>
  </main>
</template>
