<script setup>
import { computed, onUnmounted, ref, shallowRef } from 'vue'
import { Brain, Eye, Keyboard, Puzzle } from 'lucide-vue-next'
import GameShell from '../../shared/components/GameShell.vue'
import DailyButton from '../../shared/components/DailyButton.vue'
import HintButton from '../../shared/components/HintButton.vue'
import { useDaily } from '../../shared/daily'
import { useGame } from '../../shared/useGame'
import { useKeydown } from '../../shared/input'
import { play } from '../../shared/sound'
import { fingers, layouts, makeRun, SPACE, specs } from './words'

const HINTS = 3
const GOOD_ACCURACY = 90
const LONG_PAUSE = 5000 // 停太久（例如離開座位）最多只算這麼久
const LANG_KEY = 'brain-play-g20-lang'

const readLang = () => {
  try { return localStorage.getItem(LANG_KEY) === 'zh' ? 'zh' : 'en' } catch { return 'en' }
}
const lang = ref(readLang())

const session = useGame('g20', {
  readyText: '選英文或注音，手指準備好就出發！',
  tip: '不用急，先打對，速度自然會變快！',
  deco: [{ icon: Keyboard, color: 'blue' }, { icon: Eye, color: 'green' }, { icon: Puzzle, color: 'orange' }, { icon: Brain, color: 'purple' }],
  help: [
    '先選「英文」或「注音」，再用電腦鍵盤打字；手機和平板可以點畫面上的鍵盤。',
    '照著打：看到什麼就打什麼。',
    '補缺字：有些字不見了，看圖想一想，把整個詞打出來。',
    '記住再打：先記住整個詞，一開始打字，字就會藏起來。',
    '打注音時，每個字都要打聲調，一聲按空白鍵。',
    '打錯不會輸，同一個地方錯兩次就會告訴你答案。鍵盤的顏色代表用哪一根手指。',
  ],
  difficulties: [
    { id: 'easy', label: '簡單', description: '短短的詞', detail: '會指出下一個鍵' },
    { id: 'normal', label: '普通', description: '中等長度', detail: '加入記住再打' },
    { id: 'hard', label: '困難', description: '長長的詞', detail: '缺更多、記更多' },
  ],
  timed: false,
  bestSuffix: () => `-${lang.value}`,
  onHelp: open => { paused = open; lastKey = 0 },
})
const { difficulty, state, best, isBest, say, record, ready, begin, end } = session
const { isDaily, dailyBest, saveDaily, refreshDaily, dailyRandom } = useDaily('g20', computed(() => `${lang.value}-${difficulty.value}`))

const run = shallowRef([])
const index = ref(0)
const place = ref(0) // 打到第幾個鍵
const misses = ref(0) // 目前這個鍵錯了幾次
const helped = ref(false) // 目前這個鍵用了提示
const errors = ref(0)
const correct = ref(0)
const hints = ref(HINTS)
const elapsed = ref(0) // 打字花的毫秒，不含看題目的時間
const intervals = ref(0) // 有計時的按鍵數
const done = ref(false) // 這一題打完了，準備換題
const wrongCode = ref('') // 剛剛按錯的鍵
let lastKey = 0
let paused = false
let token = 0

const item = computed(() => run.value[index.value])
const target = computed(() => item.value.keys[place.value])
const total = computed(() => run.value.length)
const rows = computed(() => layouts[lang.value])
const kinds = {
  copy: { icon: Eye, label: '照著打', text: '看到什麼就打什麼！' },
  blank: { icon: Puzzle, label: '補缺字', text: '有字不見了！看圖想一想，把整個詞打出來。' },
  recall: { icon: Brain, label: '記住再打', text: '先記住它，一開始打字就會藏起來喔！' },
}
const revealed = computed(() => helped.value || misses.value >= 2)
// 第 i 個鍵現在看不看得到
function visible(i) {
  if (i < place.value || (i === place.value && revealed.value)) return true
  if (item.value.kind === 'recall') return place.value === 0 && misses.value === 0
  return !item.value.blanks.includes(i)
}
// 要不要在鍵盤上指出下一個鍵；看不到的字不會先洩漏答案
const pointed = computed(() => state.value === 'playing' && !done.value && (revealed.value || (specs[difficulty.value].guide && visible(place.value))) ? target.value.code : '')
const groups = computed(() => {
  const list = []
  item.value.keys.forEach((key, i) => { (list[key.group] ||= []).push({ ...key, i }) })
  return list
})
const speed = computed(() => (elapsed.value ? Math.round((intervals.value / elapsed.value) * 60000) : 0)) // 每分鐘按鍵數
const accuracy = computed(() => (correct.value ? Math.floor((correct.value / (correct.value + errors.value)) * 100) : 100))
const dailyScore = computed(() => Math.round(elapsed.value / 1000) + errors.value) // 錯一次加 1 秒

const stats = computed(() => [
  { label: '題目', value: `${index.value + 1} / ${total.value}` },
  { label: '正確率', value: `${accuracy.value}%` },
  isDaily.value ? { label: '今日挑戰', value: dailyBest.value === undefined ? '--' : `${dailyBest.value} 秒` } : { label: '最快速度', value: best.value ?? '--' },
  { label: '每分鐘鍵數', value: speed.value || '--', accent: true },
])
const progress = computed(() => Math.round(((index.value + (item.value.keys.length ? place.value / item.value.keys.length : 0)) / total.value) * 100))
const result = computed(() => ({
  title: '探險成功！',
  text: isDaily.value ? `今日挑戰 ${dailyScore.value} 秒！明天會有新題目喔！` : `${total.value} 個詞都打完了！`,
  badge: isBest.value ? '最快速度紀錄！' : '',
  stars: 1 + (accuracy.value >= GOOD_ACCURACY ? 1 : 0) + (hints.value === HINTS ? 1 : 0),
  items: [{ label: '每分鐘', value: `${speed.value} 鍵` }, { label: '正確率', value: `${accuracy.value}%` }, { label: '提示', value: `${HINTS - hints.value} 次` }],
  again: isDaily.value ? '玩新題目' : '再玩一次',
}))

function openItem(number) {
  index.value = number
  place.value = misses.value = 0
  helped.value = done.value = false
  wrongCode.value = ''
  lastKey = 0
}
function setup(random = Math.random) {
  token += 1
  run.value = makeRun(lang.value, difficulty.value, random)
  errors.value = correct.value = elapsed.value = intervals.value = 0
  hints.value = HINTS
  paused = false
  openItem(0)
}
function startGame() {
  isDaily.value = false
  setup()
  begin('cheer', kinds[item.value.kind].text)
}
function startDaily() {
  isDaily.value = true
  setup(dailyRandom())
  begin('cheer', `今日挑戰！${kinds[item.value.kind].text}`)
}
function resetToReady() {
  isDaily.value = false
  refreshDaily()
  setup()
  ready()
}
function setLang(value) {
  lang.value = value
  try { localStorage.setItem(LANG_KEY, value) } catch { /* 無法儲存時只影響下次的預設 */ }
  resetToReady()
}

function press(code) {
  if (state.value !== 'playing' || done.value || paused) return
  const now = performance.now()
  if (lastKey) elapsed.value += Math.min(LONG_PAUSE, now - lastKey)
  lastKey = now
  if (code !== target.value.code) return miss(code)

  if (place.value) intervals.value += 1 // 每題的第一個鍵不計時，讓玩家慢慢看題目
  correct.value += 1
  misses.value = 0
  helped.value = false
  wrongCode.value = ''
  play(520 + Math.min(place.value, 10) * 35, 0.06)
  if (place.value < item.value.keys.length - 1) place.value += 1
  else finish()
}
function miss(code) {
  errors.value += 1
  misses.value += 1
  wrongCode.value = code
  play('bad')
  if (misses.value === 2) say('think', tellKey())
  else if (misses.value === 1) say('think', code === SPACE || target.value.code === SPACE ? '注意聲調喔！一聲要按空白鍵。' : '差一點！看看手指有沒有放對位置。')
}
const tellKey = () => `是「${target.value.label}」，用${fingers[target.value.code].name}按。`
async function finish() {
  const mine = token
  place.value += 1
  done.value = true
  play('good')
  await new Promise(resolve => setTimeout(resolve, 750))
  if (mine !== token) return
  if (index.value === total.value - 1) {
    place.value = item.value.keys.length
    if (isDaily.value) saveDaily(dailyScore.value)
    record(speed.value)
    return end(true, `每分鐘 ${speed.value} 鍵，正確率 ${accuracy.value}%！`)
  }
  const before = item.value.kind
  openItem(index.value + 1)
  const now = kinds[item.value.kind]
  say(before === item.value.kind ? 'cheer' : 'jump', before === item.value.kind ? now.text : `換題型了！${now.text}`)
}
function useHint() {
  if (state.value !== 'playing' || done.value || revealed.value || hints.value <= 0) return
  hints.value -= 1
  helped.value = true
  say('think', tellKey())
}

const known = computed(() => new Set([...rows.value.flat().map(([code]) => code), SPACE]))
useKeydown(event => {
  if (state.value !== 'playing' || paused || event.ctrlKey || event.metaKey || event.altKey || !known.value.has(event.code)) return
  event.preventDefault()
  if (!event.repeat) press(event.code)
})
const wordLabel = computed(() => item.value.keys.map((key, i) => (visible(i) ? key.label : '缺字')).join(' '))
onUnmounted(() => { token += 1 })
resetToReady()
</script>

<template>
  <GameShell :session="session" :stats="stats" :progress="progress" :result="result" :dirty="index + place > 0 || errors > 0" @start="startGame" @reset="resetToReady">
    <template #title-actions>
      <div v-if="state === 'ready'" class="lang-switch" role="group" aria-label="打字語言">
        <button :class="{ active: lang === 'en' }" :aria-pressed="lang === 'en'" @click="setLang('en')">ABC 英文</button>
        <button :class="{ active: lang === 'zh' }" :aria-pressed="lang === 'zh'" @click="setLang('zh')">ㄅㄆㄇ 注音</button>
      </div>
      <DailyButton v-if="state === 'ready'" :done="dailyBest === undefined ? '' : `${dailyBest} 秒`" @click="startDaily" />
    </template>

    <template #board>
      <div class="typing-game">
        <div class="word-card" :class="{ done }">
          <span class="kind" :class="`kind-${item.kind}`"><component :is="kinds[item.kind].icon" :size="16" /> {{ kinds[item.kind].label }}</span>
          <span class="picture" aria-hidden="true">{{ item.picture }}</span>
          <strong class="note">{{ item.note }}</strong>
          <p class="word" :class="`word-${lang}`" :aria-label="wordLabel">
            <span v-for="(group, g) in groups" :key="`${index}-${g}`" class="group">
              <span
                v-for="key in group"
                :key="key.i"
                class="letter"
                :class="{ typed: key.i < place, now: key.i === place && !done, wide: key.code === SPACE, shake: key.i === place && misses > 0 }"
              ><i v-if="visible(key.i)">{{ key.label }}</i><i v-else class="missing">?</i></span>
            </span>
          </p>
        </div>

        <div class="keyboard" :class="`keyboard-${lang}`">
          <div v-for="(line, r) in rows" :key="r" class="key-row">
            <button
              v-for="[code, label] in line"
              :key="code"
              class="key"
              :class="[`finger-${fingers[code].index}`, { pointed: pointed === code, wrong: wrongCode === code }]"
              tabindex="-1"
              @click="press(code)"
            >{{ label }}</button>
          </div>
          <div v-if="lang === 'zh'" class="key-row">
            <button class="key space" :class="[`finger-8`, { pointed: pointed === SPACE, wrong: wrongCode === SPACE }]" tabindex="-1" @click="press(SPACE)">空白鍵（一聲）</button>
          </div>
        </div>
        <p class="finger-tip">{{ pointed ? `用${fingers[pointed].name}按` : '眼睛看上面，手指慢慢找！' }}</p>
      </div>
    </template>

    <template #tip-actions>
      <HintButton :count="hints" :disabled="state !== 'playing' || done || revealed" @click="useHint" />
    </template>
  </GameShell>
</template>

<style lang="scss" src="./style.scss"></style>
