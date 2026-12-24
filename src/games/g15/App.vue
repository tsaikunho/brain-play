<script setup>
import { computed, onUnmounted, ref } from 'vue'
import { Bomb, CalendarDays, Flag, Lightbulb, Scale, Search } from 'lucide-vue-next'
import GameShell from '../../shared/components/GameShell.vue'
import HintButton from '../../shared/components/HintButton.vue'
import { useGame } from '../../shared/useGame'
import { useKeydown } from '../../shared/input'
import { formatTime } from '../../shared/timer'
import { seededRandom } from '../../shared/random'
import { play } from '../../shared/sound'
import { explain, findHint, makeMinefield, spread, whyMine } from './minefield'

const HEARTS = 3
const HINTS = 3
const DAILY_KEY = 'brain-play-g15-daily' // { date, times: { 難度: 秒數 } }，只留當天

const difficulties = [
  { id: 'easy', label: '簡單', description: '數字線索', detail: '6×6・8 顆', n: 6, mines: 8, lines: 4, balances: 0, maxTier: 1, minHard: 0 },
  { id: 'normal', label: '普通', description: '加入天平', detail: '8×8・12 顆', n: 8, mines: 12, lines: 4, balances: 2, maxTier: 2, minHard: 1 },
  { id: 'hard', label: '困難', description: '線索要合起來看', detail: '9×9・17 顆', n: 9, mines: 17, lines: 4, balances: 3, maxTier: 2, minHard: 3 },
]

const session = useGame('g15', {
  readyText: '和甜甜兔一起推理，每一題都不用猜！',
  tip: '點一下線索，就會標出它管到哪些格子！',
  deco: [{ icon: Search, color: 'blue' }, { icon: Flag, color: 'red' }, { icon: Scale, color: 'purple' }, { icon: Lightbulb, color: 'yellow' }],
  help: [
    '數字代表周圍八格共有幾顆地雷。',
    '棋盤邊的數字，代表那一整排共有幾顆地雷。',
    '天平代表同一橫排裡，它的左邊和右邊地雷一樣多。',
    '覺得是地雷就插旗：切換到「插旗」、長按格子，或按滑鼠右鍵。',
    '每一題都能靠線索推理出來，不用猜！翻開所有安全的格子就過關。',
  ],
  difficulties,
  lowerIsBetter: true,
})
const { difficulty, level, state, timer, best, isBest, say, record, ready, begin, end } = session

const puzzle = ref(null)
const opened = ref(new Set())
const flags = ref(new Set())
const found = ref(new Set()) // 踩到的地雷
const hearts = ref(HEARTS)
const hints = ref(HINTS)
const flagMode = ref(false)
const picked = ref(null) // 玩家點選的線索
const hint = ref(null) // { sources, cells, mine }
const daily = ref(false)
const acted = ref(false)
const board = ref(null)
let holdTimer = null
let held = false

const cells = computed(() => puzzle.value.mines.map((_, cell) => cell))
const safeTotal = computed(() => puzzle.value.mines.filter(mine => !mine).length)
const view = {
  isOpen: cell => opened.value.has(cell),
  isFlagged: cell => flags.value.has(cell),
  isFound: cell => found.value.has(cell),
}

// 今天的日期（玩家當地時間）
function today() {
  const now = new Date()
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(v => String(v).padStart(2, '0')).join('-')
}
function readDaily() {
  try {
    const saved = JSON.parse(localStorage.getItem(DAILY_KEY))
    if (saved?.date === today() && saved.times) return saved
  } catch { /* 資料損壞時當作還沒玩 */ }
  return { date: today(), times: {} }
}
const dailyRecord = ref(readDaily())
const dailyTime = computed(() => dailyRecord.value.times[difficulty.value])
function saveDaily(seconds) {
  const saved = readDaily()
  saved.times[difficulty.value] = Math.min(seconds, saved.times[difficulty.value] ?? Infinity)
  dailyRecord.value = saved
  localStorage.setItem(DAILY_KEY, JSON.stringify(saved))
}

const stats = computed(() => [
  { label: '時間', value: formatTime(timer.seconds.value) },
  { label: '愛心', value: '♥'.repeat(hearts.value) || '0' },
  daily.value
    ? { label: '今日挑戰', value: dailyTime.value === undefined ? '--:--' : formatTime(dailyTime.value) }
    : { label: '最佳', value: best.value === null ? '--:--' : formatTime(best.value) },
  { label: '剩下地雷', value: puzzle.value.all.total - flags.value.size - found.value.size, accent: true },
])
const progress = computed(() => state.value === 'ready' ? 0 : Math.round((opened.value.size / safeTotal.value) * 100))
const result = computed(() => state.value === 'won'
  ? {
      title: '破案了！', text: daily.value ? '今日挑戰完成！明天會有新題目喔！' : '全部靠推理找出來了！', badge: isBest.value ? '最快紀錄！' : '',
      stars: 1 + (hearts.value === HEARTS ? 1 : 0) + (hints.value === HINTS ? 1 : 0),
      items: [{ label: '時間', value: formatTime(timer.seconds.value) }, { label: '愛心', value: hearts.value }, { label: '提示', value: HINTS - hints.value }],
      again: daily.value ? '玩新題目' : '再玩一次',
    }
  : { title: '再試一次！', text: '愛心用完了，慢慢看線索再挑戰吧！', items: [{ label: '完成', value: `${progress.value}%` }, { label: '時間', value: formatTime(timer.seconds.value) }] })

function setup(random) {
  clearTimeout(holdTimer)
  puzzle.value = makeMinefield(level.value, random)
  opened.value = new Set(spread(puzzle.value, puzzle.value.start, () => false))
  flags.value = new Set()
  found.value = new Set()
  hearts.value = HEARTS
  hints.value = HINTS
  flagMode.value = false
  picked.value = null
  hint.value = null
  acted.value = false
}
function startGame() {
  daily.value = false
  setup()
  begin('cheer', '從翻開的線索開始推理吧！每一題都不用猜喔！')
}
function startDaily() {
  daily.value = true
  setup(seededRandom(`g15-${today()}-${difficulty.value}`))
  begin('cheer', '這是今日挑戰，今天每個人的題目都一樣喔！')
}

function reveal(cell) {
  if (flags.value.has(cell)) return say('think', '這裡插了旗子，要先拿掉才能翻開喔！')
  acted.value = true
  hint.value = null
  picked.value = null
  if (puzzle.value.mines[cell]) return hitMine(cell)
  const cells = spread(puzzle.value, cell, view.isOpen)
  cells.forEach(i => { opened.value.add(i); flags.value.delete(i) })
  if (opened.value.size === safeTotal.value) return finish()
  play(cells.length > 1 ? 'good' : 'tap')
  if (cells.length > 4) say('jump', `一口氣翻開 ${cells.length} 格！`)
  else if (puzzle.value.clues[cell].kind === 'balance') say('think', '是天平！它的左邊和右邊地雷一樣多。')
  else say('cheer', '安全！新的線索出現了。')
}

function hitMine(cell) {
  const reason = whyMine(puzzle.value, cell, view)
  found.value.add(cell)
  hearts.value -= 1
  if (hearts.value <= 0) return end(false, '愛心用完了，沒關係！紅色的是地雷，我們再推理一次！')
  play('bad')
  if (reason) {
    hint.value = reason
    say('think', `是地雷！其實看得出來：${explain(reason)}`)
  } else {
    say('think', '是地雷！這格現在還推不出來，先從別的地方找線索吧。')
  }
}

function toggleFlag(cell) {
  if (opened.value.has(cell) || found.value.has(cell)) return
  acted.value = true
  hint.value = null
  flags.value.has(cell) ? flags.value.delete(cell) : flags.value.add(cell)
  play('tap')
}

function finish() {
  if (daily.value) saveDaily(timer.seconds.value)
  record(timer.seconds.value)
  end(true, '全部推理出來了！你是名偵探！')
}

function pickClue(clue) {
  hint.value = null
  picked.value = picked.value === clue ? null : clue
}
function onCell(cell) {
  if (held) { held = false; return } // 長按已經插旗，不再翻開
  if (state.value !== 'playing' || found.value.has(cell)) return
  if (opened.value.has(cell)) return pickClue(puzzle.value.clues[cell])
  flagMode.value ? toggleFlag(cell) : reveal(cell)
}
function onPress(cell, event) {
  held = false
  clearTimeout(holdTimer)
  if (event.pointerType === 'mouse' || state.value !== 'playing') return
  holdTimer = setTimeout(() => { held = true; toggleFlag(cell) }, 400)
}
const cancelPress = () => clearTimeout(holdTimer)
function onRightClick(cell) {
  if (!held && state.value === 'playing') toggleFlag(cell)
  cancelPress()
}

function useHint() {
  if (state.value !== 'playing' || hints.value <= 0) return
  const wrong = [...flags.value].find(cell => !puzzle.value.mines[cell])
  const next = wrong === undefined ? findHint(puzzle.value, view) : { sources: [], cells: [wrong], mine: false }
  if (!next) return
  hints.value -= 1
  picked.value = null
  hint.value = next
  say('think', wrong === undefined ? explain(next) : '發光的旗子插錯了，再看看旁邊的線索吧！')
}

// 目前要標示的線索與格子
const shownClues = computed(() => hint.value ? hint.value.sources.map(item => item.clue) : picked.value ? [picked.value] : [])
const isShown = clue => shownClues.value.some(item => item.kind === clue?.kind && item.index === clue.index)
const area = computed(() => new Set(shownClues.value.filter(clue => clue.kind !== 'all').flatMap(clue => clue.cells)))
const lineAt = (kind, index) => puzzle.value.lines.find(line => line.kind === kind && line.index === index)

const showsMine = cell => found.value.has(cell) || (state.value === 'lost' && puzzle.value.mines[cell])
function cellClass(cell) {
  const clue = opened.value.has(cell) ? puzzle.value.clues[cell] : null
  return {
    open: clue,
    [`count-${clue?.total}`]: clue?.kind === 'number',
    balance: clue?.kind === 'balance',
    mine: showsMine(cell),
    flag: flags.value.has(cell),
    area: area.value.has(cell),
    source: clue && isShown(clue),
    target: hint.value?.cells.includes(cell),
  }
}
function cellLabel(cell) {
  const place = `第 ${Math.floor(cell / level.value.n) + 1} 橫排第 ${cell % level.value.n + 1} 格，`
  if (showsMine(cell)) return `${place}地雷`
  if (flags.value.has(cell)) return `${place}已插旗`
  if (!opened.value.has(cell)) return `${place}還沒翻開`
  const clue = puzzle.value.clues[cell]
  return place + (clue.kind === 'balance' ? '天平' : `數字 ${clue.total}`)
}

useKeydown(event => {
  if (state.value !== 'playing') return
  if (event.key.toLowerCase() === 'f') { flagMode.value = !flagMode.value; return }
  const n = puzzle.value.n
  const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -n, ArrowDown: n }[event.key]
  if (!step) return
  event.preventDefault()
  const buttons = [...board.value.querySelectorAll('.mine-cell')]
  const now = buttons.indexOf(document.activeElement)
  if (now < 0) return buttons[puzzle.value.start].focus()
  const sameRow = Math.floor(now / n) === Math.floor((now + step) / n)
  if (Math.abs(step) === 1 && !sameRow) return
  buttons[now + step]?.focus()
})

function resetToReady() {
  daily.value = false
  dailyRecord.value = readDaily()
  setup()
  ready()
}
onUnmounted(cancelPress)
resetToReady()
</script>

<template>
  <GameShell
    :session="session" :stats="stats" :progress="progress" :result="result" :dirty="acted"
    @start="startGame" @reset="resetToReady"
  >
    <template #title-actions>
      <button v-if="state === 'ready'" class="pill-button pill-blue daily-button" @click="startDaily">
        <CalendarDays :size="18" /> 今日挑戰<template v-if="dailyTime !== undefined">・完成 {{ formatTime(dailyTime) }}</template>
      </button>
    </template>
    <template #board>
      <div ref="board" class="mine-board" :class="{ flagging: flagMode }" :style="{ '--n': puzzle.n }">
        <span class="line-clue"></span>
        <template v-for="c in puzzle.n" :key="`c${c}`">
          <button v-if="lineAt('col', c - 1)" class="line-clue has-clue" :class="{ source: isShown(lineAt('col', c - 1)) }" :aria-label="`第 ${c} 直排共 ${lineAt('col', c - 1).total} 顆地雷`" @click="pickClue(lineAt('col', c - 1))">{{ lineAt('col', c - 1).total }}<i>▾</i></button>
          <span v-else class="line-clue"></span>
        </template>
        <template v-for="cell in cells" :key="cell">
          <template v-if="cell % puzzle.n === 0">
            <button v-if="lineAt('row', cell / puzzle.n)" class="line-clue has-clue row-clue" :class="{ source: isShown(lineAt('row', cell / puzzle.n)) }" :aria-label="`第 ${cell / puzzle.n + 1} 橫排共 ${lineAt('row', cell / puzzle.n).total} 顆地雷`" @click="pickClue(lineAt('row', cell / puzzle.n))">{{ lineAt('row', cell / puzzle.n).total }}<i>▸</i></button>
            <span v-else class="line-clue"></span>
          </template>
          <button
            class="mine-cell" :class="cellClass(cell)" :aria-label="cellLabel(cell)" :disabled="state !== 'playing'"
            @click="onCell(cell)" @contextmenu.prevent="onRightClick(cell)"
            @pointerdown="onPress(cell, $event)" @pointerup="cancelPress" @pointerleave="cancelPress" @pointercancel="cancelPress"
          >
            <Bomb v-if="showsMine(cell)" />
            <Flag v-else-if="flags.has(cell)" fill="currentColor" />
            <template v-else-if="opened.has(cell)">
              <Scale v-if="puzzle.clues[cell].kind === 'balance'" />
              <template v-else>{{ puzzle.clues[cell].total || '' }}</template>
            </template>
          </button>
        </template>
      </div>
    </template>
    <template #tip-actions>
      <button class="chip-button flag-mode" :class="{ active: flagMode }" :aria-pressed="flagMode" :disabled="state !== 'playing'" @click="flagMode = !flagMode"><Flag :size="18" /> 插旗</button>
      <HintButton :count="hints" :disabled="state !== 'playing'" @click="useHint" />
    </template>
  </GameShell>
</template>

<style lang="scss" src="./style.scss"></style>
