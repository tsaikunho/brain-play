<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { ArrowLeft, ArrowDown, ArrowUp, ArrowRight, Target } from 'lucide-vue-next'
import GameShell from './components/GameShell.vue'
import { useTimer, formatTime } from './timer'
import { readBest, saveBest } from './storage'
import { play } from './sound'

const game = {
  code: 'G03',
  title: '數字華容道',
  subtitle: '移動方塊，將數字排列正確！',
  theme: 'blue',
  readyText: '和聰聰熊一起把數字排整齊吧！',
  tip: '先排好第一排，再排第一列，會比較簡單！',
  deco: [{ text: '1', color: 'purple' }, { text: '2', color: 'blue' }, { text: '3', color: 'orange' }, { text: '4', color: 'green' }],
  help: [
    '點一下空格旁邊的數字方塊，它就會滑進空格。',
    '同一排或同一列的方塊，可以一次推動好幾個。',
    '也可以用方向鍵、滑動或下方的方向按鈕移動。',
    '把數字從 1 開始依序排好，空格留在右下角就過關！',
  ],
}

const difficulties = [
  { id: 'easy', label: '簡單', description: '輕鬆熱身', detail: '3×3 棋盤', size: 3 },
  { id: 'normal', label: '普通', description: '經典挑戰', detail: '4×4 棋盤', size: 4 },
  { id: 'hard', label: '困難', description: '高手試試', detail: '5×5 棋盤', size: 5 },
]

const difficulty = ref('normal')
const size = computed(() => difficulties.find(d => d.id === difficulty.value).size)
const tiles = ref([])
const state = ref('ready')
const action = ref('peek')
const message = ref('一起動動腦！把數字排整齊吧！')
const moves = ref(0)
const showGoal = ref(false)
const isBest = ref(false)
const lastCorrect = ref(0)
const firstRowDone = ref(false)
const touchStart = ref(null)

const timer = useTimer()
const bestKey = computed(() => `brain-play-g03-best-${difficulty.value}`)
const best = ref(readBest(bestKey.value))
const solved = computed(() => Array.from({ length: size.value ** 2 }, (_, i) => (i + 1) % size.value ** 2))
const correct = computed(() => tiles.value.filter((v, i) => v && v === i + 1).length)
const progress = computed(() => Math.round((correct.value / (size.value ** 2 - 1)) * 100))

const stats = computed(() => [
  { label: '步數', value: moves.value },
  { label: '時間', value: formatTime(timer.seconds.value) },
  { label: '最少步數', value: best.value ?? '--' },
  { label: '排對', value: `${correct.value}/${size.value ** 2 - 1}`, accent: true },
])
const result = computed(() => ({
  title: '恭喜過關！', text: '數字全部排好了！', badge: isBest.value ? '新紀錄！' : '',
  items: [{ label: '步數', value: moves.value }, { label: '時間', value: formatTime(timer.seconds.value) }],
}))

function say(a, text) { action.value = a; message.value = text }

function neighbours(index, n = size.value) {
  const r = Math.floor(index / n), c = index % n, list = []
  if (r > 0) list.push(index - n)
  if (r < n - 1) list.push(index + n)
  if (c > 0) list.push(index - 1)
  if (c < n - 1) list.push(index + 1)
  return list
}

// 從完成狀態隨機走空格，保證一定有解
function shuffled(n) {
  const board = Array.from({ length: n * n }, (_, i) => (i + 1) % (n * n))
  let blank = n * n - 1, prev = -1
  const steps = n * n * 25
  for (let s = 0; s < steps; s++) {
    const options = neighbours(blank, n).filter(i => i !== prev)
    const next = options[Math.floor(Math.random() * options.length)]
    ;[board[blank], board[next]] = [board[next], board[blank]]
    prev = blank
    blank = next
  }
  const done = board.every((v, i) => v === (i + 1) % (n * n))
  return done ? shuffled(n) : board
}

function startGame() {
  tiles.value = shuffled(size.value)
  moves.value = 0
  isBest.value = false
  showGoal.value = false
  lastCorrect.value = correct.value
  firstRowDone.value = tiles.value.slice(0, size.value).every((v, i) => v === i + 1)
  timer.reset()
  timer.start()
  state.value = 'playing'
  say('cheer', '出發！點空格旁邊的方塊移動看看！')
}

function slide(index) {
  if (state.value !== 'playing') return
  const n = size.value
  const blank = tiles.value.indexOf(0)
  const br = Math.floor(blank / n), bc = blank % n, r = Math.floor(index / n), c = index % n
  if (index === blank || (r !== br && c !== bc)) {
    play('bad')
    return say('think', '要選和空格同一排或同一列的方塊喔！')
  }
  const step = r === br ? (c > bc ? 1 : -1) : (r > br ? n : -n)
  const board = [...tiles.value]
  for (let i = blank; i !== index; i += step) board[i] = board[i + step]
  board[index] = 0
  tiles.value = board
  moves.value += 1
  play('tap')
  afterMove()
}

function afterMove() {
  if (correct.value === size.value ** 2 - 1) return finish()
  const n = size.value
  const firstRow = tiles.value.slice(0, n).every((v, i) => v === i + 1)
  if (firstRow && !firstRowDone.value) {
    play('combo')
    say('jump', '第一排排好了！好厲害！')
  } else if (correct.value > lastCorrect.value) {
    say('cheer', `又排對一個！現在有 ${correct.value} 個在正確位置。`)
  } else if (moves.value % 12 === 0) {
    say('think', '慢慢想，先把小的數字排好吧！')
  }
  firstRowDone.value = firstRow
  lastCorrect.value = correct.value
}

function finish() {
  timer.stop()
  isBest.value = saveBest(bestKey.value, moves.value, true)
  best.value = readBest(bestKey.value)
  state.value = 'won'
  play('win')
  say('celebrate', `太棒了！只用了 ${moves.value} 步！`)
}

// 方向代表方塊移動的方向：向左＝空格右邊的方塊往左移
function move(direction) {
  if (state.value !== 'playing') return
  const n = size.value
  const blank = tiles.value.indexOf(0)
  const r = Math.floor(blank / n), c = blank % n
  const target = { left: c < n - 1 ? blank + 1 : -1, right: c > 0 ? blank - 1 : -1, up: r < n - 1 ? blank + n : -1, down: r > 0 ? blank - n : -1 }[direction]
  if (target >= 0) slide(target)
}

function onKeydown(event) {
  const map = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', a: 'left', d: 'right', w: 'up', s: 'down' }
  if (map[event.key] && state.value === 'playing') {
    event.preventDefault()
    move(map[event.key])
  }
}
function onTouchStart(event) {
  const t = event.touches?.[0] || event
  touchStart.value = { x: t.clientX, y: t.clientY }
}
function onTouchEnd(event) {
  if (!touchStart.value) return
  const t = event.changedTouches?.[0] || event
  const dx = t.clientX - touchStart.value.x, dy = t.clientY - touchStart.value.y
  touchStart.value = null
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 30) return
  move(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'))
}

function resetToReady() {
  timer.reset()
  state.value = 'ready'
  tiles.value = solved.value
  moves.value = 0
  showGoal.value = false
  best.value = readBest(bestKey.value)
  say('peek', '選好棋盤大小了嗎？我們一起開始吧！')
}
function onHelp(open) {
  if (state.value !== 'playing') return
  open ? timer.stop() : timer.start()
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => window.removeEventListener('keydown', onKeydown))
resetToReady()
</script>

<template>
  <GameShell
    v-model:difficulty="difficulty"
    :game="game" :state="state" :action="action" :message="message" :difficulties="difficulties"
    :stats="stats" :progress="progress" :result="result" :dirty="moves > 0"
    @start="startGame" @reset="resetToReady" @help="onHelp"
  >
    <template #board>
      <div class="slide-wrap" @touchstart.passive="onTouchStart" @touchend.passive="onTouchEnd">
        <div class="slide-board" :style="{ '--n': size }">
          <button
            v-for="(value, index) in tiles" :key="value" class="slide-tile"
            :class="{ blank: !value, correct: value && value === index + 1 }"
            :disabled="!value || state !== 'playing'"
            :aria-label="value ? `數字 ${value}` : '空格'"
            @click="slide(index)"
          >{{ value || '' }}</button>
        </div>
        <div v-if="showGoal" class="goal-board" :style="{ '--n': size }" aria-label="目標排列">
          <span v-for="value in solved" :key="value" :class="{ blank: !value }">{{ value || '' }}</span>
        </div>
      </div>
    </template>
    <template #tip-actions>
      <button class="chip-button" :aria-pressed="showGoal" @click="showGoal = !showGoal"><Target :size="18" /> {{ showGoal ? '收起' : '目標' }}</button>
    </template>
    <template #controls>
      <div class="board-controls">
        <button class="arrow-button arrow-red" :disabled="state !== 'playing'" aria-label="向左" @click="move('left')"><ArrowLeft :stroke-width="3" /></button>
        <button class="arrow-button arrow-yellow" :disabled="state !== 'playing'" aria-label="向下" @click="move('down')"><ArrowDown :stroke-width="3" /></button>
        <button class="arrow-button arrow-green" :disabled="state !== 'playing'" aria-label="向上" @click="move('up')"><ArrowUp :stroke-width="3" /></button>
        <button class="arrow-button arrow-blue" :disabled="state !== 'playing'" aria-label="向右" @click="move('right')"><ArrowRight :stroke-width="3" /></button>
      </div>
      <p class="keyboard-hint">點方塊、使用方向鍵或滑動棋盤，把方塊推進空格</p>
    </template>
  </GameShell>
</template>
