<script setup>
import { computed, ref } from 'vue'
import { Spline, Lightbulb, Eraser } from 'lucide-vue-next'
import GameShell from './components/GameShell.vue'
import { makePuzzle, adjacent } from './flow'
import { useTimer, formatTime } from './timer'
import { readBest, saveBest } from './storage'
import { play } from './sound'

const game = {
  code: 'G05',
  title: '連線大挑戰',
  subtitle: '連接相同顏色的點，填滿所有格子！',
  theme: 'green',
  readyText: '和樂樂龍一起把顏色連起來吧！',
  tip: '線不能交叉喔！先連靠邊的顏色比較容易。',
  deco: [{ icon: Spline, color: 'red' }, { text: '●', color: 'blue' }, { text: '●', color: 'yellow' }, { icon: Spline, color: 'purple' }],
  help: [
    '從一個圓點開始，用手指或滑鼠拖曳，畫線連到同顏色的另一個圓點。',
    '線只能上下左右走，而且不能和其他線交叉。',
    '畫到別的線上會把那條線截斷；拖回自己的線可以收回。',
    '所有顏色都連起來就過關；把格子全部填滿可以拿到更多星星！',
  ],
}

const difficulties = [
  { id: 'easy', label: '簡單', description: '5 種顏色', detail: '5×5 棋盤', n: 5, colors: 5 },
  { id: 'normal', label: '普通', description: '6 種顏色', detail: '6×6 棋盤', n: 6, colors: 6 },
  { id: 'hard', label: '困難', description: '8 種顏色', detail: '7×7 棋盤', n: 7, colors: 8 },
]
const COLORS = ['#e8524f', '#3f86d6', '#f2b51d', '#53a843', '#8f6bd1', '#f08a2c', '#e86aa6', '#26a69a']

const difficulty = ref('easy')
const level = computed(() => difficulties.find(d => d.id === difficulty.value))
const n = computed(() => level.value.n)
const state = ref('ready')
const action = ref('peek')
const message = ref('把相同顏色的點連起來吧！')
const puzzle = ref([])
const paths = ref([]) // 每個顏色目前畫的格子（從某一端開始）
const drawing = ref(null) // 正在畫的顏色編號
const moves = ref(0)
const stage = ref(1)
const hints = ref(2)
const isBest = ref(false)
let changed = false

const timer = useTimer()
const bestKey = computed(() => `brain-play-g05-best-${difficulty.value}`)
const best = ref(readBest(bestKey.value))

const endpointColor = computed(() => {
  const map = new Map()
  puzzle.value.forEach((p, color) => p.ends.forEach(cell => map.set(cell, color)))
  return map
})
const owner = computed(() => {
  const map = new Map()
  paths.value.forEach((path, color) => path.forEach(cell => map.set(cell, color)))
  return map
})
const isDone = color => {
  const path = paths.value[color]
  const ends = puzzle.value[color]?.ends
  return path?.length > 1 && ends.includes(path[0]) && ends.includes(path[path.length - 1]) && path[0] !== path[path.length - 1]
}
const connected = computed(() => puzzle.value.filter((_, c) => isDone(c)).length)
const filled = computed(() => {
  const set = new Set(owner.value.keys())
  endpointColor.value.forEach((_, cell) => set.add(cell))
  return set.size
})
const stats = computed(() => [
  { label: '關卡', value: stage.value },
  { label: '步數', value: moves.value },
  { label: '時間', value: formatTime(timer.seconds.value) },
  { label: '連線', value: `${connected.value}/${level.value.colors}`, accent: true },
])
const progress = computed(() => Math.round((filled.value / (n.value * n.value)) * 100))
const stars = ref(0)
const result = computed(() => ({
  title: stars.value === 3 ? '完美通關！' : '挑戰成功！',
  text: filled.value === n.value * n.value ? '所有格子都填滿了！' : '小提醒：把空格也填滿可以拿到更多星星喔！',
  stars: stars.value,
  badge: isBest.value ? '最快紀錄！' : '',
  items: [{ label: '步數', value: moves.value }, { label: '時間', value: formatTime(timer.seconds.value) }],
  again: '下一關',
}))

function say(a, text) { action.value = a; message.value = text }

function startGame() {
  puzzle.value = makePuzzle(n.value, level.value.colors)
  paths.value = puzzle.value.map(() => [])
  moves.value = 0
  hints.value = 2
  drawing.value = null
  isBest.value = false
  timer.reset()
  timer.start()
  if (state.value === 'won') stage.value += 1
  state.value = 'playing'
  say('cheer', `第 ${stage.value} 關！從圓點開始拖曳畫線吧！`)
}

function cellFromEvent(event) {
  const svg = event.currentTarget
  const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse())
  const c = Math.floor(point.x)
  const r = Math.floor(point.y)
  if (r < 0 || c < 0 || r >= n.value || c >= n.value) return -1
  return r * n.value + c
}

function onDown(event) {
  if (state.value !== 'playing') return
  const cell = cellFromEvent(event)
  if (cell < 0) return
  event.currentTarget.setPointerCapture?.(event.pointerId)
  changed = false
  if (endpointColor.value.has(cell)) {
    const color = endpointColor.value.get(cell)
    paths.value[color] = [cell]
    drawing.value = color
    changed = true
    play(520 + color * 40, 0.06)
    return
  }
  if (owner.value.has(cell)) {
    const color = owner.value.get(cell)
    const path = paths.value[color]
    paths.value[color] = path.slice(0, path.indexOf(cell) + 1)
    drawing.value = color
    changed = true
  }
}

function onMove(event) {
  if (drawing.value === null) return
  const cell = cellFromEvent(event)
  if (cell < 0) return
  const color = drawing.value
  const path = paths.value[color]
  const last = path[path.length - 1]
  if (cell === last || !adjacent(cell, last, n.value)) return
  const index = path.indexOf(cell)
  if (index >= 0) { // 往回拖：收回
    paths.value[color] = path.slice(0, index + 1)
    changed = true
    return
  }
  if (isDone(color)) return
  const endColor = endpointColor.value.get(cell)
  if (endColor !== undefined && endColor !== color) return
  const other = owner.value.get(cell)
  if (other !== undefined && other !== color) { // 截斷別的線
    const otherPath = paths.value[other]
    paths.value[other] = otherPath.slice(0, otherPath.indexOf(cell))
    if (paths.value[other].length === 1 && !endpointColor.value.has(paths.value[other][0])) paths.value[other] = []
    say('think', '咦，截斷了別的線喔！線不能交叉。')
  }
  paths.value[color] = [...path, cell]
  changed = true
  if (isDone(color)) {
    play('good')
    if (connected.value === level.value.colors) return
    say(level.value.colors - connected.value === 1 ? 'jump' : 'cheer', level.value.colors - connected.value === 1 ? '只剩最後一種顏色了！' : '連起來了！繼續加油！')
  }
}

function onUp() {
  if (drawing.value === null) return
  drawing.value = null
  if (changed) moves.value += 1
  if (connected.value === level.value.colors) finish()
}

function finish() {
  timer.stop()
  const full = filled.value === n.value * n.value
  stars.value = 1 + (full ? 1 : 0) + (moves.value <= level.value.colors + 2 ? 1 : 0)
  isBest.value = saveBest(bestKey.value, timer.seconds.value, true)
  best.value = readBest(bestKey.value)
  state.value = 'won'
  play('win')
  say('celebrate', full ? '全部連起來又填滿了！太棒了！' : '全部連起來了！')
}

// 提示：直接畫出一條還沒完成的正確路線
function useHint() {
  if (state.value !== 'playing' || hints.value <= 0) return
  const color = puzzle.value.findIndex((_, c) => !isDone(c))
  if (color < 0) return
  hints.value -= 1
  const solution = puzzle.value[color].solution
  paths.value.forEach((path, c) => {
    if (c === color) return
    const cut = path.findIndex(cell => solution.includes(cell))
    if (cut >= 0) paths.value[c] = path.slice(0, cut)
  })
  paths.value[color] = [...solution]
  moves.value += 1
  say('think', '這條線我幫你畫好了，剩下的交給你！')
  if (connected.value === level.value.colors) finish()
}
function clearAll() {
  if (state.value !== 'playing') return
  paths.value = puzzle.value.map(() => [])
  say('think', '全部清掉，重新想一想！')
}

function resetToReady() {
  timer.reset()
  state.value = 'ready'
  stage.value = 1
  puzzle.value = makePuzzle(n.value, level.value.colors)
  paths.value = puzzle.value.map(() => [])
  moves.value = 0
  best.value = readBest(bestKey.value)
  say('peek', '選好難度了嗎？我們一起開始吧！')
}
function onHelp(open) {
  if (state.value !== 'playing') return
  open ? timer.stop() : timer.start()
}
const center = cell => [cell % n.value + 0.5, Math.floor(cell / n.value) + 0.5]
const points = path => path.map(cell => center(cell).join(',')).join(' ')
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
      <svg
        class="flow-board" :viewBox="`0 0 ${n} ${n}`" role="img" aria-label="連線棋盤"
        @pointerdown="onDown" @pointermove="onMove" @pointerup="onUp" @pointercancel="onUp" @lostpointercapture="onUp"
      >
        <rect :width="n" :height="n" class="flow-bg" />
        <template v-for="cell in n * n" :key="cell">
          <rect
            :x="(cell - 1) % n + 0.04" :y="Math.floor((cell - 1) / n) + 0.04" width="0.92" height="0.92" rx="0.14"
            class="flow-cell" :style="owner.has(cell - 1) ? { fill: COLORS[owner.get(cell - 1)] + '33' } : null"
          />
        </template>
        <polyline
          v-for="(path, color) in paths" :key="`p${color}`" :points="points(path)" class="flow-line"
          :stroke="COLORS[color]" :class="{ done: isDone(color) }"
        />
        <template v-for="(p, color) in puzzle" :key="`e${color}`">
          <circle v-for="cell in p.ends" :key="cell" :cx="center(cell)[0]" :cy="center(cell)[1]" r="0.32" :fill="COLORS[color]" class="flow-dot" />
        </template>
      </svg>
    </template>
    <template #tip-actions>
      <button class="chip-button" :disabled="state !== 'playing'" @click="clearAll"><Eraser :size="18" /> 清除</button>
      <button class="chip-button" :disabled="state !== 'playing' || hints <= 0" @click="useHint"><Lightbulb :size="18" /> 提示 <b>{{ hints }}</b></button>
    </template>
  </GameShell>
</template>
