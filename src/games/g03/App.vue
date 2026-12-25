<script setup>
import { computed, ref } from 'vue'
import { Target } from 'lucide-vue-next'
import GameShell from '../../shared/components/GameShell.vue'
import ArrowPad from '../../shared/components/ArrowPad.vue'
import { useDaily } from '../../shared/daily'
import { useGame } from '../../shared/useGame'
import { useDirections } from '../../shared/input'
import { formatTime } from '../../shared/timer'
import { pick } from '../../shared/random'
import { play } from '../../shared/sound'

const info = {
  readyText: '和呼呼狐一起把數字排整齊吧！',
  tip: '先排好第一排，再排第一列，會比較簡單！',
  deco: [{ text: '1', color: 'purple' }, { text: '2', color: 'blue' }, { text: '3', color: 'orange' }, { text: '4', color: 'green' }],
  help: [
    '點一下空格旁邊的數字方塊，它就會滑進空格。',
    '同一排或同一列的方塊，可以一次推動好幾個。',
    '也可以用方向鍵、滑動或下方的方向按鈕移動。',
    '把數字從 1 開始依序排好，空格留在右下角就過關！',
    '步數越少星星越多：3×3 在 60 步、4×4 在 180 步、5×5 在 400 步以內，得三顆星。',
  ],
}

const difficulties = [
  { id: 'easy', label: '簡單', description: '輕鬆熱身', detail: '3×3 棋盤', size: 3, par: 60 },
  { id: 'normal', label: '普通', description: '經典挑戰', detail: '4×4 棋盤', size: 4, par: 180 },
  { id: 'hard', label: '困難', description: '高手試試', detail: '5×5 棋盤', size: 5, par: 400 },
]

const session = useGame('g03', {
  ...info,
  difficulties,
  initial: 'normal',
  lowerIsBetter: true,
})
const { difficulty, level, state, timer, best, isBest, say, record, ready, begin, end } = session
const daily = useDaily('g03', difficulty, { unit: '步' })
const { random, saveDaily } = daily

const size = computed(() => level.value.size)
const tiles = ref([])
const moves = ref(0)
const showGoal = ref(false)
const lastCorrect = ref(0)
const firstRowDone = ref(false)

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
  stars: moves.value <= level.value.par ? 3 : moves.value <= level.value.par * 2 ? 2 : 1,
  items: [{ label: '步數', value: moves.value }, { label: '時間', value: formatTime(timer.seconds.value) }],
}))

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
    const next = pick(neighbours(blank, n).filter(i => i !== prev), random)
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
  showGoal.value = false
  lastCorrect.value = correct.value
  firstRowDone.value = tiles.value.slice(0, size.value).every((v, i) => v === i + 1)
  begin('cheer', '出發！點空格旁邊的方塊移動看看！')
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
  record(moves.value)
  if (daily.isDaily.value) saveDaily(moves.value)
  end(true, `太棒了！只用了 ${moves.value} 步！`)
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

const { swipeStart, swipeEnd } = useDirections(move, () => state.value === 'playing', 30)

function resetToReady() {
  tiles.value = solved.value
  moves.value = 0
  showGoal.value = false
  ready('選好棋盤大小了嗎？我們一起開始吧！')
}

resetToReady()
</script>

<template>
  <GameShell
    :session="session" :daily="daily" :stats="stats" :progress="progress" :result="result" :dirty="moves > 0"
    @start="startGame" @reset="resetToReady"
  >
    <template #board>
      <div class="slide-wrap" @touchstart.passive="swipeStart" @touchend.passive="swipeEnd">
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
      <ArrowPad :disabled="state !== 'playing'" hint="點方塊、使用方向鍵或滑動棋盤，把方塊推進空格" @move="move" />
    </template>
  </GameShell>
</template>

<style lang="scss" src="./style.scss"></style>
