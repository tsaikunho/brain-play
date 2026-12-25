<script setup>
import { computed, ref } from 'vue'
import { Shapes, Triangle, Square, RotateCw, Diamond } from 'lucide-vue-next'
import GameShell from '../../shared/components/GameShell.vue'
import HintButton from '../../shared/components/HintButton.vue'
import { dayNumber, useDaily } from '../../shared/daily'
import { pick, randInt } from '../../shared/random'
import { readBest } from '../../shared/storage'
import { useGame } from '../../shared/useGame'
import { FIGURES, buildFigure, rotate, matches, bbox } from './tangram'
import { formatTime } from '../../shared/timer'
import { play } from '../../shared/sound'

const info = {
  readyText: '和達達象一起動手拼拼看！',
  tip: '先放大三角形，小的拼板最後再補！',
  deco: [{ icon: Triangle, color: 'red' }, { icon: Square, color: 'green' }, { icon: Shapes, color: 'blue' }, { icon: Diamond, color: 'purple' }],
  help: [
    '把右邊的拼板拖到左邊的圖形裡。',
    '點一下拼板（不拖曳）可以把它轉 90 度。',
    '位置和方向都對了，拼板就會自動卡進去。',
    '7 片全部放好就完成！卡關時可以按「提示」。',
    '每用一次提示少一顆星。今日挑戰每用一次提示加 10 秒。',
  ],
}

const difficulties = [
  { id: 'easy', label: '簡單', description: '有分割線・不用旋轉', detail: `${FIGURES.length} 個圖形`, outline: true, rotate: false },
  { id: 'normal', label: '普通', description: '有分割線・需要旋轉', detail: `${FIGURES.length} 個圖形`, outline: true, rotate: true },
  { id: 'hard', label: '困難', description: '只有剪影・需要旋轉', detail: `${FIGURES.length} 個圖形`, outline: false, rotate: true },
]
const VIEW_W = 30
const VIEW_H = 21.5
const TARGET = [8.25, 10.75]
const TRAY = { x: 17.6, y: 0.4, w: 11.8 }

const figureIndex = ref(0)
const session = useGame('g08', {
  ...info,
  difficulties,
  lowerIsBetter: true,
  bestSuffix: () => `-${figureIndex.value % FIGURES.length}`,
})
const { difficulty, level, state, timer, isBest, say, record, ready, begin, end } = session
const daily = useDaily('g08', difficulty, { unit: '秒' })
const { random, saveDaily } = daily

const HINTS = 2
const slots = ref([])
const pieces = ref([])
const moves = ref(0)
const hints = ref(HINTS)
const svgRef = ref(null)
let drag = null

const figure = computed(() => FIGURES[figureIndex.value % FIGURES.length])
const placedCount = computed(() => pieces.value.filter(p => p.placed).length)
const stats = computed(() => [
  { label: '圖形', value: figure.value.name },
  { label: '時間', value: formatTime(timer.seconds.value) },
  { label: '步數', value: moves.value },
  { label: '完成', value: `${placedCount.value}/7`, accent: true },
])
const progress = computed(() => Math.round((placedCount.value / 7) * 100))
const result = computed(() => ({
  title: '拼好了！',
  text: `完成「${figure.value.name}」！`,
  stars: Math.max(1, 3 - (HINTS - hints.value)),
  badge: isBest.value ? '最快紀錄！' : '',
  items: [{ label: '時間', value: formatTime(timer.seconds.value) }, { label: '步數', value: moves.value }],
  again: '下一關',
}))

const vertsOf = piece => rotate(piece.base, piece.rot).map(([x, y]) => [x + piece.x, y + piece.y])
const pointsOf = verts => verts.map(p => p.map(v => v.toFixed(3)).join(',')).join(' ')

// 依序排進右側托盤（簡單的分層排列）
function layoutTray(list) {
  let x = TRAY.x, y = TRAY.y, rowH = 0
  const order = [...list].sort((a, b) => {
    const ba = bbox(rotate(a.base, a.rot)), bb = bbox(rotate(b.base, b.rot))
    return (bb.maxY - bb.minY) - (ba.maxY - ba.minY)
  })
  for (const piece of order) {
    const b = bbox(rotate(piece.base, piece.rot))
    const w = b.maxX - b.minX, h = b.maxY - b.minY
    if (x + w > TRAY.x + TRAY.w + 0.01) { x = TRAY.x; y += rowH + 0.2; rowH = 0 }
    piece.x = x - b.minX
    piece.y = y - b.minY
    x += w + 0.5
    rowH = Math.max(rowH, h)
  }
}

function setup() {
  slots.value = buildFigure(figure.value, ...TARGET)
  const list = slots.value.map(slot => ({
    id: slot.id, type: slot.type, color: slot.color, base: slot.local,
    rot: level.value.rotate ? randInt(1, 3, random) : 0,
    x: 0, y: 0, placed: false, slot: -1,
  }))
  // Q 是正方形，轉幾次都一樣；其餘拼板至少要轉一次才算有挑戰
  layoutTray(list)
  pieces.value = list
}

function startGame() {
  // 今日挑戰照順序輪流，三種難度的圖形也不同
  if (daily.isDaily.value) figureIndex.value = (dayNumber() + difficulties.findIndex(item => item.id === difficulty.value) * 5) % FIGURES.length
  else if (state.value === 'won') figureIndex.value += 1
  setup()
  moves.value = 0
  hints.value = HINTS
  begin('cheer', `這次要拼「${figure.value.name}」！把拼板拖到左邊吧！`)
}

function toSvg(event) {
  const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(svgRef.value.getScreenCTM().inverse())
  return [p.x, p.y]
}

function onPieceDown(piece, event) {
  if (state.value !== 'playing' || piece.placed) return
  event.preventDefault()
  svgRef.value.setPointerCapture?.(event.pointerId)
  const [x, y] = toSvg(event)
  drag = { piece, dx: piece.x - x, dy: piece.y - y, sx: x, sy: y, moved: false, t: Date.now() }
  // 拿起來的拼板放到最上層
  pieces.value = [...pieces.value.filter(p => p !== piece), piece]
}

function onMove(event) {
  if (!drag) return
  const [x, y] = toSvg(event)
  if (Math.hypot(x - drag.sx, y - drag.sy) > 0.3) drag.moved = true
  if (!drag.moved) return
  drag.piece.x = Math.min(VIEW_W, Math.max(0, x + drag.dx))
  drag.piece.y = Math.min(VIEW_H, Math.max(0, y + drag.dy))
}

function onUp() {
  if (!drag) return
  const { piece, moved } = drag
  drag = null
  moves.value += 1
  if (!moved) {
    piece.rot = (piece.rot + 1) % 4
    play('tap')
    return
  }
  trySnap(piece)
}

function trySnap(piece) {
  const local = rotate(piece.base, piece.rot)
  const taken = new Set(pieces.value.filter(p => p.placed).map(p => p.slot))
  const near = slots.value.filter(s => s.type === piece.type && !taken.has(s.id) && Math.hypot(s.c[0] - piece.x, s.c[1] - piece.y) < 1.6)
  const slot = near.find(s => matches(local, s.local))
  if (slot) {
    piece.x = slot.c[0]
    piece.y = slot.c[1]
    piece.placed = true
    piece.slot = slot.id
    if (placedCount.value === 7) return win()
    play('good')
    say(placedCount.value >= 5 ? 'jump' : 'cheer', placedCount.value >= 5 ? `只剩 ${7 - placedCount.value} 片了！` : '卡進去了！好棒！')
  } else if (near.length) {
    play('bad')
    say('think', '位置差不多了，點一下拼板轉轉看方向！')
  }
}

function useHint() {
  if (state.value !== 'playing' || hints.value <= 0) return
  const taken = new Set(pieces.value.filter(p => p.placed).map(p => p.slot))
  for (const piece of pieces.value.filter(p => !p.placed)) {
    const slot = slots.value.find(s => s.type === piece.type && !taken.has(s.id))
    if (!slot) continue
    const rot = [0, 1, 2, 3].find(r => matches(rotate(piece.base, r), slot.local))
    if (rot === undefined) continue
    hints.value -= 1
    Object.assign(piece, { rot, x: slot.c[0], y: slot.c[1], placed: true, slot: slot.id })
    moves.value += 1
    if (placedCount.value === 7) return win()
    return say('think', '這一片我幫你放好了！')
  }
}

function win() {
  record(timer.seconds.value)
  if (daily.isDaily.value) saveDaily(timer.seconds.value + (HINTS - hints.value) * 10)
  end(true, `「${figure.value.name}」拼好了！你好厲害！`)
}

// 先玩還沒拼過的圖形；都拼過了就隨機
function chooseFigure() {
  const all = FIGURES.map((_, i) => i)
  const fresh = all.filter(i => readBest(`brain-play-g08-best-${difficulty.value}-${i}`) === null)
  return fresh.length ? fresh[0] : pick(all)
}
function resetToReady() {
  figureIndex.value = chooseFigure()
  setup()
  moves.value = 0
  ready()
}
resetToReady()
</script>

<template>
  <GameShell
    :session="session" :daily="daily" :stats="stats" :progress="progress" :result="result" :dirty="moves > 0"
    @start="startGame" @reset="resetToReady"
  >
    <template #board>
      <svg
        ref="svgRef" class="tangram-board" :viewBox="`0 0 ${VIEW_W} ${VIEW_H}`" role="img" :aria-label="`七巧板：${figure.name}`"
        @pointermove="onMove" @pointerup="onUp" @pointercancel="onUp"
      >
        <rect x="0.2" y="0.2" width="16.3" :height="VIEW_H - 0.4" rx="1" class="target-area" />
        <rect :x="TRAY.x - 0.5" y="0.2" :width="VIEW_W - TRAY.x + 0.3" :height="VIEW_H - 0.4" rx="1" class="tray-area" />
        <polygon v-for="slot in slots" :key="`s${slot.id}`" :points="pointsOf(slot.verts)" class="slot" :class="{ outline: level.outline }" />
        <polygon
          v-for="piece in pieces" :key="`p${piece.id}`" :points="pointsOf(vertsOf(piece))" class="piece"
          :class="{ placed: piece.placed }" :fill="piece.color" @pointerdown="onPieceDown(piece, $event)"
        />
      </svg>
    </template>
    <template #tip-actions>
      <span class="rotate-note"><RotateCw :size="16" /> 點一下旋轉</span>
      <HintButton :count="hints" :disabled="state !== 'playing'" @click="useHint" />
    </template>
  </GameShell>
</template>

<style lang="scss" src="./style.scss"></style>
