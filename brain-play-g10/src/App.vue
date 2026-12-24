<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { ArrowLeft, ArrowDown, ArrowUp, ArrowRight, Gem, Crown, Map as MapIcon, Compass, Lightbulb } from 'lucide-vue-next'
import GameShell from './components/GameShell.vue'
import { mascot } from './mascot'
import { useTimer, formatTime } from './timer'
import { readBest, saveBest, shuffle } from './storage'
import { play } from './sound'

const game = {
  code: 'G10',
  title: '迷宮尋寶',
  subtitle: '收集寶石，找到出口的寶藏！',
  theme: 'green',
  readyText: '和樂樂龍一起去探險吧！',
  tip: '走到死路就退回上一個岔路，換條路試試看！',
  deco: [{ icon: Gem, color: 'blue' }, { icon: MapIcon, color: 'orange' }, { icon: Crown, color: 'yellow' }, { icon: Compass, color: 'red' }],
  help: [
    '用方向鍵、滑動迷宮或下方按鈕，帶樂樂龍在迷宮裡移動。',
    '先把迷宮裡所有的寶石都撿起來。',
    '寶石收齊後，右下角的寶藏就會打開，走過去就過關！',
    '要在時間內完成喔！迷路時可以按「提示」看看路線。',
  ],
}

const difficulties = [
  { id: 'easy', label: '簡單', description: '2 顆寶石', detail: '8×8・90 秒', n: 8, gems: 2, time: 90 },
  { id: 'normal', label: '普通', description: '3 顆寶石', detail: '11×11・120 秒', n: 11, gems: 3, time: 120 },
  { id: 'hard', label: '困難', description: '4 顆寶石', detail: '14×14・150 秒', n: 14, gems: 4, time: 150 },
]
const DIRS = { up: [-1, 0, 0, 2], right: [0, 1, 1, 3], down: [1, 0, 2, 0], left: [0, -1, 3, 1] } // dr, dc, 牆, 對面牆

const difficulty = ref('easy')
const level = computed(() => difficulties.find(d => d.id === difficulty.value))
const n = computed(() => level.value.n)
const state = ref('ready')
const action = ref('peek')
const message = ref('一起去迷宮尋寶吧！')
const walls = ref([]) // 每格 [上, 右, 下, 左] 是否有牆
const player = ref(0)
const gems = ref([])
const visited = ref(new Set())
const hintPath = ref(new Set())
const moves = ref(0)
const hints = ref(2)
const bumped = ref(false)
const isBest = ref(false)
const touchStart = ref(null)
let hintTimer = null
let lastBump = 0

const timer = useTimer({ limit: 90, onTimeout: lose })
const exit = computed(() => n.value * n.value - 1)
const collected = computed(() => gems.value.filter(g => g.taken).length)
const unlocked = computed(() => collected.value === level.value.gems)
const bestKey = computed(() => `brain-play-g10-best-${difficulty.value}`)
const best = ref(readBest(bestKey.value))
const stats = computed(() => [
  { label: '剩餘時間', value: formatTime(timer.remaining.value) },
  { label: '步數', value: moves.value },
  { label: '最快', value: best.value === null ? '--:--' : formatTime(best.value) },
  { label: '寶石', value: `${collected.value}/${level.value.gems}`, accent: true },
])
const progress = computed(() => Math.round(((collected.value + (state.value === 'won' ? 1 : 0)) / (level.value.gems + 1)) * 100))
const result = computed(() => state.value === 'won'
  ? { title: '寶藏到手！', text: '成功走出迷宮，找到寶藏了！', badge: isBest.value ? '最快紀錄！' : '',
      stars: timer.remaining.value >= level.value.time / 2 ? 3 : timer.remaining.value >= level.value.time / 4 ? 2 : 1,
      items: [{ label: '時間', value: formatTime(timer.seconds.value) }, { label: '步數', value: moves.value }] }
  : { title: '時間到了！', text: `收集了 ${collected.value} 顆寶石，再挑戰一次吧！`, items: [{ label: '寶石', value: `${collected.value}/${level.value.gems}` }, { label: '步數', value: moves.value }] })

function say(a, text) { action.value = a; message.value = text }

// 深度優先產生迷宮（完美迷宮：任兩格之間只有一條路）
function makeMaze(size) {
  const w = Array.from({ length: size * size }, () => [true, true, true, true])
  const seen = new Set([0])
  const stack = [0]
  while (stack.length) {
    const cell = stack[stack.length - 1]
    const r = Math.floor(cell / size), c = cell % size
    const options = Object.values(DIRS)
      .map(([dr, dc, wall, opp]) => ({ next: (r + dr) * size + (c + dc), ok: r + dr >= 0 && r + dr < size && c + dc >= 0 && c + dc < size, wall, opp }))
      .filter(o => o.ok && !seen.has(o.next))
    if (!options.length) { stack.pop(); continue }
    const o = options[Math.floor(Math.random() * options.length)]
    w[cell][o.wall] = false
    w[o.next][o.opp] = false
    seen.add(o.next)
    stack.push(o.next)
  }
  return w
}

function neighbours(cell) {
  const size = n.value, r = Math.floor(cell / size), c = cell % size
  return Object.values(DIRS).filter(([, , wall]) => !walls.value[cell][wall]).map(([dr, dc]) => (r + dr) * size + (c + dc))
}

function bfs(from) {
  const prev = new Map([[from, -1]])
  const queue = [from]
  while (queue.length) {
    const cell = queue.shift()
    for (const next of neighbours(cell)) if (!prev.has(next)) { prev.set(next, cell); queue.push(next) }
  }
  return prev
}

function setupMaze() {
  walls.value = makeMaze(n.value)
  // 寶石放在離起點較遠的死路，比較有探險感
  const dist = bfs(0)
  const deadEnds = [...dist.keys()].filter(c => c !== 0 && c !== exit.value && neighbours(c).length === 1)
  const far = shuffle(deadEnds).sort((a, b) => b % n.value + Math.floor(b / n.value) - (a % n.value + Math.floor(a / n.value)))
  const spots = shuffle(far.slice(0, Math.max(level.value.gems * 2, level.value.gems))).slice(0, level.value.gems)
  while (spots.length < level.value.gems) {
    const c = Math.floor(Math.random() * (exit.value - 1)) + 1
    if (!spots.includes(c)) spots.push(c)
  }
  gems.value = spots.map(cell => ({ cell, taken: false }))
  player.value = 0
  visited.value = new Set([0])
  hintPath.value = new Set()
}

function startGame() {
  clearTimeout(hintTimer)
  setupMaze()
  moves.value = 0
  hints.value = 2
  isBest.value = false
  timer.reset(level.value.time)
  timer.start()
  state.value = 'playing'
  say('cheer', `出發！先找到 ${level.value.gems} 顆寶石吧！`)
}

function move(direction) {
  if (state.value !== 'playing') return
  const [dr, dc, wall] = DIRS[direction]
  const cell = player.value
  if (walls.value[cell][wall]) {
    bumped.value = true
    setTimeout(() => { bumped.value = false }, 200)
    if (Date.now() - lastBump > 1500) { lastBump = Date.now(); play('bad'); say('think', '這邊是牆壁，換個方向吧！') }
    return
  }
  const size = n.value
  player.value = (Math.floor(cell / size) + dr) * size + (cell % size + dc)
  moves.value += 1
  visited.value.add(player.value)
  play(440, 0.04)
  const gem = gems.value.find(g => g.cell === player.value && !g.taken)
  if (gem) {
    gem.taken = true
    if (unlocked.value) { play('combo'); say('jump', '寶石全部收齊了！快去右下角拿寶藏！') }
    else { play('good'); say('cheer', `撿到寶石了！還差 ${level.value.gems - collected.value} 顆。`) }
  }
  if (player.value === exit.value) {
    if (unlocked.value) return win()
    say('think', `寶藏還鎖著，要先收齊 ${level.value.gems} 顆寶石喔！`)
  }
}

function useHint() {
  if (state.value !== 'playing' || hints.value <= 0) return
  const prev = bfs(player.value)
  const targets = unlocked.value ? [exit.value] : gems.value.filter(g => !g.taken).map(g => g.cell)
  // 找最近的目標
  let best = null, bestLen = Infinity
  for (const t of targets) {
    let len = 0
    for (let c = t; c !== -1; c = prev.get(c)) len++
    if (len < bestLen) { best = t; bestLen = len }
  }
  const path = new Set()
  for (let c = best; c !== -1; c = prev.get(c)) path.add(c)
  hints.value -= 1
  hintPath.value = path
  clearTimeout(hintTimer)
  hintTimer = setTimeout(() => { hintPath.value = new Set() }, 2500)
  say('think', '跟著發光的腳印走看看！')
}

function win() {
  timer.stop()
  isBest.value = saveBest(bestKey.value, timer.seconds.value, true)
  best.value = readBest(bestKey.value)
  state.value = 'won'
  play('win')
  say('celebrate', '找到寶藏了！探險成功！')
}
function lose() {
  state.value = 'lost'
  play('lose')
  say('comfort', '時間到了，沒關係！迷宮換一個，我們再試一次！')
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
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return
  move(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'))
}

function resetToReady() {
  clearTimeout(hintTimer)
  timer.reset(level.value.time)
  state.value = 'ready'
  setupMaze()
  moves.value = 0
  best.value = readBest(bestKey.value)
  say('peek', '選好迷宮大小了嗎？我們一起開始吧！')
}
function onHelp(open) {
  if (state.value !== 'playing') return
  open ? timer.stop() : timer.start()
}
function cellStyle(cell) {
  const [t, r, b, l] = walls.value[cell]
  const line = '3px solid #8a6542'
  return { borderTop: t ? line : null, borderRight: r ? line : null, borderBottom: b ? line : null, borderLeft: l ? line : null }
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
      <div class="maze-wrap" :class="{ bumped }" @touchstart.passive="onTouchStart" @touchend.passive="onTouchEnd">
        <div class="maze" :style="{ '--n': n }" role="img" aria-label="迷宮">
          <div
            v-for="(w, cell) in walls" :key="`${difficulty}-${cell}`" class="maze-cell" :style="cellStyle(cell)"
            :class="{ visited: visited.has(cell), hint: hintPath.has(cell) }"
          >
            <span v-if="cell === exit" class="treasure" :class="{ open: unlocked }"><Crown :stroke-width="2.4" /></span>
            <span v-for="g in gems.filter(g => g.cell === cell && !g.taken)" :key="g.cell" class="gem"><Gem :stroke-width="2.4" /></span>
            <span v-if="cell === player" class="explorer"><img :src="mascot.peek.src" alt="樂樂龍" /></span>
          </div>
        </div>
      </div>
    </template>
    <template #tip-actions>
      <button class="chip-button" :disabled="state !== 'playing' || hints <= 0" @click="useHint"><Lightbulb :size="18" /> 提示 <b>{{ hints }}</b></button>
    </template>
    <template #controls>
      <div class="board-controls">
        <button class="arrow-button arrow-red" :disabled="state !== 'playing'" aria-label="向左" @click="move('left')"><ArrowLeft :stroke-width="3" /></button>
        <button class="arrow-button arrow-yellow" :disabled="state !== 'playing'" aria-label="向下" @click="move('down')"><ArrowDown :stroke-width="3" /></button>
        <button class="arrow-button arrow-green" :disabled="state !== 'playing'" aria-label="向上" @click="move('up')"><ArrowUp :stroke-width="3" /></button>
        <button class="arrow-button arrow-blue" :disabled="state !== 'playing'" aria-label="向右" @click="move('right')"><ArrowRight :stroke-width="3" /></button>
      </div>
      <p class="keyboard-hint">使用方向鍵或滑動迷宮，帶樂樂龍去尋寶</p>
    </template>
  </GameShell>
</template>
