<script setup>
import { computed, ref } from 'vue'
import { BookOpen, Lightbulb, Delete, Puzzle, MessageCircle } from 'lucide-vue-next'
import GameShell from '../../shared/components/GameShell.vue'
import HintButton from '../../shared/components/HintButton.vue'
import { useDaily } from '../../shared/daily'
import { useGame } from '../../shared/useGame'
import * as bank from './questions'
import { shuffle } from '../../shared/random'
import { play } from '../../shared/sound'

const info = {
  readyText: '和咪咪貓一起來猜猜看！',
  tip: '先想想答案有幾個字，再從下面挑出來！',
  deco: [{ text: '字', color: 'red' }, { icon: BookOpen, color: 'blue' }, { text: '謎', color: 'purple' }, { icon: Lightbulb, color: 'yellow' }],
  help: [
    '看提示，想一想答案是什麼。',
    '點下面的字，依序填進格子；點格子裡的字可以拿回來。',
    '格子填滿就會自動對答案；答錯會失去一顆愛心。',
    '共 8 題，愛心用完就結束。卡住時可以按「提示」！',
    '過關時剩幾顆愛心就得幾顆星。',
  ],
}

const difficulties = [
  { id: 'easy', label: '簡單', description: '猜猜看', detail: '兩個字的答案', pool: 'easy', tiles: 8 },
  { id: 'normal', label: '普通', description: '猜猜看', detail: '三個字的答案', pool: 'normal', tiles: 10 },
  { id: 'hard', label: '困難', description: '成語填空', detail: '四字成語', pool: 'hard', tiles: 8 },
]
const ROUNDS = 8
const HEARTS = 3
const HINTS = 3

const session = useGame('g09', {
  ...info,
  difficulties,
  timed: false,
})
const { difficulty, level, state, isBest, say, record, ready, begin, end } = session
const daily = useDaily('g09', difficulty, { unit: '分', higherIsBetter: true })
const { random, saveDaily } = daily

const questions = ref([])
const index = ref(0)
const slots = ref([]) // { char, tile, given, locked }
const tiles = ref([]) // { id, char, used }
const hearts = ref(HEARTS)
const hints = ref(HINTS)
const score = ref(0)
const correct = ref(0)
const streak = ref(0)
const wrong = ref(false)
const solved = ref(false)
let waitTimer = null

const question = computed(() => questions.value[index.value])
const stats = computed(() => [
  { label: '題目', value: `${Math.min(index.value + 1, ROUNDS)}/${ROUNDS}` },
  { label: '答對', value: correct.value },
  { label: '愛心', value: '♥'.repeat(hearts.value) || '0' },
  { label: '分數', value: score.value, accent: true },
])
const progress = computed(() => Math.round((index.value / ROUNDS) * 100))
const result = computed(() => state.value === 'won'
  ? { title: '答對囉！', text: `${ROUNDS} 題全部完成！`, badge: isBest.value ? '新紀錄！' : '', stars: hearts.value,
      items: [{ label: '答對', value: `${correct.value}/${ROUNDS}` }, { label: '分數', value: score.value }] }
  : { title: '再試一次！', text: `愛心用完了，答對 ${correct.value} 題。`, items: [{ label: '答對', value: correct.value }, { label: '分數', value: score.value }] })

function loadQuestion() {
  const q = question.value
  const chars = [...q.answer]
  const blanks = q.mask ?? chars.map((_, i) => i)
  slots.value = chars.map((char, i) => ({ char, given: !blanks.includes(i), tile: null, locked: false }))
  const need = blanks.map(i => chars[i])
  const pool = shuffle([...new Set(bank.decoys[level.value.pool])].filter(c => !chars.includes(c)), random)
  tiles.value = shuffle([...need, ...pool.slice(0, level.value.tiles - need.length)], random).map((char, id) => ({ id, char, used: false }))
  solved.value = false
}

function startGame() {
  clearTimeout(waitTimer)
  questions.value = shuffle(bank[level.value.pool], random).slice(0, ROUNDS)
  index.value = 0
  hearts.value = HEARTS
  hints.value = HINTS
  score.value = 0
  correct.value = 0
  streak.value = 0
  loadQuestion()
  begin('cheer', level.value.pool === 'hard' ? '把成語缺少的字填進去吧！' : '看看提示，答案是什麼呢？')
}

function pickTile(tile) {
  if (state.value !== 'playing' || tile.used || solved.value) return
  const slot = slots.value.find(s => !s.given && !s.tile)
  if (!slot) return
  slot.tile = tile
  tile.used = true
  play('tap')
  if (slots.value.every(s => s.given || s.tile)) check()
}

function removeSlot(slot) {
  if (state.value !== 'playing' || slot.given || !slot.tile || slot.locked || solved.value) return
  slot.tile.used = false
  slot.tile = null
}

function check() {
  const ok = slots.value.every(s => s.given || s.tile.char === s.char)
  if (ok) {
    solved.value = true
    correct.value += 1
    streak.value += 1
    score.value += 100 + (streak.value >= 3 ? 20 : 0)
    play(streak.value >= 3 ? 'combo' : 'good')
    say(streak.value >= 3 ? 'jump' : 'cheer', streak.value >= 3 ? `連續答對 ${streak.value} 題！好聰明！` : `答對了！就是「${question.value.answer}」！`)
    waitTimer = setTimeout(next, 1100)
    return
  }
  hearts.value -= 1
  streak.value = 0
  wrong.value = true
  play('bad')
  setTimeout(() => {
    wrong.value = false
    slots.value.forEach(s => { if (!s.given && !s.locked && s.tile) { s.tile.used = false; s.tile = null } })
  }, 600)
  if (hearts.value <= 0) {
    waitTimer = setTimeout(lose, 650)
    return say('comfort', `答案是「${question.value.answer}」，沒關係！`)
  }
  say('think', '好像不太對，再想想看！')
}

function next() {
  if (index.value + 1 >= ROUNDS) return win()
  index.value += 1
  loadQuestion()
  say('think', '下一題來囉！')
}

function useHint() {
  if (state.value !== 'playing' || hints.value <= 0 || solved.value) return
  const slot = slots.value.find(s => !s.given && !s.locked && (!s.tile || s.tile.char !== s.char))
  if (!slot) return
  hints.value -= 1
  score.value = Math.max(0, score.value - 20)
  if (slot.tile) { slot.tile.used = false; slot.tile = null }
  let tile = tiles.value.find(t => !t.used && t.char === slot.char)
  if (!tile) { // 正確的字被放到別格了，先拿回來
    const other = slots.value.find(s => !s.given && !s.locked && s.tile?.char === slot.char)
    tile = other.tile
    other.tile = null
  }
  slot.tile = tile
  slot.locked = true
  tile.used = true
  say('think', `第 ${slots.value.indexOf(slot) + 1} 個字是「${slot.char}」！`)
  if (slots.value.every(s => s.given || s.tile)) check()
}

function clearSlots() {
  slots.value.forEach(removeSlot)
}

function win() {
  record(score.value)
  if (daily.isDaily.value) saveDaily(score.value)
  end(true, `全部完成！答對 ${correct.value} 題，你是解謎王！`)
}
function lose() {
  end(false, '愛心用完了，休息一下，我們再挑戰一次！')
}

function resetToReady() {
  clearTimeout(waitTimer)
  questions.value = shuffle(bank[level.value.pool], random).slice(0, ROUNDS)
  index.value = 0
  hearts.value = HEARTS
  score.value = 0
  correct.value = 0
  loadQuestion()
  ready('選好題型了嗎？我們一起開始吧！')
}
resetToReady()
</script>

<template>
  <GameShell
    :session="session" :daily="daily" :stats="stats" :progress="progress" :result="result" :dirty="index > 0 || hearts < HEARTS"
    :chip="streak >= 3 ? `連對 x${streak}` : ''"
    @start="startGame" @reset="resetToReady"
  >
    <template #board>
      <div class="riddle">
        <div class="riddle-hint">
          <span class="riddle-label"><MessageCircle :size="16" /> 第 {{ index + 1 }} 題・{{ level.pool === 'hard' ? '成語填空' : '提示' }}</span>
          <p>{{ question?.hint }}</p>
        </div>
        <div class="answer-slots" :class="{ wrong, solved }">
          <button
            v-for="(slot, i) in slots" :key="`${index}-${i}`" class="answer-slot"
            :class="{ given: slot.given, filled: slot.tile, locked: slot.locked }"
            :aria-label="slot.given ? slot.char : slot.tile ? `${slot.tile.char}，點一下拿回` : '空格'"
            @click="removeSlot(slot)"
          >{{ slot.given ? slot.char : slot.tile?.char || '' }}</button>
        </div>
        <div class="char-tiles">
          <button
            v-for="tile in tiles" :key="`${index}-${tile.id}`" class="char-tile" :class="{ used: tile.used }"
            :disabled="state !== 'playing' || tile.used" @click="pickTile(tile)"
          >{{ tile.char }}</button>
        </div>
      </div>
    </template>
    <template #tip-actions>
      <button class="chip-button" :disabled="state !== 'playing'" @click="clearSlots"><Delete :size="18" /> 清除</button>
      <HintButton :count="hints" :disabled="state !== 'playing'" @click="useHint" />
    </template>
  </GameShell>
</template>

<style lang="scss" src="./style.scss"></style>
