<script setup>
import { computed, nextTick, ref, shallowRef } from 'vue'
import { Delete, GraduationCap, Pencil, Search } from 'lucide-vue-next'
import GameShell from '../../shared/components/GameShell.vue'
import HintButton from '../../shared/components/HintButton.vue'
import { useDaily } from '../../shared/daily'
import { useGame } from '../../shared/useGame'
import { useKeydown } from '../../shared/input'
import { play } from '../../shared/sound'
import { readText, saveText } from '../../shared/storage'
import Lesson from './Lesson.vue'
import { allCodes, compare, findConflict, findHint, fits, makeSecret } from './ab'

const HINTS = 3
const TEN = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0]
// good：這個次數以內多一顆星；check：'before' 猜之前提醒、'after' 猜完才說明、不填就不提醒
const difficulties = [
  { id: 'easy', label: '簡單', description: '3 個數字', detail: '只用 1–6，猜 8 次', digits: [1, 2, 3, 4, 5, 6], length: 3, limit: 8, good: 5, check: 'before' },
  { id: 'normal', label: '普通', description: '4 個數字', detail: '用 0–9，猜 10 次', digits: TEN, length: 4, limit: 10, good: 7, check: 'after' },
  { id: 'hard', label: '困難', description: '5 個數字', detail: '用 0–9，猜 12 次', digits: TEN, length: 5, limit: 12, good: 8 },
]

let helpOpen = false
const session = useGame('g21', {
  difficulties,
  timed: false,
  lowerIsBetter: true,
  onHelp: open => { helpOpen = open },
  readyText: '我想好了一組密碼，你能推理出來嗎？',
  tip: 'A 是數字和位置都對，B 是數字對、位置不對！',
  deco: [{ text: 'A', color: 'green' }, { icon: Search, color: 'blue' }, { text: 'B', color: 'orange' }, { text: '?', color: 'purple' }],
  help: [
    '猜出藏起來的密碼，每個數字都不重複，0 也可以放在第一格。',
    'A：數字對、位置也對。B：數字對，但位置不對。例如密碼 123，猜 135 會得到 1A1B。',
    '「可能答案」會告訴你還剩幾種，猜得越聰明，減少得越快！',
    '分不清 A 和 B 時，按「教學」看例子，還能自己試算。',
    '按「記號」再點數字，可以記下「沒有」或「一定有」，幫自己整理線索。',
    '簡單、普通、困難分別在 5、7、8 次以內猜中多一顆星，沒用提示再多一顆。今日挑戰每用一次提示多算一次。',
  ],
})
const { difficulty, level, state, best, isBest, say, record, ready, begin, end } = session
const daily = useDaily('g21', difficulty, { unit: '次' })
const { random, saveDaily } = daily

const secret = ref([])
const clues = ref([]) // [{ guess, a, b, left }]，left 為猜完後還剩幾種可能
const candidates = shallowRef([])
const slots = ref([])
const cursor = ref(0)
const marks = ref({}) // 數字 -> 'out' | 'in'
const found = ref({}) // 位置 -> 提示確定過的數字
const marking = ref(false)
const hints = ref(HINTS)
const warned = ref('') // 已經提醒過的猜測，再按一次就照樣送出
const conflict = ref(-1)
const review = ref(false)
const LESSON_KEY = 'brain-play-g21-lesson'
const lesson = ref(false) // 是否正在看 A、B 教學

const playing = computed(() => state.value === 'playing')
const full = computed(() => slots.value.every(v => v !== null))
const stats = computed(() => [
  { label: '猜了', value: `${clues.value.length}/${level.value.limit}` },
  { label: '最少次數', value: best.value ?? '--' },
  { label: '可能答案', value: candidates.value.length, accent: true },
])
const stars = computed(() => 1 + (clues.value.length <= level.value.good) + (hints.value === HINTS))
const result = computed(() => {
  const items = [{ label: '猜了', value: `${clues.value.length} 次` }, { label: '提示', value: HINTS - hints.value }]
  return state.value === 'won'
    ? { title: '破解成功！', text: `密碼就是 ${secret.value.join('')}！`, stars: stars.value, badge: isBest.value ? '新紀錄！' : '', items }
    : { title: '差一點點！', text: `密碼是 ${secret.value.join('')}，看看線索怎麼推出來的吧！`, items }
})

function load() {
  secret.value = makeSecret(level.value, random)
  candidates.value = allCodes(level.value)
  clues.value = []
  marks.value = {}
  found.value = {}
  marking.value = false
  hints.value = HINTS
  review.value = false
  clearSlots()
}
function clearSlots() {
  slots.value = Array(level.value.length).fill(null)
  cursor.value = 0
  warned.value = ''
  conflict.value = -1
}
function startGame() {
  load()
  helpOpen = false
  begin('cheer', '還沒有線索，先隨便猜一組看看吧！')
  if (!readText(LESSON_KEY)) lesson.value = true // 第一次玩先看教學
}
function closeLesson() {
  lesson.value = false
  saveText(LESSON_KEY, 'done')
}
function resetToReady() {
  load()
  ready('密碼要幾個數字呢？選好就開始推理吧！')
}

function moveCursor() {
  const next = slots.value.findIndex(v => v === null)
  if (next >= 0) cursor.value = next
}
function tapSlot(i) {
  if (!playing.value) return
  slots.value[i] = null
  cursor.value = i
  conflict.value = -1
}
function toggleMark(digit) {
  const next = { undefined: 'out', out: 'in', in: undefined }[marks.value[digit]]
  marks.value = { ...marks.value, [digit]: next }
  play('tap')
}
function putDigit(digit) {
  if (!playing.value || helpOpen || !level.value.digits.includes(digit)) return
  if (marking.value) return toggleMark(digit)
  const used = slots.value.indexOf(digit)
  if (used >= 0) return tapSlot(used)
  slots.value[cursor.value] = digit
  conflict.value = -1
  play('tap')
  moveCursor()
}
function eraseLast() {
  if (!playing.value) return
  if (slots.value[cursor.value] !== null) return tapSlot(cursor.value)
  for (let i = cursor.value - 1; i >= 0; i--) if (slots.value[i] !== null) return tapSlot(i)
  const last = slots.value.findLastIndex(v => v !== null)
  if (last >= 0) tapSlot(last)
}

function submit() {
  if (!playing.value || helpOpen) return
  if (!full.value) return say('think', `要填滿 ${level.value.length} 個數字才能猜喔！`)
  const guess = [...slots.value], key = guess.join('')
  const problem = findConflict(guess, clues.value)
  if (problem && level.value.check === 'before' && warned.value !== key) {
    warned.value = key
    conflict.value = problem.index
    play('bad')
    return say('think', `等一下！${problem.text}。想改就點格子，不改就再按一次「猜」。`)
  }
  const { a, b } = compare(secret.value, guess)
  const before = candidates.value.length
  candidates.value = candidates.value.filter(code => fits(code, { guess, a, b }))
  clues.value.push({ guess, a, b, left: candidates.value.length })
  clearSlots()
  if (a === level.value.length) return win()
  if (clues.value.length >= level.value.limit) return end(false, `密碼是 ${secret.value.join('')}，下次一定可以！`)
  const left = candidates.value.length
  play(a + b ? 'good' : 'tap')
  if (problem && level.value.check === 'after') {
    conflict.value = problem.index
    return say('think', `${a}A${b}B！不過${problem.text}，所以這組不可能是答案喔。`)
  }
  if (left === 1) say('jump', `${a}A${b}B！只剩一種可能了，你推得出來嗎？`)
  else if (a + b === 0) say('jump', `0A0B！這 ${level.value.length} 個數字都沒有，是很棒的線索！`)
  else if (left === before) say('think', `${a}A${b}B，但沒有得到新線索，換個猜法吧！`)
  else say('cheer', `${a}A${b}B！從 ${before} 種縮小到 ${left} 種了！`)
}
function win() {
  const count = clues.value.length
  record(count)
  if (daily.isDaily.value) saveDaily(count + HINTS - hints.value)
  end(true, count === 1 ? '第一次就猜中，太神奇了！' : `只猜了 ${count} 次就破解密碼！`)
}

function useHint() {
  if (!playing.value || hints.value <= 0) return
  if (!clues.value.length) return say('think', '還沒有線索，先猜一次就能開始推理了！')
  const known = ({ type, digit, pos }) => (type === 'at' ? found.value[pos] === digit : marks.value[digit] === type)
  const hint = findHint(level.value, clues.value, candidates.value, known)
  // 推薦的猜測已經填好了，再按一次不扣次數
  if (hint.guess?.join() === slots.value.join()) return say('think', `就猜 ${hint.guess.join('')} 吧，猜完會有新線索！`)
  hints.value -= 1
  if (hint.guess) {
    clearSlots()
    slots.value = [...hint.guess]
  } else {
    const { type, digit, pos } = hint.fact
    marks.value = { ...marks.value, [digit]: type === 'out' ? 'out' : 'in' }
    if (type === 'at') found.value = { ...found.value, [pos]: digit }
  }
  play('combo')
  say('think', hint.text)
}

function onKeydown(event) {
  if (!playing.value || helpOpen || lesson.value || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return
  // 用按鍵位置判斷，開著中文輸入法也能輸入；數字鍵盤關閉 NumLock 時是方向鍵，不處理
  const digit = event.code.match(/^(?:Digit|Numpad)(\d)$/)?.[1]
  if (digit && (/^\d$/.test(event.key) || event.key === 'Process')) {
    document.activeElement?.blur() // 剛按過提示等按鈕時，打完數字按 Enter 才不會又按到它
    return putDigit(Number(digit))
  }
  if (event.key === 'Backspace') {
    event.preventDefault()
    return eraseLast()
  }
  // 焦點在遊戲區以外的按鈕時，Enter 照常按下那個按鈕
  if (event.key === 'Enter' && !event.repeat && (event.target === document.body || event.target.closest?.('.ab-wrap'))) {
    event.preventDefault()
    submit()
  }
}
useKeydown(onKeydown)

// 看完線索再回到結算
async function showReview(on) {
  review.value = on
  await nextTick()
  if (on) document.querySelector('.ab-wrap')?.scrollIntoView({ block: 'nearest' })
}
const markText = { out: '，記號：沒有', in: '，記號：一定有' }
resetToReady()
</script>

<template>
  <GameShell
    :session="session" :daily="daily" :stats="stats" :result="result" :dirty="clues.length > 0" :hide-result="review"
    @start="startGame" @reset="resetToReady"
  >
    <template #board>
      <div class="ab-wrap">
        <ol class="clue-list" :style="{ '--rows': level.limit / 2, '--n': level.length }" aria-label="猜過的線索">
          <li v-for="n in level.limit" :key="n" class="clue" :class="{ empty: !clues[n - 1], conflict: conflict === n - 1, solved: clues[n - 1]?.a === level.length }">
            <small>{{ n }}</small>
            <template v-if="clues[n - 1]">
              <span class="clue-digits"><b v-for="d in clues[n - 1].guess" :key="d" :class="marks[d]">{{ d }}</b></span>
              <span v-if="review" class="clue-left">剩 {{ clues[n - 1].left }}</span>
              <span v-else class="clue-score"><i class="score-a">{{ clues[n - 1].a }}A</i><i class="score-b">{{ clues[n - 1].b }}B</i></span>
            </template>
          </li>
        </ol>

        <div v-if="review" class="review-bar">
          <p>「剩」是猜完那次後，還有幾種可能的答案。密碼：<b>{{ secret.join('') }}</b></p>
          <button class="pill-button pill-yellow" @click="showReview(false)">看完了</button>
        </div>
        <template v-else>
          <div class="guess-row">
            <button
              v-for="(value, i) in slots" :key="i" class="guess-slot" :class="{ active: playing && cursor === i, filled: value !== null }"
              :disabled="!playing" :aria-label="`第 ${i + 1} 格，${value ?? '空格'}`" @click="tapSlot(i)"
            ><template v-if="value !== null">{{ value }}</template><span v-else-if="found[i] !== undefined" class="ghost">{{ found[i] }}</span></button>
            <button class="pill-button pill-green guess-button" :disabled="!playing || !full" @click="submit">猜！</button>
          </div>
          <div class="digit-pad" :class="{ marking }" :style="{ '--cols': level.digits.length > 6 ? 5 : 6 }">
            <button
              v-for="d in level.digits" :key="d" class="digit-key" :class="[marks[d], { used: slots.includes(d) }]"
              :disabled="!playing" :aria-label="`${d}${markText[marks[d]] || ''}`" @click="putDigit(d)"
            >{{ d }}</button>
          </div>
        </template>
      </div>
    </template>
    <template #title-actions>
      <button class="pill-button pill-blue" @click="lesson = true">A、B 教學</button>
    </template>
    <template #result-actions>
      <button class="pill-button pill-green" @click="showReview(true)">看線索</button>
    </template>
    <template #tip-actions>
      <button class="chip-button" aria-label="A、B 教學" @click="lesson = true"><GraduationCap :size="18" /> 教學</button>
      <button class="chip-button mark-button" :class="{ on: marking }" :aria-pressed="marking" :disabled="!playing" @click="marking = !marking"><Pencil :size="18" /> 記號</button>
      <button class="chip-button" :disabled="!playing" @click="eraseLast"><Delete :size="18" /> 刪除</button>
      <HintButton :count="hints" :disabled="!playing" @click="useHint" />
    </template>
  </GameShell>
  <Lesson v-if="lesson" @close="closeLesson" />
</template>

<style lang="scss" src="./style.scss"></style>
