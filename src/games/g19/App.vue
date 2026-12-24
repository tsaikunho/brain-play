<script setup>
import { computed, onUnmounted, ref } from 'vue'
import { ArrowLeft, ArrowRight, ArrowUp, ChevronLeft, ChevronRight, Delete, Hourglass, Play, Repeat2 } from 'lucide-vue-next'
import GameShell from '../../shared/components/GameShell.vue'
import DailyButton from '../../shared/components/DailyButton.vue'
import HintButton from '../../shared/components/HintButton.vue'
import { useDaily } from '../../shared/daily'
import { useGame } from '../../shared/useGame'
import { useKeydown } from '../../shared/input'
import { play } from '../../shared/sound'
import { explainFail, findHint, makeRound, MAX_STEPS, names, run, WIDTH } from './river'

const HINTS = 3
const GOOD_RUNS = 5 // 三關合計執行這麼多次以內，多得一顆星
const STEP = 480 // 每一步的毫秒數
const PEEK = 8 // 時間鈕最多可以往後看幾步
const icons = { jump: ArrowUp, wait: Hourglass, left: ArrowLeft, right: ArrowRight, repeat: Repeat2 }

const session = useGame('g19', {
  readyText: '青蛙會照著你排的指令走，先想好再出發！',
  tip: '按「看時間」的箭頭，可以先看車子和木頭會移到哪裡！',
  deco: [{ icon: ArrowUp, color: 'green' }, { icon: Hourglass, color: 'yellow' }, { icon: Repeat2, color: 'purple' }, { icon: Play, color: 'blue' }],
  help: [
    '先把指令排進格子裡，再按「執行」，青蛙就會從左到右照著做。',
    '青蛙每做一個指令，車子和木頭也會同時移動一次。旁邊的箭頭和數字，代表往哪邊、每次移動幾格。',
    '馬路上不能碰到車子；河裡一定要踩在木頭上，待在木頭上會跟著漂。',
    '「重複」會把它前面的指令整個再做一遍。例如「跳、等、重複」就是「跳、等、跳、等」。',
    '失敗了沒關係！點一下排好的格子，就能只改那一步。過完三關就成功。',
  ],
  difficulties: [
    { id: 'easy', label: '簡單', description: '跳和等', detail: '3 關' },
    { id: 'normal', label: '普通', description: '加入重複', detail: '3 關' },
    { id: 'hard', label: '困難', description: '左右對準荷葉', detail: '3 關' },
  ],
  timed: false,
  lowerIsBetter: true,
})
const { difficulty, state, best, isBest, say, record, ready, begin, end } = session
const { isDaily, dailyBest, saveDaily, refreshDaily, dailyRandom } = useDaily('g19', difficulty)

const levels = ref([])
const index = ref(0)
const program = ref([])
const selected = ref(null) // 正要更換的格子
const runs = ref(0)
const hints = ref(HINTS)
const hint = ref(null)
const failed = ref(null) // 上次失敗的格子
const clock = ref(0) // 車子和木頭目前顯示在第幾步
const frog = ref(null) // { row, col, fail }
const active = ref(null) // 執行中的 { slot, source }
const running = ref(false)
let token = 0 // 離開或重新開始時，讓還在播放的動畫作廢

const level = computed(() => levels.value[index.value])
const rows = computed(() => level.value.lanes.length + 2)
const canEdit = computed(() => state.value === 'playing' && !running.value)
const isFull = computed(() => program.value.length >= level.value.slots && selected.value === null)

const stats = computed(() => [
  { label: '關卡', value: `${index.value + 1} / ${levels.value.length}` },
  isDaily.value ? { label: '今日挑戰', value: dailyBest.value ?? '--' } : { label: '最少次數', value: best.value ?? '--' },
  { label: '執行次數', value: runs.value, accent: true },
])
const progress = computed(() => state.value === 'won' ? 100 : Math.round((index.value / levels.value.length) * 100))
const result = computed(() => ({
  title: '過河成功！',
  text: isDaily.value ? '今日挑戰完成！明天會有新題目喔！' : '三關都通過了，你是小小程式設計師！',
  badge: isBest.value ? '最少次數紀錄！' : '',
  stars: 1 + (runs.value <= GOOD_RUNS ? 1 : 0) + (hints.value === HINTS ? 1 : 0),
  items: [{ label: '執行', value: `${runs.value} 次` }, { label: '提示', value: `${HINTS - hints.value} 次` }],
  again: isDaily.value ? '玩新題目' : '再玩一次',
}))

function toStart() {
  running.value = false
  active.value = null
  clock.value = 0
  frog.value = { row: 0, col: level.value.start }
}
function openLevel(number) {
  index.value = number
  program.value = []
  selected.value = null
  hint.value = null
  failed.value = null
  toStart()
}
function setup(random) {
  token += 1
  levels.value = makeRound(difficulty.value, random)
  runs.value = 0
  hints.value = HINTS
  openLevel(0)
}
function startGame() {
  isDaily.value = false
  setup()
  begin('cheer', '看看車子往哪邊開，再排出過河的指令吧！')
}
function startDaily() {
  isDaily.value = true
  setup(dailyRandom())
  begin('cheer', '這是今日挑戰，今天每個人的題目都一樣喔！')
}
function resetToReady() {
  isDaily.value = false
  refreshDaily()
  setup()
  ready()
}

function edited() {
  hint.value = null
  failed.value = null
  play('tap')
}
function add(command) {
  if (!canEdit.value || !level.value.commands.includes(command)) return
  const slot = selected.value ?? program.value.length
  if (command === 'repeat' && slot === 0) return say('think', '「重複」前面要先有指令，才知道要重複什麼喔！')
  if (slot >= level.value.slots) return say('think', '格子滿了！點一下格子，就能換成別的指令。')
  program.value[slot] = command
  selected.value = null
  edited()
}
function remove() {
  if (!canEdit.value || !program.value.length) return
  program.value.splice(selected.value ?? -1, 1)
  // 「重複」不能變成第一個
  while (program.value[0] === 'repeat') program.value.shift()
  selected.value = null
  edited()
}
function select(slot) {
  if (!canEdit.value || slot >= program.value.length) return
  selected.value = selected.value === slot ? null : slot
}
function peek(change) {
  if (canEdit.value) clock.value = Math.min(PEEK, Math.max(0, clock.value + change))
}

const pause = ms => new Promise(resolve => setTimeout(resolve, ms))
async function execute() {
  if (!canEdit.value || !program.value.length) return
  const mine = ++token
  const { frames, fail } = run(level.value, program.value)
  const wasMoved = clock.value > 0
  selected.value = null
  hint.value = null
  failed.value = null
  toStart()
  running.value = true
  runs.value += 1
  say('cheer', '出發！')
  await pause(wasMoved ? STEP : 150)
  for (const frame of frames) {
    if (mine !== token) return
    active.value = frame
    clock.value = frame.time
    frog.value = frame
    play(frame.move === 'wait' ? 330 : 520, 0.08)
    await pause(STEP)
  }
  if (mine !== token) return
  if (fail) {
    const last = frames.at(-1)
    play('bad')
    failed.value = fail === 'unfinished' ? null : last.slot
    say('think', explainFail(fail, last))
    await pause(1100)
    if (mine === token) toStart()
    return
  }
  if (index.value === levels.value.length - 1) {
    running.value = false
    if (isDaily.value) saveDaily(runs.value)
    record(runs.value)
    return end(true, '三關都過了！你的指令排得真棒！')
  }
  play('good')
  say('jump', '過河了！下一關會再難一點喔！')
  await pause(1100)
  if (mine !== token) return
  openLevel(index.value + 1)
  say('cheer', `第 ${index.value + 1} 關！最多可以用 ${level.value.slots} 個指令。`)
}

function useHint() {
  if (!canEdit.value || hints.value <= 0) return
  const next = findHint(level.value, program.value)
  if (next.command) hints.value -= 1 // 已經排對時不扣提示
  selected.value = next.command && next.slot < program.value.length ? next.slot : null
  hint.value = next
  failed.value = null
  say('think', next.text)
}

// 每條路重複畫出足夠的車子或木頭，移動時只要平移整條
function copies(lane) {
  const far = Math.ceil((lane.speed * MAX_STEPS) / WIDTH) + 1
  const from = lane.dir > 0 ? -far : -1
  return Array.from({ length: far + 1 }, (_, i) => from + i)
    .flatMap(turn => lane.items.map((item, i) => ({ key: `${turn}-${i}`, len: item.len, color: i, x: item.x + turn * WIDTH })))
}
const field = computed(() => level.value.lanes.map((lane, i) => ({ ...lane, row: i + 1, pieces: copies(lane) })).reverse())
const percent = cells => `${(cells / WIDTH) * 100}%`
const laneLabel = lane => lane.speed ? `第 ${lane.row} 條，${lane.kind === 'road' ? '馬路' : '河'}，每步往${lane.dir > 0 ? '右' : '左'} ${lane.speed} 格` : `第 ${lane.row} 條，草地`

const keys = { ArrowUp: 'jump', ArrowDown: 'wait', ArrowLeft: 'left', ArrowRight: 'right', r: 'repeat', R: 'repeat' }
useKeydown(event => {
  if (!canEdit.value || event.ctrlKey || event.metaKey || event.altKey) return
  if (event.key === 'Backspace') remove()
  else if (keys[event.key]) add(keys[event.key])
  else return
  event.preventDefault()
})
onUnmounted(() => { token += 1 })
resetToReady()
</script>

<template>
  <GameShell :session="session" :stats="stats" :progress="progress" :result="result" :dirty="runs > 0 || program.length > 0" @start="startGame" @reset="resetToReady">
    <template #title-actions>
      <DailyButton v-if="state === 'ready'" :done="dailyBest === undefined ? '' : `${dailyBest} 次`" @click="startDaily" />
    </template>

    <template #board>
      <div class="frog-game">
        <div :key="index" class="river-field" :style="{ '--rows': rows, '--step': `${STEP}ms` }">
          <div class="lane-signs">
            <span></span>
            <span v-for="lane in field" :key="lane.row" role="img" :aria-label="laneLabel(lane)">
              <template v-if="lane.speed"><ArrowRight v-if="lane.dir > 0" /><ArrowLeft v-else /><b>{{ lane.speed }}</b></template>
            </span>
            <span></span>
          </div>
          <div class="lanes">
            <div class="lane bank goal"><i v-for="col in WIDTH" :key="col" :class="{ pad: level.goals.includes(col - 1) }"></i></div>
            <div v-for="lane in field" :key="lane.row" class="lane" :class="lane.kind">
              <div class="lane-strip" :style="{ transform: `translateX(${percent(lane.dir * lane.speed * clock)})` }">
                <span v-for="piece in lane.pieces" :key="piece.key" class="piece" :class="[lane.kind === 'road' ? 'car' : 'log', `paint-${(lane.row + piece.color) % 4}`, { back: lane.dir < 0 }]" :style="{ left: percent(piece.x), width: percent(piece.len) }"><i></i></span>
              </div>
            </div>
            <div class="lane bank"></div>
            <div class="frog" :class="{ [`oops-${frog.fail}`]: frog.fail, waiting: clock > 0 && !running }" :style="{ left: percent(frog.col), bottom: `${(frog.row / rows) * 100}%` }">
              <svg viewBox="0 0 40 40" role="img" aria-label="青蛙">
                <g fill="#4f9a35"><ellipse cx="8" cy="30" rx="6" ry="4" /><ellipse cx="32" cy="30" rx="6" ry="4" /></g>
                <ellipse cx="20" cy="23" rx="14" ry="12" fill="#74c24a" />
                <circle cx="12" cy="11" r="6" fill="#74c24a" /><circle cx="28" cy="11" r="6" fill="#74c24a" />
                <circle cx="12" cy="10.5" r="3.6" fill="#fff" /><circle cx="28" cy="10.5" r="3.6" fill="#fff" />
                <circle cx="12.5" cy="10" r="1.9" fill="#3b2a1e" /><circle cx="27.5" cy="10" r="1.9" fill="#3b2a1e" />
                <path d="M13 23q7 7 14 0" fill="none" stroke="#3b2a1e" stroke-width="2" stroke-linecap="round" />
                <circle cx="10.5" cy="22" r="2.2" fill="#f7a8a0" /><circle cx="29.5" cy="22" r="2.2" fill="#f7a8a0" />
              </svg>
            </div>
          </div>
        </div>

        <div class="time-row">
          <span>看時間</span>
          <button aria-label="時間往回一步" :disabled="!canEdit || clock === 0" @click="peek(-1)"><ChevronLeft :size="20" /></button>
          <b aria-live="polite">{{ clock === 0 ? '出發前' : `第 ${clock} 步` }}</b>
          <button aria-label="時間往後一步" :disabled="!canEdit || clock >= PEEK" @click="peek(1)"><ChevronRight :size="20" /></button>
        </div>

        <div class="program" aria-label="指令格">
          <button
            v-for="(_, slot) in level.slots" :key="slot" class="slot"
            :class="[program[slot] && `cmd-${program[slot]}`, { empty: !program[slot], selected: selected === slot, failed: failed === slot, active: active?.slot === slot, echo: active && active.slot !== slot && active.source === slot, target: hint?.command && hint.slot === slot }]"
            :disabled="!canEdit || !program[slot]" :aria-label="`第 ${slot + 1} 個指令：${names[program[slot]] || '空的'}`" :aria-pressed="selected === slot"
            @click="select(slot)"
          >
            <template v-if="program[slot]"><component :is="icons[program[slot]]" /><small>{{ names[program[slot]] }}</small></template>
            <template v-else>{{ slot + 1 }}</template>
          </button>
        </div>

        <div class="command-row">
          <button v-for="command in level.commands" :key="command" class="command" :class="[`cmd-${command}`, { target: hint?.command === command }]" :disabled="!canEdit || isFull" @click="add(command)">
            <component :is="icons[command]" /><small>{{ names[command] }}</small>
          </button>
          <button class="command erase" :disabled="!canEdit || !program.length" @click="remove"><Delete /><small>刪除</small></button>
        </div>
      </div>
    </template>

    <template #tip-actions>
      <HintButton :count="hints" :disabled="!canEdit" @click="useHint" />
      <button class="chip-button run-button" :disabled="!canEdit || !program.length" @click="execute"><Play :size="18" fill="currentColor" /> 執行</button>
    </template>
  </GameShell>
</template>

<style lang="scss" src="./style.scss"></style>
