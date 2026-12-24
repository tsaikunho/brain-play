<script setup>
// Brain Play 共用外框：首頁、遊戲面板、角色對話、開始／結算視窗與說明視窗。
// 版面與互動沿用 G01 V0.2.0；各遊戲只需提供棋盤（slot）與遊戲邏輯。
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { ArrowLeft, RotateCcw, Volume2, VolumeX, HelpCircle, X } from 'lucide-vue-next'
import { mascot, mascotName, preloadMascot } from '../mascot'
import { soundOn, toggleSound } from '../sound'

const props = defineProps({
  game: { type: Object, required: true }, // { code, title, subtitle, theme, deco, help, readyText }
  state: { type: String, required: true }, // ready | playing | won | lost
  action: { type: String, default: 'peek' },
  message: { type: String, default: '' },
  difficulties: { type: Array, required: true },
  difficulty: { type: String, required: true },
  stats: { type: Array, default: () => [] }, // [{ label, value, accent }]
  progress: { type: Number, default: null },
  result: { type: Object, default: () => ({}) }, // { title, text, items:[{label,value}], stars, badge }
  chip: { type: String, default: '' },
  dirty: { type: Boolean, default: false }, // 遊戲中已有操作，離開前需確認
})
const emit = defineEmits(['start', 'reset', 'update:difficulty', 'help'])

const showHelp = ref(false)
const current = computed(() => mascot[props.action] || mascot.peek)
const titleChars = computed(() => [...props.game.title])
const won = computed(() => props.state === 'won')

function setHelp(value) {
  showHelp.value = value
  emit('help', value)
}
function chooseDifficulty(id) {
  if (id === props.difficulty) return
  if (props.state === 'playing' && props.dirty && !window.confirm('更改難度會重新開始目前遊戲，確定嗎？')) return
  emit('update:difficulty', id)
  emit('reset')
}
function goHome() {
  if (props.state === 'playing' && props.dirty && !window.confirm('返回首頁會結束目前遊戲，確定嗎？')) return
  emit('reset')
}
function restart() {
  if (props.state === 'playing' && props.dirty && !window.confirm('要重新開始這一局嗎？')) return
  emit('start')
}
function onKeydown(event) {
  if (event.key === 'Escape' && showHelp.value) setHelp(false)
}

onMounted(() => {
  preloadMascot()
  window.addEventListener('keydown', onKeydown)
})
onUnmounted(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <main class="app-shell" :class="[`is-${state}`, `theme-${game.theme}`]">
    <section class="title-panel">
      <span class="game-tag">{{ game.code }} · Brain Play</span>
      <i class="cloud cloud-a"></i><i class="cloud cloud-b"></i>

      <h1 class="logo" :aria-label="game.title">
        <span aria-hidden="true" class="logo-text" :data-text="game.title"><b v-for="(char, i) in titleChars" :key="i">{{ char }}</b></span>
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
          <button class="pill-button pill-yellow pill-large" @click="emit('start')">{{ state === 'ready' ? '開始遊戲' : '重新開始' }}</button>
          <button class="pill-button pill-green" @click="setHelp(true)">遊戲說明</button>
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
        <button class="round-button" aria-label="返回首頁" @click="goHome"><ArrowLeft :size="22" /></button>
        <h2 class="game-name">{{ game.code }} {{ game.title }}</h2>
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
              <button class="pill-button pill-yellow" @click="emit('start')">開始遊戲</button>
            </div>
          </div>
          <div v-else-if="state === 'won' || state === 'lost'" class="board-overlay">
            <div class="overlay-card">
              <img class="overlay-mascot" :src="won ? mascot.win.src : mascot.lose.src" :alt="won ? mascot.win.alt : mascot.lose.alt" />
              <h3 class="ribbon" :class="won ? 'ribbon-red' : 'ribbon-blue'">{{ result.title || (won ? '太棒了！' : '再試一次！') }}</h3>
              <p v-if="result.text">{{ result.text }}</p>
              <p v-if="result.stars !== undefined" class="result-stars" :aria-label="`${result.stars} 顆星`">
                <span v-for="n in 3" :key="n" :class="{ off: n > result.stars }">★</span>
              </p>
              <strong v-if="result.badge" class="result-badge">{{ result.badge }}</strong>
              <div v-if="result.items?.length" class="result-items">
                <div v-for="item in result.items" :key="item.label" class="result-item"><small>{{ item.label }}</small><strong>{{ item.value }}</strong></div>
              </div>
              <div class="overlay-actions">
                <button class="pill-button pill-yellow" @click="emit('start')">{{ result.again || '再玩一次' }}</button>
                <button class="pill-button pill-blue" @click="emit('reset')">返回首頁</button>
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
