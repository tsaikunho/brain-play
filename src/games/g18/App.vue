<script setup>
import { computed, onUnmounted, ref, shallowRef } from 'vue'
import { ChevronsDown, Moon, Rocket, Shield, Sun } from 'lucide-vue-next'
import GameShell from '../../shared/components/GameShell.vue'
import DailyButton from '../../shared/components/DailyButton.vue'
import HintButton from '../../shared/components/HintButton.vue'
import { useDaily } from '../../shared/daily'
import { useGame } from '../../shared/useGame'
import { useKeydown } from '../../shared/input'
import { play } from '../../shared/sound'
import { COLORS, CUES, hintText, makeRun, mistakeText, specs } from './commands'

const HINTS = 3
const SHIELDS = 5
const PENALTY = 3 // 每錯一次加幾秒
const GOOD_MISTAKES = 2 // 錯這麼多次以內，多得一顆星

const session = useGame('g18', {
  readyText: '口令會一直變，先看清楚再發射！',
  tip: '換口令時會停下來，看懂了再按「收到」！',
  deco: [{ icon: Rocket, color: 'red' }, { icon: Sun, color: 'yellow' }, { icon: Moon, color: 'purple' }, { icon: Shield, color: 'blue' }],
  help: [
    '看清楚上面的口令，點一下符合口令的目標，火箭就會發射。每一排最多只有一個是對的。',
    '目標會慢慢飄下來，在碰到底線之前打中它。',
    '普通和困難有時候整排都不能打，這時按「放行」。',
    '每打完一回合就會換口令。會先停下來，看懂了再按「收到」。',
    '打錯或漏掉會少一個護盾，並告訴你為什麼。一回合全對，可以補回一個護盾。',
    '打對會慢慢變快，打錯會變慢。電腦可以按數字鍵 1～4 發射，按向下鍵放行。',
  ],
  difficulties: [
    { id: 'easy', label: '簡單', description: '顏色、奇偶、大小', detail: '5 個口令' },
    { id: 'normal', label: '普通', description: '加入放行和比上一個', detail: '6 個口令' },
    { id: 'hard', label: '困難', description: '加入太陽月亮口令', detail: '7 個口令，要記數字' },
  ],
  timed: false,
  lowerIsBetter: true,
  onHelp: open => { paused = open },
})
const { difficulty, state, best, isBest, say, record, ready, begin, end } = session
const { isDaily, dailyBest, saveDaily, refreshDaily, dailyRandom } = useDaily('g18', difficulty)

const run = shallowRef([])
const round = ref(0) // 第幾個口令
const line = ref(0) // 這個口令的第幾排
const phase = ref('idle') // idle | card（看口令）| fall（飄下來）| hit（打中動畫）| miss（說明錯在哪裡）
const depth = ref(0) // 目標的位置，0 為最上面，1 為底線
const shot = ref(null) // 火箭飛向第幾個目標
const wrong = ref(null) // 打錯的目標；-1 為放行或漏掉
const shields = ref(SHIELDS)
const mistakes = ref(0)
const seconds = ref(0)
const hints = ref(HINTS)
const hinted = ref(false)
const clean = ref(true) // 這一回合還沒出錯
let paused = false
let pace = 1 // 越大飄得越慢，會跟著表現調整
let token = 0
let frame = 0
let missAt = 0

const spec = computed(() => specs[difficulty.value])
const command = computed(() => run.value[round.value])
const row = computed(() => command.value.rows[line.value])
const total = computed(() => run.value.length)
const canSkip = computed(() => spec.value.skips > 0)
const reveal = computed(() => phase.value === 'miss' || (phase.value === 'fall' && hinted.value))
// 困難只在第一排顯示「上一個」，之後要自己記
const memory = computed(() => {
  if (row.value.ref === null) return ''
  return command.value.hideRef && line.value > 0 && phase.value !== 'miss' ? '上一個：？' : `上一個：${row.value.ref}`
})
const score = computed(() => Math.round(seconds.value + mistakes.value * PENALTY))

const stats = computed(() => [
  { label: '口令', value: `${round.value + 1} / ${total.value}` },
  { label: '護盾', value: `${shields.value} / ${SHIELDS}`, accent: true },
  isDaily.value ? { label: '今日挑戰', value: dailyBest.value ? `${dailyBest.value} 秒` : '--' } : { label: '最快', value: best.value ? `${best.value} 秒` : '--' },
  { label: '用時', value: `${score.value} 秒` },
])
const progress = computed(() => (state.value === 'won' ? 100 : Math.round(((round.value * spec.value.rows + line.value) / (total.value * spec.value.rows)) * 100)))
const result = computed(() => {
  const won = state.value === 'won'
  return {
    title: won ? '任務成功！' : '護盾用完了！',
    text: won ? (isDaily.value ? '今日挑戰完成！明天會有新口令喔！' : '每個口令都聽清楚了！') : `撐到第 ${round.value + 1} 個口令，慢慢看清楚再發射！`,
    badge: isBest.value ? '最快紀錄！' : '',
    stars: won ? 1 + (mistakes.value <= GOOD_MISTAKES ? 1 : 0) + (hints.value === HINTS ? 1 : 0) : undefined,
    items: [{ label: '用時', value: `${score.value} 秒` }, { label: '出錯', value: `${mistakes.value} 次` }, { label: '提示', value: `${HINTS - hints.value} 次` }],
    again: isDaily.value ? '玩新口令' : '再玩一次',
  }
})

function setup(random = Math.random) {
  token += 1
  cancelAnimationFrame(frame)
  run.value = makeRun(difficulty.value, random)
  round.value = 0
  line.value = 0
  phase.value = 'idle'
  depth.value = 0.3
  shot.value = wrong.value = null
  shields.value = SHIELDS
  mistakes.value = seconds.value = 0
  hints.value = HINTS
  hinted.value = false
  paused = false
  pace = 1
}
function startGame() {
  isDaily.value = false
  setup()
  begin('cheer', '這是第一個口令，看懂了就按「收到」！')
  showCard()
}
function startDaily() {
  isDaily.value = true
  setup(dailyRandom())
  begin('cheer', '今日挑戰！看懂第一個口令，就按「收到」！')
  showCard()
}
function resetToReady() {
  isDaily.value = false
  refreshDaily()
  setup()
  ready()
}

function showCard() {
  phase.value = 'card'
  clean.value = true
}
function drop() {
  // 收起上一排的說明，避免和這一排混在一起
  if (hinted.value || wrong.value !== null) say('cheer', `下一排來了！口令是「${command.value.text}」。`)
  phase.value = 'fall'
  depth.value = 0
  shot.value = wrong.value = null
  hinted.value = false
  const mine = token
  let last = null
  const tick = clock => {
    if (mine !== token || phase.value !== 'fall') return
    const passed = last === null || paused ? 0 : Math.min(0.1, (clock - last) / 1000)
    last = clock
    // 看提示時停在原地，也不算時間
    if (!hinted.value) {
      seconds.value += passed
      depth.value += passed / (spec.value.fall * pace)
    }
    if (depth.value >= 1) {
      depth.value = 1
      answer(-1)
    } else frame = requestAnimationFrame(tick)
  }
  frame = requestAnimationFrame(tick)
}
// choice 為 -1 表示放行
async function answer(choice) {
  if (phase.value !== 'fall' || paused) return
  cancelAnimationFrame(frame)
  const right = choice === row.value.answer
  shot.value = choice < 0 ? null : choice
  if (!right) return fail(choice)

  phase.value = 'hit'
  pace = Math.max(0.6, pace * 0.96)
  play(choice < 0 ? 'tap' : 'good')
  await wait(420, next)
}
function fail(choice) {
  phase.value = 'miss'
  missAt = performance.now()
  wrong.value = choice
  shields.value -= 1
  mistakes.value += 1
  clean.value = false
  pace = Math.min(1.5, pace * 1.2)
  play('bad')
  const text = mistakeText(command.value, row.value, choice)
  if (!shields.value) wait(1500, () => end(false, text))
  say('think', text)
}
async function wait(ms, then) {
  const mine = token
  await new Promise(resolve => setTimeout(resolve, ms))
  if (mine === token) then()
}
function next() {
  if (line.value < spec.value.rows - 1) {
    line.value += 1
    return drop()
  }
  if (round.value === total.value - 1) {
    if (isDaily.value) saveDaily(score.value)
    record(score.value)
    return end(true, '所有口令都完成了！你的專注力真棒！')
  }
  const refill = clean.value && shields.value < SHIELDS
  if (refill) shields.value += 1
  say(clean.value ? 'jump' : 'cheer', clean.value ? `這回合全對！${refill ? '補回一個護盾！' : ''}注意，換口令了！` : '注意，換口令了！先忘掉剛剛的口令。')
  play('combo')
  round.value += 1
  line.value = 0
  shot.value = wrong.value = null
  showCard()
}
// 口令卡的「收到」與答錯後的「繼續」
function goOn() {
  if (phase.value === 'card') {
    play('tap')
    drop()
  } else if (phase.value === 'miss' && shields.value && performance.now() - missAt > 400) next()
}
function useHint() {
  if (phase.value !== 'fall' || hinted.value || hints.value <= 0) return
  hints.value -= 1
  hinted.value = true
  say('think', hintText(command.value, row.value))
}

useKeydown(event => {
  if (state.value !== 'playing' || paused || event.repeat) return
  const lane = Number(event.key) - 1
  if (lane >= 0 && lane < spec.value.lanes) answer(lane)
  else if (event.key === 'ArrowDown' && canSkip.value) answer(-1)
  else if ((event.key === 'Enter' || event.key === ' ') && ['card', 'miss'].includes(phase.value)) goOn()
  else return
  event.preventDefault()
})
const center = i => `${((i + 0.5) / spec.value.lanes) * 100}%`
onUnmounted(() => { token += 1; cancelAnimationFrame(frame) })
resetToReady()
</script>

<template>
  <GameShell :session="session" :stats="stats" :progress="progress" :result="result" :dirty="round + line > 0 || mistakes > 0" @start="startGame" @reset="resetToReady">
    <template #title-actions>
      <DailyButton v-if="state === 'ready'" :done="dailyBest === undefined ? '' : `${dailyBest} 秒`" @click="startDaily" />
    </template>

    <template #board>
      <div class="command-game">
        <div class="command-bar" :class="command.color && `paint-${command.color}`">
          <strong>{{ command.text }}</strong>
          <span v-if="memory" class="memory">{{ memory }}</span>
        </div>

        <div class="space-field" :class="`phase-${phase}`" :style="{ '--lanes': spec.lanes }">
          <div v-if="phase !== 'card'" class="target-row" :style="{ top: `${depth * 62}%` }">
            <span v-if="row.cue" class="cue" :class="row.cue" role="img" :aria-label="CUES[row.cue]"><Sun v-if="row.cue === 'sun'" :size="26" /><Moon v-else :size="26" /></span>
            <button
              v-for="(target, i) in row.targets"
              :key="`${round}-${line}-${i}`"
              class="target"
              :class="[`paint-${target.color}`, { boom: phase === 'hit' && shot === i, wrong: phase === 'miss' && wrong === i, right: reveal && row.answer === i, away: phase === 'hit' && shot !== i }]"
              :aria-label="`${COLORS[target.color]} ${target.number}`"
              :disabled="phase !== 'fall'"
              @click="answer(i)"
            ><span>{{ target.number }}</span></button>
          </div>

          <i class="ground-line"></i>
          <i v-if="shot !== null" class="beam" :style="{ left: center(shot), top: `calc(${depth * 62}% + 70px)` }"></i>
          <span class="ship" :style="{ left: shot === null ? '50%' : center(shot) }" aria-hidden="true"><Rocket :size="34" /></span>

          <div v-if="phase === 'card'" class="command-card" role="dialog" aria-label="新口令">
            <small>{{ round ? '換口令！' : '口令' }}</small>
            <h3>{{ command.text }}</h3>
            <p>{{ command.example }}</p>
            <p v-if="row.ref !== null" class="first-ref">一開始的「上一個」是 <b>{{ row.ref }}</b></p>
            <p v-if="command.hideRef">數字會藏起來，要自己記住！</p>
            <button class="pill-button pill-yellow" @click="goOn">收到！</button>
          </div>
          <button v-if="phase === 'miss' && shields" class="pill-button pill-yellow go-on" :class="{ high: depth > 0.4 }" @click="goOn">知道了，繼續</button>
        </div>

        <button v-if="canSkip" class="pill-button pill-blue skip-button" :class="{ glow: reveal && row.answer < 0 }" :disabled="phase !== 'fall'" @click="answer(-1)"><ChevronsDown :size="20" /> 都不能打，放行</button>
      </div>
    </template>

    <template #tip-actions>
      <HintButton :count="hints" :disabled="phase !== 'fall' || hinted" @click="useHint" />
    </template>
  </GameShell>
</template>

<style lang="scss" src="./style.scss"></style>
