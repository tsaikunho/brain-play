<script setup>
import { computed, ref } from 'vue'
import { Plus, Minus, X, Divide, Timer } from 'lucide-vue-next'
import GameShell from '../../shared/components/GameShell.vue'
import { useDaily } from '../../shared/daily'
import { useGame } from '../../shared/useGame'
import { useKeydown } from '../../shared/input'
import { pick, randInt, shuffle } from '../../shared/random'
import { play } from '../../shared/sound'

const info = {
  readyText: '和聰聰熊一起比賽算數學吧！',
  tip: '答錯會扣 3 秒，看清楚再按喔！',
  deco: [{ icon: Plus, color: 'red' }, { icon: Minus, color: 'blue' }, { icon: X, color: 'green' }, { icon: Divide, color: 'purple' }],
  help: [
    '畫面會出現一道算式，從四個答案中選出正確的一個。',
    '也可以用鍵盤 1、2、3、4 選答案。',
    '答對越多越好；連續答對會有加分，答錯會扣 3 秒。',
    '時間結束時，答對題數達到目標就挑戰成功！',
    '過關時全部答對得三顆星，錯 2 題以內得兩顆。',
  ],
}

const difficulties = [
  { id: 'easy', label: '簡單', description: '10 以內加減', detail: '60 秒・答對 12 題', time: 60, goal: 12, ops: ['+', '-'], max: 10 },
  { id: 'normal', label: '普通', description: '50 以內加減・乘法', detail: '60 秒・答對 12 題', time: 60, goal: 12, ops: ['+', '-', '×'], max: 50 },
  { id: 'hard', label: '困難', description: '100 以內四則運算', detail: '75 秒・答對 14 題', time: 75, goal: 14, ops: ['+', '-', '×', '÷'], max: 100 },
]

const session = useGame('g11', {
  ...info,
  difficulties,
  onTimeout: finish,
})
const { difficulty, level, state, timer, best, isBest, say, record, ready, begin, end } = session
const daily = useDaily('g11', difficulty, { unit: '分', higherIsBetter: true })
const { random, saveDaily } = daily

const question = ref({ text: '? + ? = ?', answer: 0, options: [1, 2, 3, 4] })
const correct = ref(0)
const wrong = ref(0)
const streak = ref(0)
const score = ref(0)
const feedback = ref(null) // { index, ok }
let locked = false

const stats = computed(() => [
  { label: '時間', value: timer.remaining.value },
  { label: '答對', value: correct.value },
  { label: '分數', value: score.value },
  { label: '目標', value: level.value.goal, accent: true },
])
const progress = computed(() => Math.min(100, Math.round((correct.value / level.value.goal) * 100)))
const result = computed(() => ({
  title: state.value === 'won' ? (isBest.value ? '新紀錄！' : '算得好快！') : '差一點點！',
  text: state.value === 'won' ? `答對 ${correct.value} 題，達成目標！` : `目標是 ${level.value.goal} 題，這次答對 ${correct.value} 題。`,
  stars: state.value === 'won' ? (wrong.value === 0 ? 3 : wrong.value <= 2 ? 2 : 1) : undefined,
  items: [{ label: '答對', value: correct.value }, { label: '答錯', value: wrong.value }, { label: '分數', value: score.value }],
}))

function makeQuestion() {
  const { ops, max } = level.value
  const op = pick(ops, random)
  let a, b, answer
  if (op === '+') { answer = randInt(2, max, random); a = randInt(1, answer - 1, random); b = answer - a }
  if (op === '-') { a = randInt(2, max, random); b = randInt(1, a, random); answer = a - b }
  if (op === '×') { const top = max <= 50 ? 5 : 9; a = randInt(2, top, random); b = randInt(2, 9, random); answer = a * b }
  if (op === '÷') { b = randInt(2, 9, random); answer = randInt(2, 9, random); a = b * answer }
  const options = new Set([answer])
  while (options.size < 4) {
    const delta = randInt(1, Math.max(3, Math.round(answer * 0.25)), random) * (random() < 0.5 ? -1 : 1)
    if (answer + delta >= 0) options.add(answer + delta)
  }
  question.value = { text: `${a} ${op} ${b} = ?`, answer, options: shuffle([...options], random) }
}

function startGame() {
  correct.value = 0
  wrong.value = 0
  streak.value = 0
  score.value = 0
  feedback.value = null
  locked = false
  makeQuestion()
  begin('cheer', '開始！算出答案，越快越好！')
}

function choose(index) {
  if (state.value !== 'playing' || locked) return
  const ok = question.value.options[index] === question.value.answer
  feedback.value = { index, ok }
  locked = true
  if (ok) {
    correct.value += 1
    streak.value += 1
    score.value += 10 + (streak.value >= 3 ? 5 : 0)
    play(streak.value >= 3 ? 'combo' : 'good')
    if (streak.value % 5 === 0) say('jump', `連續答對 ${streak.value} 題！太強了！`)
    else if (correct.value === level.value.goal) say('jump', '達成目標了！繼續挑戰更多題！')
    else say('cheer', streak.value >= 3 ? `連對 ${streak.value} 題！` : '答對了！')
  } else {
    wrong.value += 1
    streak.value = 0
    timer.add(3)
    play('bad')
    say('think', `${question.value.text.replace('?', question.value.answer)}，扣 3 秒，下一題加油！`)
  }
  setTimeout(() => {
    feedback.value = null
    locked = false
    if (state.value === 'playing') makeQuestion()
  }, ok ? 350 : 900)
}

function finish() {
  record(score.value)
  if (correct.value >= level.value.goal) {
    if (daily.isDaily.value) saveDaily(score.value)
    end(true, `時間到！答對 ${correct.value} 題，你是速算小高手！`)
  } else end(false, '時間到了！多練習幾次，一定會越來越快！')
}

function onKeydown(event) {
  const i = ['1', '2', '3', '4'].indexOf(event.key)
  if (i >= 0 && state.value === 'playing') choose(i)
}
function resetToReady() {
  correct.value = 0
  wrong.value = 0
  score.value = 0
  streak.value = 0
  question.value = { text: '? + ? = ?', answer: 0, options: [1, 2, 3, 4] }
  ready()
}
useKeydown(onKeydown)
resetToReady()
</script>

<template>
  <GameShell
    :session="session" :daily="daily" :stats="stats" :progress="progress" :result="result" :dirty="correct + wrong > 0"
    :chip="streak >= 3 ? `連對 x${streak}` : ''"
    @start="startGame" @reset="resetToReady"
  >
    <template #board>
      <div class="quiz">
        <div class="time-bar" :class="{ low: timer.remaining.value <= 10 && state === 'playing' }">
          <Timer :size="18" /><span :style="{ width: `${(timer.remaining.value / level.time) * 100}%` }"></span>
        </div>
        <p :key="question.text" class="equation">{{ question.text }}</p>
        <div class="options">
          <button
            v-for="(value, i) in question.options" :key="`${question.text}-${i}`" class="option" :class="[`option-${i}`, feedback?.index === i ? (feedback.ok ? 'right' : 'wrong') : '', feedback && !feedback.ok && value === question.answer ? 'reveal' : '']"
            :disabled="state !== 'playing'" @click="choose(i)"
          >
            <small>{{ i + 1 }}</small>{{ value }}
          </button>
        </div>
      </div>
    </template>
    <template #tip-actions>
      <span class="best-chip">最高 {{ best ?? 0 }} 分</span>
    </template>
  </GameShell>
</template>

<style lang="scss" src="./style.scss"></style>
