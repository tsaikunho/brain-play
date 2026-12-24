<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { Plus, Minus, X, Divide, Timer } from 'lucide-vue-next'
import GameShell from './components/GameShell.vue'
import { useTimer } from './timer'
import { readBest, saveBest, shuffle, randInt } from './storage'
import { play } from './sound'

const game = {
  code: 'G11',
  title: '速算小高手',
  subtitle: '算得又快又準，挑戰時間！',
  theme: 'coral',
  readyText: '和聰聰熊一起比賽算數學吧！',
  tip: '答錯會扣 3 秒，看清楚再按喔！',
  deco: [{ icon: Plus, color: 'red' }, { icon: Minus, color: 'blue' }, { icon: X, color: 'green' }, { icon: Divide, color: 'purple' }],
  help: [
    '畫面會出現一道算式，從四個答案中選出正確的一個。',
    '也可以用鍵盤 1、2、3、4 選答案。',
    '答對越多越好；連續答對會有加分，答錯會扣 3 秒。',
    '時間結束時，答對題數達到目標就挑戰成功！',
  ],
}

const difficulties = [
  { id: 'easy', label: '簡單', description: '10 以內加減', detail: '60 秒・答對 12 題', time: 60, goal: 12, ops: ['+', '-'], max: 10 },
  { id: 'normal', label: '普通', description: '50 以內加減・乘法', detail: '60 秒・答對 12 題', time: 60, goal: 12, ops: ['+', '-', '×'], max: 50 },
  { id: 'hard', label: '困難', description: '100 以內四則運算', detail: '75 秒・答對 14 題', time: 75, goal: 14, ops: ['+', '-', '×', '÷'], max: 100 },
]

const difficulty = ref('easy')
const level = computed(() => difficulties.find(d => d.id === difficulty.value))
const state = ref('ready')
const action = ref('peek')
const message = ref('準備好動動腦了嗎？')
const question = ref({ text: '? + ? = ?', answer: 0, options: [1, 2, 3, 4] })
const correct = ref(0)
const wrong = ref(0)
const streak = ref(0)
const score = ref(0)
const feedback = ref(null) // { index, ok }
const isBest = ref(false)
let locked = false

const timer = useTimer({ limit: 60, onTimeout: finish })
const bestKey = computed(() => `brain-play-g11-best-${difficulty.value}`)
const best = ref(readBest(bestKey.value))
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

function say(a, text) { action.value = a; message.value = text }

function makeQuestion() {
  const { ops, max } = level.value
  const op = ops[randInt(0, ops.length - 1)]
  let a, b, answer
  if (op === '+') { answer = randInt(2, max); a = randInt(1, answer - 1); b = answer - a }
  if (op === '-') { a = randInt(2, max); b = randInt(1, a); answer = a - b }
  if (op === '×') { const top = max <= 50 ? 5 : 9; a = randInt(2, top); b = randInt(2, 9); answer = a * b }
  if (op === '÷') { b = randInt(2, 9); answer = randInt(2, 9); a = b * answer }
  const options = new Set([answer])
  while (options.size < 4) {
    const delta = randInt(1, Math.max(3, Math.round(answer * 0.25))) * (Math.random() < 0.5 ? -1 : 1)
    if (answer + delta >= 0) options.add(answer + delta)
  }
  question.value = { text: `${a} ${op} ${b} = ?`, answer, options: shuffle([...options]) }
}

function startGame() {
  correct.value = 0
  wrong.value = 0
  streak.value = 0
  score.value = 0
  feedback.value = null
  isBest.value = false
  locked = false
  makeQuestion()
  timer.reset(level.value.time)
  timer.start()
  state.value = 'playing'
  say('cheer', '開始！算出答案，越快越好！')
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
  isBest.value = saveBest(bestKey.value, score.value)
  best.value = readBest(bestKey.value)
  if (correct.value >= level.value.goal) {
    state.value = 'won'
    play('win')
    say('celebrate', `時間到！答對 ${correct.value} 題，你是速算小高手！`)
  } else {
    state.value = 'lost'
    play('lose')
    say('comfort', '時間到了！多練習幾次，一定會越來越快！')
  }
}

function onKeydown(event) {
  const i = ['1', '2', '3', '4'].indexOf(event.key)
  if (i >= 0 && state.value === 'playing') choose(i)
}
function resetToReady() {
  timer.reset(level.value.time)
  state.value = 'ready'
  correct.value = 0
  wrong.value = 0
  score.value = 0
  streak.value = 0
  question.value = { text: '? + ? = ?', answer: 0, options: [1, 2, 3, 4] }
  best.value = readBest(bestKey.value)
  say('peek', '選好難度了嗎？我們一起開始吧！')
}
function onHelp(open) {
  if (state.value !== 'playing') return
  open ? timer.stop() : timer.start()
}
onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => window.removeEventListener('keydown', onKeydown))
resetToReady()
</script>

<template>
  <GameShell
    v-model:difficulty="difficulty"
    :game="game" :state="state" :action="action" :message="message" :difficulties="difficulties"
    :stats="stats" :progress="progress" :result="result" :dirty="correct + wrong > 0"
    :chip="streak >= 3 ? `連對 x${streak}` : ''"
    @start="startGame" @reset="resetToReady" @help="onHelp"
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
