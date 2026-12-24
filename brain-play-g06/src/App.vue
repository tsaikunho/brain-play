<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { Lightbulb, Eraser, Pencil, BookOpen } from 'lucide-vue-next'
import GameShell from './components/GameShell.vue'
import { makeSudoku } from './sudoku'
import { useTimer, formatTime } from './timer'
import { readBest, saveBest } from './storage'
import { play } from './sound'

const game = {
  code: 'G06',
  title: '數獨小達人',
  subtitle: '填入數字，完成數獨挑戰！',
  theme: 'purple',
  readyText: '和聰聰熊一起當數獨小達人吧！',
  tip: '先找只缺一兩個數字的行、列或宮格！',
  deco: [{ text: '1', color: 'purple' }, { icon: Pencil, color: 'blue' }, { text: '9', color: 'orange' }, { icon: BookOpen, color: 'green' }],
  help: [
    '點選一個空格，再按下方的數字填入。',
    '每一橫列、每一直行、每一個粗框宮格裡，數字都不能重複。',
    '填錯會記一次錯誤，錯 3 次就要重新挑戰。',
    '卡住時可以用「提示」，把所有空格填滿就過關！',
  ],
}

const difficulties = [
  { id: 'easy', label: '簡單', description: '數字 1–4', detail: '4×4 棋盤', size: 4, br: 2, bc: 2, givens: 7 },
  { id: 'normal', label: '普通', description: '數字 1–6', detail: '6×6 棋盤', size: 6, br: 2, bc: 3, givens: 15 },
  { id: 'hard', label: '困難', description: '數字 1–9', detail: '9×9 棋盤', size: 9, br: 3, bc: 3, givens: 34 },
]
const MAX_MISTAKES = 3
const HINTS = 3

const difficulty = ref('easy')
const level = computed(() => difficulties.find(d => d.id === difficulty.value))
const size = computed(() => level.value.size)
const state = ref('ready')
const action = ref('peek')
const message = ref('一起來玩數獨吧！')
const board = ref([])
const givenMask = ref([])
const solution = ref([])
const helpers = ref(null)
const selected = ref(-1)
const mistakes = ref(0)
const hints = ref(HINTS)
const wrongCell = ref(-1)
const placed = ref(0)
const isBest = ref(false)

const timer = useTimer()
const bestKey = computed(() => `brain-play-g06-best-${difficulty.value}`)
const best = ref(readBest(bestKey.value))
const empties = computed(() => board.value.filter(v => !v).length)
const totalEmpty = ref(1)
const stats = computed(() => [
  { label: '時間', value: formatTime(timer.seconds.value) },
  { label: '錯誤', value: `${mistakes.value}/${MAX_MISTAKES}` },
  { label: '最佳', value: best.value === null ? '--:--' : formatTime(best.value) },
  { label: '剩下', value: empties.value, accent: true },
])
const progress = computed(() => Math.round(((totalEmpty.value - empties.value) / totalEmpty.value) * 100))
const result = computed(() => state.value === 'won'
  ? { title: '太厲害了！', text: '數獨全部完成！', badge: isBest.value ? '新紀錄！' : '', stars: mistakes.value === 0 ? 3 : mistakes.value === 1 ? 2 : 1,
      items: [{ label: '時間', value: formatTime(timer.seconds.value) }, { label: '錯誤', value: mistakes.value }, { label: '提示', value: HINTS - hints.value }] }
  : { title: '再試一次！', text: '錯了 3 次，休息一下再挑戰吧！', items: [{ label: '完成', value: `${progress.value}%` }, { label: '時間', value: formatTime(timer.seconds.value) }] })
const counts = computed(() => {
  const c = Array(size.value + 1).fill(0)
  board.value.forEach(v => { if (v) c[v]++ })
  return c
})
const selectedValue = computed(() => board.value[selected.value] || 0)

function say(a, text) { action.value = a; message.value = text }

function load() {
  const { puzzle, solution: answer, boxOf, rowOf, colOf } = makeSudoku(size.value, level.value.br, level.value.bc, level.value.givens)
  board.value = [...puzzle]
  givenMask.value = puzzle.map(Boolean)
  solution.value = answer
  helpers.value = { boxOf, rowOf, colOf }
  totalEmpty.value = Math.max(1, puzzle.filter(v => !v).length)
}

function startGame() {
  load()
  selected.value = board.value.findIndex(v => !v)
  mistakes.value = 0
  hints.value = HINTS
  placed.value = 0
  isBest.value = false
  timer.reset()
  timer.start()
  state.value = 'playing'
  say('cheer', '點一個空格，再選數字填進去吧！')
}

function select(i) {
  if (state.value !== 'playing') return
  selected.value = i
}

function unitDone(i) {
  const { rowOf, colOf, boxOf } = helpers.value
  const all = board.value.map((v, k) => k)
  return ['row', 'col', 'box'].some(kind => {
    const fn = { row: rowOf, col: colOf, box: boxOf }[kind]
    return all.filter(k => fn(k) === fn(i)).every(k => board.value[k])
  })
}

function input(value) {
  if (state.value !== 'playing') return
  const i = selected.value
  if (i < 0 || givenMask.value[i] || board.value[i]) return
  if (solution.value[i] !== value) {
    mistakes.value += 1
    wrongCell.value = i
    setTimeout(() => { if (wrongCell.value === i) wrongCell.value = -1 }, 600)
    play('bad')
    if (mistakes.value >= MAX_MISTAKES) return lose()
    return say('think', `${value} 放這裡會重複喔，再想想看！`)
  }
  board.value[i] = value
  placed.value += 1
  if (!empties.value) return win()
  if (unitDone(i)) { play('combo'); say('jump', '完成一整排（或一宮）了！好棒！') }
  else { play('good'); say('cheer', placed.value % 3 === 0 ? '越來越順手了！' : '填對了！繼續加油！') }
  const next = board.value.findIndex((v, k) => !v && k > i)
  selected.value = next >= 0 ? next : board.value.findIndex(v => !v)
}

function erase() {
  // 只有正確答案會留在格子上，所以清除用來取消選取
  selected.value = -1
}

function useHint() {
  if (state.value !== 'playing' || hints.value <= 0) return
  let i = selected.value
  if (i < 0 || board.value[i]) i = board.value.findIndex(v => !v)
  if (i < 0) return
  hints.value -= 1
  selected.value = i
  board.value[i] = solution.value[i]
  say('think', `這一格是 ${solution.value[i]}，你看出為什麼了嗎？`)
  if (!empties.value) win()
}

function win() {
  timer.stop()
  isBest.value = saveBest(bestKey.value, timer.seconds.value, true)
  best.value = readBest(bestKey.value)
  state.value = 'won'
  selected.value = -1
  play('win')
  say('celebrate', `完成了！只花了 ${formatTime(timer.seconds.value)}！`)
}
function lose() {
  timer.stop()
  state.value = 'lost'
  play('lose')
  say('comfort', '沒關係，數獨需要慢慢推理，我們再試一次！')
}

function onKeydown(event) {
  if (state.value !== 'playing') return
  const n = size.value
  const value = Number(event.key)
  if (value >= 1 && value <= n) return input(value)
  const moves = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -n, ArrowDown: n }
  if (moves[event.key] !== undefined) {
    event.preventDefault()
    const next = (selected.value < 0 ? 0 : selected.value) + moves[event.key]
    if (next >= 0 && next < n * n) selected.value = next
  }
}

function resetToReady() {
  timer.reset()
  state.value = 'ready'
  load()
  selected.value = -1
  mistakes.value = 0
  hints.value = HINTS
  best.value = readBest(bestKey.value)
  say('peek', '選好棋盤大小了嗎？我們一起開始吧！')
}
function onHelp(open) {
  if (state.value !== 'playing') return
  open ? timer.stop() : timer.start()
}
function cellClass(i) {
  const n = size.value, { br, bc } = level.value
  const r = Math.floor(i / n), c = i % n
  const sel = selected.value
  const h = helpers.value
  return {
    given: givenMask.value[i],
    selected: sel === i,
    related: sel >= 0 && sel !== i && h && (h.rowOf(sel) === r || h.colOf(sel) === c || h.boxOf(sel) === h.boxOf(i)),
    same: selectedValue.value && board.value[i] === selectedValue.value,
    wrong: wrongCell.value === i,
    'box-right': (c + 1) % bc === 0 && c < n - 1,
    'box-bottom': (r + 1) % br === 0 && r < n - 1,
  }
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => window.removeEventListener('keydown', onKeydown))
resetToReady()
</script>

<template>
  <GameShell
    v-model:difficulty="difficulty"
    :game="game" :state="state" :action="action" :message="message" :difficulties="difficulties"
    :stats="stats" :progress="progress" :result="result" :dirty="placed > 0 || mistakes > 0"
    @start="startGame" @reset="resetToReady" @help="onHelp"
  >
    <template #board>
      <div class="sudoku-wrap">
        <div class="sudoku-board" :style="{ '--n': size }" role="grid" aria-label="數獨棋盤">
          <button
            v-for="(value, i) in board" :key="`${difficulty}-${i}`" class="sudoku-cell" :class="cellClass(i)"
            :aria-label="`第 ${Math.floor(i / size) + 1} 列第 ${i % size + 1} 行，${value || '空格'}`"
            :disabled="state !== 'playing'" @click="select(i)"
          >{{ value || '' }}</button>
        </div>
        <div class="number-pad" :style="{ '--n': size }">
          <button
            v-for="v in size" :key="v" class="number-key" :disabled="state !== 'playing' || counts[v] >= size"
            @click="input(v)"
          >{{ v }}</button>
        </div>
      </div>
    </template>
    <template #tip-actions>
      <button class="chip-button" :disabled="state !== 'playing'" @click="erase"><Eraser :size="18" /> 取消</button>
      <button class="chip-button" :disabled="state !== 'playing' || hints <= 0" @click="useHint"><Lightbulb :size="18" /> 提示 <b>{{ hints }}</b></button>
    </template>
  </GameShell>
</template>
