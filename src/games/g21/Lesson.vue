<script setup>
// A 和 B 的示範教學：先看三個例子，再自己算兩題。第一次玩會自動打開，之後可以隨時再看。
import { computed, nextTick, onMounted, ref } from 'vue'
import { X } from 'lucide-vue-next'
import { useKeydown } from '../../shared/input'
import { play } from '../../shared/sound'
import { compare } from './ab'

const emit = defineEmits(['close'])

const steps = [
  { title: 'A 是「全對」', secret: [5, 2, 4], guess: [5, 1, 6], text: '5 在密碼裡，位置也一樣，所以是 1 個 A。1 和 6 密碼裡沒有，不算。' },
  { title: 'B 是「換個位置」', secret: [5, 2, 4], guess: [3, 5, 6], text: '密碼裡有 5，可是放錯格子了，所以是 1 個 B。' },
  { title: 'A 和 B 一起出現', secret: [5, 2, 4], guess: [5, 4, 1], text: '5 全對，是 A；4 放錯格子，是 B。真正玩的時候，不會告訴你是哪個數字，要自己推理！' },
  { title: '換你試試看！', secret: [5, 2, 4], guess: [2, 5, 4], options: ['1A2B', '2A1B', '3A0B'], text: '4 全對，2 和 5 都放錯格子，所以是 1A2B！' },
  { title: '再來一題！', secret: [3, 1, 6], guess: [6, 1, 2], options: ['2A0B', '1A1B', '0A2B'], text: '1 全對，6 放錯格子，2 沒有，所以是 1A1B！' },
]
const index = ref(0)
const chosen = ref('') // 小測驗選的答案
const next = ref(null)

const step = computed(() => steps[index.value])
const answer = computed(() => {
  const { a, b } = compare(step.value.secret, step.value.guess)
  return `${a}A${b}B`
})
const solved = computed(() => !step.value.options || chosen.value === answer.value)
const last = computed(() => index.value === steps.length - 1)
const message = computed(() => {
  if (solved.value) return (step.value.options ? '答對了！' : '') + step.value.text
  if (chosen.value) return '再看一次：上下同一格、數字也相同才是 A；數字有出現、但不在同一格是 B。'
  return '猜的數字和密碼比一比，是幾A幾B呢？'
})

// 猜測第 i 格：'a' | 'b' | 'none'
function kind(i) {
  const { secret, guess } = step.value
  if (secret[i] === guess[i]) return 'a'
  return secret.includes(guess[i]) ? 'b' : 'none'
}
const guessKind = i => (solved.value ? kind(i) : '')
const secretKind = i => {
  const at = step.value.guess.indexOf(step.value.secret[i])
  return solved.value && at >= 0 ? kind(at) : ''
}
const badge = { a: 'A', b: 'B', none: '✕' }

function choose(option) {
  chosen.value = option
  play(option === answer.value ? 'good' : 'bad')
  if (solved.value) focusNext()
}
function go(change) {
  if (change > 0 && last.value) return emit('close')
  index.value += change
  chosen.value = ''
}
const focusNext = () => nextTick(() => next.value?.focus({ preventScroll: true }))

useKeydown(event => { if (event.key === 'Escape') emit('close') })
onMounted(focusNext)
</script>

<template>
  <div class="modal-backdrop" @click.self="emit('close')">
    <section class="help-modal ab-lesson" role="dialog" aria-modal="true" aria-label="A 和 B 的教學">
      <button class="round-button modal-close" aria-label="關閉教學" @click="emit('close')"><X :size="20" /></button>
      <h2>{{ step.title }}</h2>

      <div :key="index" class="lesson-board">
        <span class="lesson-label">密碼</span>
        <b v-for="(d, i) in step.secret" :key="`s${i}`" class="lesson-tile" :class="secretKind(i)">{{ d }}</b>
        <span class="lesson-label">你猜</span>
        <b v-for="(d, i) in step.guess" :key="`g${i}`" class="lesson-tile" :class="guessKind(i)">{{ d }}<i v-if="guessKind(i)">{{ badge[guessKind(i)] }}</i></b>
      </div>

      <div v-if="step.options" class="lesson-options">
        <button
          v-for="option in step.options" :key="option" :disabled="solved"
          :class="{ right: solved && option === answer, wrong: !solved && option === chosen }" @click="choose(option)"
        >{{ option }}</button>
      </div>
      <p v-else class="lesson-answer"><i class="score-a">{{ answer.slice(0, 2) }}</i><i class="score-b">{{ answer.slice(2) }}</i></p>

      <p class="lesson-text" aria-live="polite">{{ message }}</p>

      <div class="lesson-actions">
        <button v-if="index" class="pill-button pill-blue" @click="go(-1)">上一頁</button>
        <button ref="next" class="pill-button pill-yellow" :disabled="!solved" @click="go(1)">{{ last ? '我會了！' : '下一頁' }}</button>
      </div>
      <p class="lesson-dots" :aria-label="`第 ${index + 1} 頁，共 ${steps.length} 頁`"><i v-for="(_, i) in steps" :key="i" :class="{ on: i === index }"></i></p>
    </section>
  </div>
</template>
