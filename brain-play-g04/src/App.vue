<script setup>
import { computed, ref } from 'vue'
import { Search, Heart, Lightbulb, Eye } from 'lucide-vue-next'
import GameShell from './components/GameShell.vue'
import SceneArt from './components/SceneArt.vue'
import { useTimer, formatTime } from './timer'
import { readBest, saveBest, shuffle, randInt } from './storage'
import { play } from './sound'

const game = {
  code: 'G04',
  title: '大家來找碴',
  subtitle: '找出兩張圖片的不同處！',
  theme: 'yellow',
  readyText: '和咪咪貓一起當小偵探吧！',
  tip: '一區一區慢慢比對，看看顏色、大小和有沒有少東西！',
  deco: [{ icon: Search, color: 'blue' }, { icon: Eye, color: 'purple' }, { icon: Heart, color: 'pink' }, { text: '?', color: 'orange' }],
  help: [
    '上下兩張圖片幾乎一樣，但下面那張有幾個地方不同。',
    '找到不同的地方，直接點一下（上下兩張都可以點）。',
    '點錯會失去一顆愛心，愛心用完或時間到就結束。',
    '找出全部不同處就過關！卡關時可以按「提示」。',
  ],
}

const difficulties = [
  { id: 'easy', label: '簡單', description: '3 個不同處', detail: '90 秒', diffs: 3, time: 90, sizeK: 1.45 },
  { id: 'normal', label: '普通', description: '5 個不同處', detail: '100 秒', diffs: 5, time: 100, sizeK: 1.35 },
  { id: 'hard', label: '困難', description: '7 個不同處', detail: '120 秒', diffs: 7, time: 120, sizeK: 1.28 },
]
const HEARTS = 5
const HINTS = 2
const palette = {
  house: ['#f4c27a', '#f7a8a0', '#a8d0f0', '#c9b6e8', '#f9e08b'],
  tree: ['#6db34b', '#4f9a45', '#93c95b', '#3d8f6a'],
  sun: ['#ffc531', '#ff9f43'],
  cloud: ['#ffffff', '#e3eefb'],
  flower: ['#f28db2', '#f6c344', '#b48ee0', '#ff8a65', '#6fb6f0'],
  balloon: ['#ef6b6b', '#5aa0e6', '#f5b335', '#9b7ad8', '#5cbf7a'],
  mushroom: ['#e65b5b', '#f39c3d', '#a77bd6'],
  star: ['#ffd23f', '#ff9ec2', '#8fd0ff'],
  kite: ['#ef6b6b', '#5aa0e6', '#9b7ad8', '#3fbf9f'],
  car: ['#ef6b6b', '#5aa0e6', '#f5b335', '#5cbf7a'],
  bird: ['#6b5a52', '#4a7dc0'],
}
const second = { house: ['#d9534f', '#b5651d', '#7c66b3', '#4a7dc0'], tree: ['#e94f4f', '#ffb347'], flower: ['#ffd84d', '#fff3c4'], kite: ['#f5b335', '#ef6b6b'] }
const pick = list => list[Math.floor(Math.random() * list.length)]

const difficulty = ref('easy')
const level = computed(() => difficulties.find(d => d.id === difficulty.value))
const state = ref('ready')
const action = ref('peek')
const message = ref('仔細看看，兩張圖有哪裡不一樣呢？')
const leftItems = ref([])
const rightItems = ref([])
const diffs = ref([])
const hearts = ref(HEARTS)
const hints = ref(HINTS)
const score = ref(0)
const misses = ref([])
const hintTarget = ref(null)
const shaking = ref(false)
const isBest = ref(false)
let missId = 0
let hintTimer = null

const timer = useTimer({ limit: 90, onTimeout: () => lose('時間到了') })
const found = computed(() => diffs.value.filter(d => d.found).length)
const bestKey = computed(() => `brain-play-g04-best-${difficulty.value}`)
const best = ref(readBest(bestKey.value))
const stats = computed(() => [
  { label: '找到', value: `${found.value}/${level.value.diffs}` },
  { label: '剩餘時間', value: formatTime(timer.remaining.value) },
  { label: '愛心', value: `${hearts.value}/${HEARTS}` },
  { label: '分數', value: score.value, accent: true },
])
const progress = computed(() => Math.round((found.value / level.value.diffs) * 100))
const result = computed(() => state.value === 'won'
  ? { title: '太厲害了！', text: '所有不同處都找到了！', badge: isBest.value ? '新紀錄！' : '',
      items: [{ label: '時間', value: formatTime(timer.seconds.value) }, { label: '愛心', value: hearts.value }, { label: '分數', value: score.value }] }
  : { title: '再試一次！', text: endReason.value, items: [{ label: '找到', value: `${found.value}/${level.value.diffs}` }, { label: '分數', value: score.value }] })
const endReason = ref('')

function say(a, text) { action.value = a; message.value = text }

// 隨機產生場景：天空一排、草地前後兩排
function makeScene() {
  const items = []
  let id = 0
  const skyTypes = shuffle(['sun', 'cloud', 'cloud', 'balloon', 'kite', 'bird', 'star', 'balloon'])
  const skyX = [34, 96, 160, 224, 288]
  skyX.forEach((x, i) => {
    const type = skyTypes[i]
    items.push({ id: id++, type, x: x + randInt(-8, 8), y: randInt(24, 62), s: type === 'bird' ? 0.9 : randInt(85, 105) / 100, color: pick(palette[type]), color2: pick(second[type] || ['#fff']) })
  })
  const backX = [30, 82, 134, 186, 238, 290]
  const frontX = [52, 108, 160, 212, 268]
  const backTypes = shuffle(['house', 'house', 'tree', 'tree', 'tree', 'car'])
  backX.forEach((x, i) => {
    items.push({ id: id++, type: backTypes[i], x: x + randInt(-5, 5), y: randInt(112, 118), s: randInt(85, 100) / 100 })
  })
  frontX.forEach(x => {
    const type = pick(['flower', 'mushroom', 'flower', 'mushroom', 'star'])
    items.push({ id: id++, type, x: x + randInt(-6, 6), y: randInt(146, 152), s: randInt(90, 108) / 100 })
  })
  items.forEach(item => {
    item.color ||= pick(palette[item.type])
    item.color2 ||= pick(second[item.type] || ['#fff'])
  })
  return items
}

function makeDiffs(items) {
  const k = level.value.diffs
  const chosen = shuffle(items).slice(0, k)
  const right = items.map(item => ({ ...item }))
  return {
    right,
    diffs: chosen.map(item => {
      const target = right.find(r => r.id === item.id)
      const options = ['color', 'remove', 'size']
      if (palette[item.type].length < 2) options.splice(0, 1)
      const kind = pick(options)
      if (kind === 'color') target.color = pick(palette[item.type].filter(c => c !== item.color))
      if (kind === 'remove') target.hidden = true
      if (kind === 'size') target.s = item.s * level.value.sizeK
      return { id: item.id, x: item.x, y: item.y - (item.type === 'house' || item.type === 'tree' ? 4 : 0), r: 21 * item.s * (kind === 'size' ? level.value.sizeK : 1), found: false }
    }),
  }
}

function startGame() {
  clearTimeout(hintTimer)
  const items = makeScene()
  const { right, diffs: list } = makeDiffs(items)
  leftItems.value = items
  rightItems.value = right
  diffs.value = list
  hearts.value = HEARTS
  hints.value = HINTS
  score.value = 0
  misses.value = []
  hintTarget.value = null
  isBest.value = false
  timer.reset(level.value.time)
  timer.start()
  state.value = 'playing'
  say('cheer', `下面的圖有 ${level.value.diffs} 個不同處，一起找找看！`)
}

function onPick(event) {
  if (state.value !== 'playing') return
  const svg = event.currentTarget
  const rect = svg.getBoundingClientRect()
  const x = ((event.clientX - rect.left) / rect.width) * 320
  const y = ((event.clientY - rect.top) / rect.height) * 180
  const hit = diffs.value.find(d => !d.found && Math.hypot(d.x - x, d.y - y) <= d.r + 7)
  if (hit) {
    hit.found = true
    score.value += 100
    if (hintTarget.value === hit) hintTarget.value = null
    if (found.value === level.value.diffs) return win()
    play('good')
    const left = level.value.diffs - found.value
    say(left === 1 ? 'jump' : 'cheer', left === 1 ? '只剩最後一個了！加油！' : `找到了！還有 ${left} 個。`)
    return
  }
  if (diffs.value.some(d => d.found && Math.hypot(d.x - x, d.y - y) <= d.r + 7)) return
  hearts.value -= 1
  const miss = { id: missId++, x, y }
  misses.value.push(miss)
  setTimeout(() => { misses.value = misses.value.filter(m => m !== miss) }, 700)
  shaking.value = true
  setTimeout(() => { shaking.value = false }, 350)
  play('bad')
  if (hearts.value <= 0) return lose('愛心用完了')
  say('think', `這裡好像一樣喔，再仔細看看！（剩 ${hearts.value} 顆愛心）`)
}

function useHint() {
  if (state.value !== 'playing' || hints.value <= 0) return
  const target = diffs.value.find(d => !d.found)
  if (!target) return
  hints.value -= 1
  score.value = Math.max(0, score.value - 30)
  hintTarget.value = target
  clearTimeout(hintTimer)
  hintTimer = setTimeout(() => { hintTarget.value = null }, 2200)
  say('think', '看看閃閃發亮的地方！')
}

function win() {
  timer.stop()
  score.value += timer.remaining.value * 3 + hearts.value * 20
  isBest.value = saveBest(bestKey.value, score.value)
  best.value = readBest(bestKey.value)
  state.value = 'won'
  play('win')
  say('celebrate', '全部找到了！你真細心！')
}
function lose(reason) {
  timer.stop()
  endReason.value = `${reason}，找到 ${found.value} 個不同處。`
  diffs.value.forEach(d => { d.reveal = !d.found })
  state.value = 'lost'
  play('lose')
  say('comfort', `${reason}，沒關係！紅色虛線圈是沒找到的地方。`)
}

function resetToReady() {
  clearTimeout(hintTimer)
  timer.reset(level.value.time)
  const items = makeScene()
  leftItems.value = items
  rightItems.value = items
  diffs.value = []
  hearts.value = HEARTS
  hints.value = HINTS
  score.value = 0
  state.value = 'ready'
  best.value = readBest(bestKey.value)
  say('peek', '選好難度了嗎？我們一起開始吧！')
}
function onHelp(open) {
  if (state.value !== 'playing') return
  open ? timer.stop() : timer.start()
}
resetToReady()
</script>

<template>
  <GameShell
    v-model:difficulty="difficulty"
    :game="game" :state="state" :action="action" :message="message" :difficulties="difficulties"
    :stats="stats" :progress="progress" :result="result" :dirty="found > 0 || hearts < HEARTS"
    @start="startGame" @reset="resetToReady" @help="onHelp"
  >
    <template #board>
      <div class="spot-boards" :class="{ shaking }">
        <svg v-for="side in ['left', 'right']" :key="side" class="spot-scene" viewBox="0 0 320 180" role="img" :aria-label="side === 'left' ? '原本的圖片' : '有不同處的圖片'" @click="onPick">
          <defs>
            <linearGradient :id="`sky-${side}`" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bfe3fb" /><stop offset="1" stop-color="#eef8ff" /></linearGradient>
          </defs>
          <rect width="320" height="180" :fill="`url(#sky-${side})`" />
          <path d="M0 108 q80 -14 160 0 t160 0 V180 H0 z" fill="#a9d98a" />
          <path d="M0 136 q90 -10 170 2 t150 -2 V180 H0 z" fill="#93cc74" />
          <SceneArt :items="side === 'left' ? leftItems : rightItems" />
          <circle v-for="d in diffs.filter(d => d.found)" :key="`f${d.id}`" class="found-ring" :cx="d.x" :cy="d.y" :r="d.r + 3" />
          <circle v-for="d in diffs.filter(d => d.reveal)" :key="`r${d.id}`" class="reveal-ring" :cx="d.x" :cy="d.y" :r="d.r + 3" />
          <circle v-if="hintTarget" class="hint-ring" :cx="hintTarget.x" :cy="hintTarget.y" :r="hintTarget.r + 6" />
          <g v-for="m in misses" :key="m.id" class="miss-mark" :transform="`translate(${m.x} ${m.y})`">
            <path d="M-6 -6 L6 6 M6 -6 L-6 6" />
          </g>
          <text x="8" y="16" class="scene-label">{{ side === 'left' ? '原圖' : '找不同' }}</text>
        </svg>
      </div>
    </template>
    <template #tip-actions>
      <button class="chip-button" :disabled="state !== 'playing' || hints <= 0" @click="useHint"><Lightbulb :size="18" /> 提示 <b>{{ hints }}</b></button>
    </template>
  </GameShell>
</template>
