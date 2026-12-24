<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { ArrowLeft, ArrowDown, ArrowUp, ArrowRight, RotateCcw, Undo2, Volume2, VolumeX, HelpCircle, X } from 'lucide-vue-next'
import { bear, preloadBear } from './mascot'

const difficulties = [
  { id: 'easy', label: '簡單', stars: '★', target: 1024, description: '輕鬆熱身' },
  { id: 'normal', label: '普通', stars: '★★', target: 2048, description: '經典挑戰' },
  { id: 'hard', label: '困難', stars: '★★★', target: 4096, description: '高手試試' },
]

const difficulty = ref('normal')
const target = computed(() => difficulties.find(item => item.id === difficulty.value).target)
const board = ref(Array(16).fill(0))
const score = ref(0)
const bestScore = ref(0)
const moves = ref(0)
const combo = ref(0)
const maxTile = computed(() => Math.max(...board.value))
const gameState = ref('ready') // ready | playing | won | lost
const showHelp = ref(false)
const soundOn = ref(false)
const mascotAction = ref('peek')
const mascotMessage = ref('一起動動腦！今天也來挑戰更大的數字吧！')
const history = ref([])
const touchStart = ref(null)
const mascot = computed(() => bear[mascotAction.value])

const bestKey = computed(() => `brain-play-g01-best-${difficulty.value}`)
const canUndo = computed(() => history.value.length > 0 && gameState.value === 'playing')
const progress = computed(() => Math.min(100, Math.round((maxTile.value / target.value) * 100)))

function readBest() {
  bestScore.value = Number(localStorage.getItem(bestKey.value) || 0)
}
watch(difficulty, readBest)

function emptyBoard() { return Array(16).fill(0) }
function addRandomTile(targetBoard = board.value) {
  const empty = targetBoard.map((v, i) => v === 0 ? i : -1).filter(i => i >= 0)
  if (!empty.length) return false
  const index = empty[Math.floor(Math.random() * empty.length)]
  targetBoard[index] = Math.random() < 0.9 ? 2 : 4
  return true
}

function startGame() {
  board.value = emptyBoard()
  score.value = 0
  moves.value = 0
  combo.value = 0
  history.value = []
  addRandomTile()
  addRandomTile()
  gameState.value = 'playing'
  mascotAction.value = 'cheer'
  mascotMessage.value = '出發！把相同的數字合在一起吧！'
}

function snapshot() {
  history.value.push({
    board: [...board.value],
    score: score.value,
    moves: moves.value,
    combo: combo.value,
  })
  if (history.value.length > 20) history.value.shift()
}

function undoMove() {
  if (!canUndo.value) return
  const previous = history.value.pop()
  board.value = previous.board
  score.value = previous.score
  moves.value = previous.moves
  combo.value = previous.combo
  mascotAction.value = 'think'
  mascotMessage.value = '沒問題，我們再試一次！'
}

function mergeLine(line) {
  const values = line.filter(Boolean)
  const result = []
  let gained = 0
  let merges = 0
  for (let i = 0; i < values.length; i++) {
    if (values[i] === values[i + 1]) {
      const merged = values[i] * 2
      result.push(merged)
      gained += merged
      merges += 1
      i += 1
    } else {
      result.push(values[i])
    }
  }
  while (result.length < 4) result.push(0)
  return { line: result, gained, merges }
}

function move(direction) {
  if (gameState.value !== 'playing') return
  const next = emptyBoard()
  let gained = 0
  let merges = 0

  for (let n = 0; n < 4; n++) {
    let indices = []
    if (direction === 'left') indices = [0,1,2,3].map(c => n * 4 + c)
    if (direction === 'right') indices = [3,2,1,0].map(c => n * 4 + c)
    if (direction === 'up') indices = [0,1,2,3].map(r => r * 4 + n)
    if (direction === 'down') indices = [3,2,1,0].map(r => r * 4 + n)

    const { line, gained: lineScore, merges: lineMerges } = mergeLine(indices.map(i => board.value[i]))
    indices.forEach((index, i) => { next[index] = line[i] })
    gained += lineScore
    merges += lineMerges
  }

  if (next.every((value, index) => value === board.value[index])) return

  snapshot()
  board.value = next
  score.value += gained
  moves.value += 1
  combo.value = merges > 0 ? combo.value + 1 : 0
  addRandomTile()

  if (score.value > bestScore.value) {
    bestScore.value = score.value
    localStorage.setItem(bestKey.value, String(bestScore.value))
  }

  if (board.value.some(value => value >= target.value)) {
    gameState.value = 'won'
    mascotAction.value = 'celebrate'
    mascotMessage.value = `太棒了！我們合成 ${target.value} 了！`
    return
  }

  if (!hasMoves()) {
    gameState.value = 'lost'
    mascotAction.value = 'comfort'
    mascotMessage.value = '已經很努力了！休息一下，再挑戰一次吧。'
    return
  }

  if (merges >= 2) {
    mascotAction.value = 'jump'
    mascotMessage.value = `連續合併好厲害！這次增加 ${gained} 分！`
  } else if (merges === 1) {
    mascotAction.value = 'cheer'
    mascotMessage.value = '合併成功！繼續保持！'
  } else {
    mascotAction.value = 'think'
    mascotMessage.value = '慢慢想，下一步怎麼走呢？'
  }
}

function hasMoves() {
  if (board.value.some(value => value === 0)) return true
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const i = r * 4 + c
      if (c < 3 && board.value[i] === board.value[i + 1]) return true
      if (r < 3 && board.value[i] === board.value[i + 4]) return true
    }
  }
  return false
}

function handleKeydown(event) {
  const map = {
    ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
    a: 'left', d: 'right', w: 'up', s: 'down',
  }
  const direction = map[event.key]
  if (direction && gameState.value === 'playing') {
    event.preventDefault()
    move(direction)
  }
  if (event.key === 'Escape') showHelp.value = false
}

function onTouchStart(event) {
  const touch = event.touches?.[0] || event
  touchStart.value = { x: touch.clientX, y: touch.clientY }
}
function onTouchEnd(event) {
  if (!touchStart.value) return
  const touch = event.changedTouches?.[0] || event
  const dx = touch.clientX - touchStart.value.x
  const dy = touch.clientY - touchStart.value.y
  touchStart.value = null
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return
  move(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'))
}

function tileClass(value) {
  return value ? `tile-${value}` : 'tile-empty'
}
function formatNumber(value) {
  return value.toLocaleString('en-US')
}
function chooseDifficulty(id) {
  if (gameState.value === 'playing' && !window.confirm('更改難度會重新開始目前遊戲，確定嗎？')) return
  difficulty.value = id
  resetToReady()
}
function goHome() {
  if (gameState.value === 'playing' && moves.value > 0 && !window.confirm('返回首頁會結束目前遊戲，確定嗎？')) return
  resetToReady()
}
function resetToReady() {
  gameState.value = 'ready'
  board.value = emptyBoard()
  score.value = 0
  moves.value = 0
  combo.value = 0
  history.value = []
  mascotAction.value = 'peek'
  mascotMessage.value = '選好難度了嗎？我們一起開始吧！'
}

onMounted(() => {
  readBest()
  preloadBear()
  window.addEventListener('keydown', handleKeydown)
})
onUnmounted(() => window.removeEventListener('keydown', handleKeydown))
</script>

<template>
  <main class="app-shell" :class="`is-${gameState}`">
    <section class="title-panel">
      <span class="game-tag">G01 · Brain Play</span>
      <i class="cloud cloud-a"></i><i class="cloud cloud-b"></i>

      <h1 class="logo" aria-label="數字合併王">
        <span aria-hidden="true" class="logo-text" data-text="數字合併王"><b>數</b><b>字</b><b>合</b><b>併</b><b>王</b></span>
      </h1>
      <p class="ribbon ribbon-red">合併數字，挑戰最高分！</p>

      <div class="hero-group">
      <div class="hero">
        <span class="dice dice-2">2</span><span class="dice dice-4">4</span>
        <span class="dice dice-8">8</span><span class="dice dice-16">16</span>
        <img class="hero-bear" :src="bear.wave.src" :alt="bear.wave.alt" />
      </div>

      <div class="title-actions">
        <button class="pill-button pill-yellow pill-large" @click="startGame">{{ gameState === 'ready' ? '開始遊戲' : '重新開始' }}</button>
        <button class="pill-button pill-green" @click="showHelp = true">遊戲說明</button>
      </div>
      </div>

      <div class="difficulty-panel">
        <h2 class="ribbon ribbon-purple">選擇難度</h2>
        <div class="difficulty-options">
          <button
            v-for="item in difficulties"
            :key="item.id"
            class="difficulty-card"
            :class="[`difficulty-${item.id}`, { active: difficulty === item.id }]"
            :aria-pressed="difficulty === item.id"
            @click="chooseDifficulty(item.id)"
          >
            <b>{{ item.label }}</b>
            <span class="difficulty-stars" aria-hidden="true">{{ item.stars }}</span>
            <small>{{ item.description }}</small>
            <em>目標 {{ item.target }}</em>
          </button>
        </div>
      </div>
    </section>

    <section class="game-panel">
      <header class="game-header">
        <button class="round-button" aria-label="返回首頁" @click="goHome"><ArrowLeft :size="22" /></button>
        <h2 class="game-name">G01 數字合併王</h2>
        <div class="header-actions">
          <button class="round-button" aria-label="遊戲說明" @click="showHelp = true"><HelpCircle :size="20" /></button>
          <button class="round-button" :aria-label="soundOn ? '關閉音效' : '開啟音效'" @click="soundOn = !soundOn"><Volume2 v-if="soundOn" :size="20" /><VolumeX v-else :size="20" /></button>
          <button class="round-button" aria-label="重新開始" @click="startGame"><RotateCcw :size="20" /></button>
        </div>
      </header>

      <div class="mascot-stage">
        <div class="mascot-slot">
          <img :key="mascotAction" class="bear-mascot" :class="`bear-${mascotAction}`" :src="mascot.src" :alt="mascot.alt" />
        </div>
        <div class="speech-bubble" aria-live="polite">
          <strong>聰聰熊：</strong>
          <span>{{ mascotMessage }}</span>
        </div>
        <span v-if="combo >= 2" class="combo-chip">連擊 x{{ combo }}</span>
      </div>

      <div class="play-card">
        <div class="stats-row">
          <div class="stat-card"><small>分數</small><strong>{{ formatNumber(score) }}</strong></div>
          <div class="stat-card"><small>最高分</small><strong>{{ formatNumber(bestScore) }}</strong></div>
          <div class="stat-card"><small>移動次數</small><strong>{{ moves }}</strong></div>
          <div class="stat-card stat-target"><small>目標</small><strong>{{ target }}</strong></div>
        </div>
        <div class="progress-track" role="progressbar" aria-label="目標進度" aria-valuemin="0" aria-valuemax="100" :aria-valuenow="progress"><span :style="{ width: `${progress}%` }"></span></div>

        <div class="board-wrap" @touchstart.passive="onTouchStart" @touchend.passive="onTouchEnd" @pointerdown="onTouchStart" @pointerup="onTouchEnd">
          <div class="game-board">
            <div v-for="(value, index) in board" :key="index" class="tile" :class="tileClass(value)">
              <span v-if="value" :key="value">{{ value }}</span>
            </div>
          </div>
          <div v-if="gameState === 'ready'" class="board-overlay">
            <div class="overlay-card">
              <img class="overlay-bear" :src="bear.peek.src" :alt="bear.peek.alt" />
              <h3>準備好了嗎？</h3>
              <p>和聰聰熊一起合併數字吧！</p>
              <button class="pill-button pill-yellow" @click="startGame">開始遊戲</button>
            </div>
          </div>
          <div v-else-if="gameState === 'won' || gameState === 'lost'" class="board-overlay">
            <div class="overlay-card">
              <img v-if="gameState === 'won'" class="overlay-bear" :src="bear.win.src" :alt="bear.win.alt" />
              <img v-else class="overlay-bear" :src="bear.lose.src" :alt="bear.lose.alt" />
              <h3 class="ribbon" :class="gameState === 'won' ? 'ribbon-red' : 'ribbon-blue'">{{ gameState === 'won' ? '太棒了！' : '再試一次！' }}</h3>
              <p>{{ gameState === 'won' ? `你成功合成 ${target}` : '數字已經沒有空間移動囉！' }}</p>
              <strong class="result-score"><small>本次分數</small>{{ formatNumber(score) }}</strong>
              <div class="overlay-actions">
                <button class="pill-button pill-yellow" @click="startGame">再玩一次</button>
                <button class="pill-button pill-blue" @click="goHome">返回首頁</button>
              </div>
            </div>
          </div>
        </div>

        <div class="tip-row">
          <p>💡 角落策略更容易合併更大的數字！</p>
          <button class="undo-button" :disabled="!canUndo" aria-label="撤銷上一步" @click="undoMove"><Undo2 :size="20" /> 撤銷</button>
        </div>
      </div>

      <div class="board-controls">
        <button class="arrow-button arrow-red" :disabled="gameState !== 'playing'" aria-label="向左" @click="move('left')"><ArrowLeft :stroke-width="3" /></button>
        <button class="arrow-button arrow-yellow" :disabled="gameState !== 'playing'" aria-label="向下" @click="move('down')"><ArrowDown :stroke-width="3" /></button>
        <button class="arrow-button arrow-green" :disabled="gameState !== 'playing'" aria-label="向上" @click="move('up')"><ArrowUp :stroke-width="3" /></button>
        <button class="arrow-button arrow-blue" :disabled="gameState !== 'playing'" aria-label="向右" @click="move('right')"><ArrowRight :stroke-width="3" /></button>
      </div>
      <p class="keyboard-hint">使用方向鍵或滑動棋盤，移動所有數字方塊</p>
    </section>

    <div v-if="showHelp" class="modal-backdrop" @click.self="showHelp = false">
      <section class="help-modal" role="dialog" aria-modal="true" aria-label="遊戲說明">
        <button class="round-button modal-close" aria-label="關閉" @click="showHelp = false"><X :size="20" /></button>
        <div class="help-heading">
          <img :src="bear.think.src" :alt="bear.think.alt" />
          <h2>遊戲說明</h2>
        </div>
        <ol>
          <li>使用方向鍵或手指滑動，移動所有數字方塊。</li>
          <li>兩個相同數字碰在一起，就會合併成更大的數字。</li>
          <li>每次移動後，棋盤會新增一個 2 或 4。</li>
          <li>達成本局目標數字即可過關；棋盤沒有空格且無法合併時，遊戲結束。</li>
        </ol>
        <button class="pill-button pill-yellow" @click="showHelp = false">知道了！</button>
      </section>
    </div>
  </main>
</template>
