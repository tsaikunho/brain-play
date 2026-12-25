<script setup>
import { computed, ref } from 'vue'
import { Undo2 } from 'lucide-vue-next'
import GameShell from '../../shared/components/GameShell.vue'
import ArrowPad from '../../shared/components/ArrowPad.vue'
import { useDaily } from '../../shared/daily'
import { useGame } from '../../shared/useGame'
import { useDirections } from '../../shared/input'
import { play } from '../../shared/sound'

const difficulties = [
  { id: 'easy', label: '簡單', description: '輕鬆熱身', detail: '目標 1024', target: 1024 },
  { id: 'normal', label: '普通', description: '經典挑戰', detail: '目標 2048', target: 2048 },
  { id: 'hard', label: '困難', description: '高手試試', detail: '目標 4096', target: 4096 },
]

const session = useGame('g01', {
  theme: 'default',
  readyText: '和聰聰熊一起合併數字吧！',
  tip: '角落策略更容易合併更大的數字！',
  deco: [{ text: '2', color: 'purple' }, { text: '4', color: 'blue' }, { text: '8', color: 'orange' }, { text: '16', color: 'green' }],
  help: [
    '使用方向鍵或手指滑動，移動所有數字方塊。',
    '兩個相同數字碰在一起，就會合併成更大的數字。',
    '每次移動後，棋盤會新增一個 2 或 4。',
    '達成本局目標數字即可過關；棋盤沒有空格且無法合併時，遊戲結束。',
    '過關時沒用復原得三顆星，用 3 次以內得兩顆。',
  ],
  difficulties,
  initial: 'normal',
  timed: false,
})
const { difficulty, level, state, best, say, record, ready, begin, end } = session
const daily = useDaily('g01', difficulty, { unit: '步' })
const { random, saveDaily } = daily

const board = ref([])
const score = ref(0)
const moves = ref(0)
const combo = ref(0)
const history = ref([])
const undos = ref(0)
let rolls = [] // 每日挑戰：第幾步出現什麼方塊都固定，復原後也不會變

const target = computed(() => level.value.target)
const canUndo = computed(() => history.value.length > 0 && state.value === 'playing')
const progress = computed(() => Math.min(100, Math.round((Math.max(...board.value) / target.value) * 100)))
const formatNumber = value => value.toLocaleString('en-US')
const stats = computed(() => [
  { label: '分數', value: formatNumber(score.value) },
  { label: '最高分', value: formatNumber(best.value ?? 0) },
  { label: '移動次數', value: moves.value },
  { label: '目標', value: target.value, accent: true },
])
const result = computed(() => ({
  text: state.value === 'won' ? `你成功合成 ${target.value}` : '數字已經沒有空間移動囉！',
  stars: state.value === 'won' ? (undos.value === 0 ? 3 : undos.value <= 3 ? 2 : 1) : undefined,
  items: [{ label: '本次分數', value: formatNumber(score.value) }, { label: '步數', value: moves.value }, { label: '復原', value: undos.value }],
}))

function clearBoard() {
  board.value = Array(16).fill(0)
  score.value = 0
  moves.value = 0
  combo.value = 0
  history.value = []
  undos.value = 0
  rolls = []
}
// number：這一局的第幾個新方塊
function addRandomTile(number) {
  const empty = board.value.map((v, i) => v === 0 ? i : -1).filter(i => i >= 0)
  while (rolls.length <= number) rolls.push([random(), random()])
  const [place, kind] = daily.isDaily.value ? rolls[number] : [random(), random()]
  if (empty.length) board.value[empty[Math.floor(place * empty.length)]] = kind < 0.9 ? 2 : 4
}

function startGame() {
  clearBoard()
  addRandomTile(0)
  addRandomTile(1)
  begin('cheer', '出發！把相同的數字合在一起吧！')
}

function snapshot() {
  history.value.push({ board: [...board.value], score: score.value, moves: moves.value, combo: combo.value })
  if (history.value.length > 20) history.value.shift()
}
function undoMove() {
  if (!canUndo.value) return
  const previous = history.value.pop()
  board.value = previous.board
  score.value = previous.score
  moves.value = previous.moves
  combo.value = previous.combo
  undos.value += 1
  say('think', '沒問題，我們再試一次！')
}

function mergeLine(line) {
  const values = line.filter(Boolean)
  const merged = []
  let gained = 0
  let merges = 0
  for (let i = 0; i < values.length; i++) {
    if (values[i] === values[i + 1]) {
      merged.push(values[i] * 2)
      gained += values[i] * 2
      merges += 1
      i += 1
    } else {
      merged.push(values[i])
    }
  }
  while (merged.length < 4) merged.push(0)
  return { line: merged, gained, merges }
}

// 第 n 排在該方向上的四個格子，由靠邊的那格開始
function lineCells(direction, n) {
  const order = direction === 'left' || direction === 'up' ? [0, 1, 2, 3] : [3, 2, 1, 0]
  const horizontal = direction === 'left' || direction === 'right'
  return order.map(k => horizontal ? n * 4 + k : k * 4 + n)
}

function move(direction) {
  if (state.value !== 'playing') return
  const next = Array(16).fill(0)
  let gained = 0
  let merges = 0
  for (let n = 0; n < 4; n++) {
    const cells = lineCells(direction, n)
    const merged = mergeLine(cells.map(i => board.value[i]))
    cells.forEach((cell, i) => { next[cell] = merged.line[i] })
    gained += merged.gained
    merges += merged.merges
  }
  if (next.every((value, i) => value === board.value[i])) return

  snapshot()
  board.value = next
  score.value += gained
  moves.value += 1
  combo.value = merges > 0 ? combo.value + 1 : 0
  addRandomTile(moves.value + 1)
  if (score.value > (best.value ?? 0)) record(score.value)

  if (board.value.some(value => value >= target.value)) {
    if (daily.isDaily.value) saveDaily(moves.value)
    return end(true, `太棒了！我們合成 ${target.value} 了！`)
  }
  if (!hasMoves()) return end(false, '已經很努力了！休息一下，再挑戰一次吧。')

  play(merges >= 2 ? 'combo' : merges ? 'good' : 'tap')
  if (merges >= 2) say('jump', `連續合併好厲害！這次增加 ${gained} 分！`)
  else if (merges === 1) say('cheer', '合併成功！繼續保持！')
  else say('think', '慢慢想，下一步怎麼走呢？')
}

function hasMoves() {
  return board.value.some((value, i) =>
    value === 0 || (i % 4 < 3 && value === board.value[i + 1]) || (i < 12 && value === board.value[i + 4]))
}

const { swipeStart, swipeEnd } = useDirections(move, () => state.value === 'playing')

function resetToReady(text) {
  clearBoard()
  ready(text)
}
resetToReady('一起動動腦！今天也來挑戰更大的數字吧！')
</script>

<template>
  <GameShell
    :session="session" :daily="daily" :stats="stats" :progress="progress" :result="result" :dirty="moves > 0"
    :chip="combo >= 2 ? `連擊 x${combo}` : ''"
    @start="startGame" @reset="resetToReady()"
  >
    <template #board>
      <div class="merge-board" @touchstart.passive="swipeStart" @touchend.passive="swipeEnd" @pointerdown="swipeStart" @pointerup="swipeEnd">
        <div v-for="(value, index) in board" :key="index" class="tile" :class="value ? `tile-${value}` : 'tile-empty'">
          <span v-if="value" :key="value">{{ value }}</span>
        </div>
      </div>
    </template>
    <template #tip-actions>
      <button class="chip-button" :disabled="!canUndo" aria-label="撤銷上一步" @click="undoMove"><Undo2 :size="20" /> 撤銷</button>
    </template>
    <template #controls>
      <ArrowPad :disabled="state !== 'playing'" hint="使用方向鍵或滑動棋盤，移動所有數字方塊" @move="move" />
    </template>
  </GameShell>
</template>

<style lang="scss" src="./style.scss"></style>
