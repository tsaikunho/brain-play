<script setup>
import { computed, onUnmounted, ref, shallowRef } from 'vue'
import { ChevronLeft, ChevronRight, CircleDot, Crosshair, Hash, Rocket, Split, Undo2 } from 'lucide-vue-next'
import GameShell from '../../shared/components/GameShell.vue'
import DailyButton from '../../shared/components/DailyButton.vue'
import HintButton from '../../shared/components/HintButton.vue'
import { useDaily } from '../../shared/daily'
import { useGame } from '../../shared/useGame'
import { useKeydown } from '../../shared/input'
import { play } from '../../shared/sound'
import { ANGLES, BALLS, bricksLeft, findHint, HEIGHT, isMirror, makeLevel, nextNumber, shoot, specs, WIDTH } from './bricks'

const HINTS = 3
const GOOD_BALLS = 12 // 三關合計用這麼多球以內，多得一顆星

const session = useGame('g16', {
  readyText: '每關只有三顆球，先想好角度再發射！',
  tip: '球落在哪裡，下一球就從哪裡發射！',
  deco: [{ icon: CircleDot, color: 'red' }, { icon: Crosshair, color: 'blue' }, { icon: Split, color: 'purple' }, { icon: Hash, color: 'green' }],
  help: [
    '在棋盤上拖曳，或按左右箭頭瞄準，再按「發射」。虛線會告訴你球一開始怎麼飛。',
    '用三顆球把磚塊全部打掉就過關，一共三關。球落下的地方，就是下一球的發射點。',
    '寫著「2」的厚磚要打兩次；分裂磚會多變出一顆球。',
    '鏡子打不破，球會在裡面轉彎，不用打掉。',
    '數字磚要照 1、2、3 的順序打，順序不對只會彈開。',
    '打不完沒關係，按「收回」可以拿回上一顆球重新瞄準。用的球越少越厲害！',
  ],
  difficulties: [
    { id: 'easy', label: '簡單', description: '厚磚和分裂磚', detail: '看得到 3 次反彈', bounces: 3 },
    { id: 'normal', label: '普通', description: '加入鏡子和數字', detail: '看得到 2 次反彈', bounces: 2 },
    { id: 'hard', label: '困難', description: '全部混在一起', detail: '看得到 1 次反彈', bounces: 1 },
  ],
  timed: false,
  lowerIsBetter: true,
})
const { difficulty, level: setting, state, best, isBest, say, record, ready, begin, end } = session
const { isDaily, dailyBest, saveDaily, refreshDaily, dailyRandom } = useDaily('g16', difficulty)

const puzzle = shallowRef(null)
const index = ref(0)
const history = shallowRef([]) // 每一球發射前的局面，最後一個是現在
const aim = ref(0) // ANGLES 的編號
const fired = ref(0) // 三關合計發射的球數
const hints = ref(HINTS)
const hint = shallowRef(null)
const grid = shallowRef([]) // 畫面上的磚塊，飛行中會跟著變
const balls = shallowRef([]) // 飛行中的球
const pops = shallowRef([]) // 剛打掉的磚塊
const flying = ref(false)
const waiting = ref(false) // 換關中
const field = ref(null)
let random = Math.random
let token = 0
let frame = 0

const now = computed(() => history.value.at(-1))
const used = computed(() => history.value.length - 1)
const canAim = computed(() => state.value === 'playing' && !flying.value && !waiting.value)
const canFire = computed(() => canAim.value && used.value < BALLS)
const angle = computed(() => ANGLES[aim.value])
const total = computed(() => specs[difficulty.value].length)
const toPoints = path => path.map(point => `${point.x},${point.y}`).join(' ')
const preview = computed(() => canFire.value || state.value === 'ready' ? shoot(now.value, angle.value, { maxBounces: setting.value.bounces }).paths.map(toPoints) : [])
const hintLine = computed(() => hint.value?.angle && canFire.value ? toPoints(shoot(now.value, hint.value.angle, { maxBounces: 1 }).paths[0]) : '')

const stats = computed(() => [
  { label: '關卡', value: `${index.value + 1} / ${total.value}` },
  { label: '剩下磚塊', value: bricksLeft(grid.value) },
  isDaily.value ? { label: '今日挑戰', value: dailyBest.value ?? '--' } : { label: '最少球數', value: best.value ?? '--' },
  { label: '用了幾球', value: fired.value, accent: true },
])
const progress = computed(() => Math.round(((index.value + 1 - bricksLeft(grid.value) / bricksLeft(puzzle.value.grid)) / total.value) * 100))
const result = computed(() => ({
  title: '全部清完了！',
  text: isDaily.value ? '今日挑戰完成！明天會有新關卡喔！' : '角度算得真準，三關都過了！',
  badge: isBest.value ? '最少球數紀錄！' : '',
  stars: 1 + (fired.value <= GOOD_BALLS ? 1 : 0) + (hints.value === HINTS ? 1 : 0),
  items: [{ label: '用了', value: `${fired.value} 球` }, { label: '提示', value: `${HINTS - hints.value} 次` }],
  again: isDaily.value ? '玩新關卡' : '再玩一次',
}))

function restore(list) {
  history.value = list
  grid.value = now.value.grid
  hint.value = null
}
// 每一關開始前才出題
function openLevel(number) {
  index.value = number
  puzzle.value = makeLevel(specs[difficulty.value][number], random)
  aim.value = ANGLES.indexOf(120)
  pops.value = []
  waiting.value = false
  restore([{ grid: puzzle.value.grid, launch: puzzle.value.launch }])
}
function setup(source = Math.random) {
  token += 1
  cancelAnimationFrame(frame)
  random = source
  flying.value = false
  balls.value = []
  fired.value = 0
  hints.value = HINTS
  openLevel(0)
}
// 介紹這一關新出現的磚塊
function introduce() {
  const has = test => puzzle.value.grid.some(brick => brick && test(brick))
  const before = specs[difficulty.value].slice(0, index.value).flatMap(spec => spec.special)
  if (has(brick => brick[0] === 'n') && !before.includes('n')) return '數字磚要照 1、2、3 的順序打，順序不對只會彈開喔！'
  if (has(isMirror) && !before.includes('m')) return '斜斜的是鏡子，打不破，但是球會在裡面轉彎！'
  if (has(brick => brick === 's') && !before.includes('s')) return '打到分裂磚，會多變出一顆球！'
  if (has(brick => brick === 'b2') && !before.includes('b2')) return '寫著 2 的厚磚，要打兩次才會破！'
  return index.value ? '新的一關！先看看虛線會碰到哪裡。' : '拖曳瞄準，用三顆球把磚塊全部打掉吧！'
}
function startGame() {
  isDaily.value = false
  setup()
  begin('cheer', introduce())
}
function startDaily() {
  isDaily.value = true
  setup(dailyRandom())
  begin('cheer', `今日挑戰！${introduce()}`)
}
function resetToReady() {
  isDaily.value = false
  refreshDaily()
  setup()
  ready()
}

function turn(change) {
  if (canFire.value) aim.value = Math.min(ANGLES.length - 1, Math.max(0, aim.value + change))
}
// 拖曳瞄準：取最接近手指方向的角度
function onAim(event) {
  if (!canFire.value || (event.type === 'pointermove' && !event.buttons)) return
  const box = field.value.getBoundingClientRect()
  const x = ((event.clientX - box.left) / box.width) * WIDTH - (now.value.launch + 0.5)
  const y = HEIGHT - ((event.clientY - box.top) / box.height) * (HEIGHT + 0.8)
  const wanted = (Math.atan2(Math.max(y, 0.01), x) * 180) / Math.PI
  aim.value = ANGLES.reduce((near, item, i) => (Math.abs(item - wanted) < Math.abs(ANGLES[near] - wanted) ? i : near), 0)
}

function fire() {
  if (!canFire.value) return
  const mine = token
  const shot = shoot(now.value, angle.value)
  flying.value = true
  hint.value = null
  fired.value += 1
  play('tap')
  say('cheer', '發射！')
  let time = 0
  let last = null
  let next = 0
  const end = Math.max(...shot.paths.map(path => path.at(-1).time))
  const place = path => {
    if (time < path[0].time || time > path.at(-1).time) return null
    const i = path.findIndex(point => point.time >= time)
    if (i <= 0) return path[0]
    const [a, b] = [path[i - 1], path[i]]
    const part = (time - a.time) / (b.time - a.time || 1)
    return { x: a.x + (b.x - a.x) * part, y: a.y + (b.y - a.y) * part }
  }
  const tick = clock => {
    if (mine !== token) return
    // 飛得越久，速度越快，不用等太久
    if (last !== null) time += Math.min(0.05, (clock - last) / 1000) * (11 + time * 0.25)
    last = clock
    while (next < shot.hits.length && shot.hits[next].time <= time) {
      const { cell, brick, wrong } = shot.hits[next++]
      if (!wrong) {
        const shown = [...grid.value]
        shown[cell] = brick
        grid.value = shown
        if (!brick) pops.value = [...pops.value.slice(-8), { cell, id: `${fired.value}-${next}` }]
      }
      play(wrong ? 200 : 480 + Math.min(next, 12) * 40, 0.07)
    }
    balls.value = shot.paths.map(place).filter(Boolean)
    if (time < end) frame = requestAnimationFrame(tick)
    else land(shot)
  }
  frame = requestAnimationFrame(tick)
}
function land(shot) {
  flying.value = false
  balls.value = []
  const blocked = shot.hits.some(hit => hit.wrong)
  restore([...history.value, { grid: shot.grid, launch: shot.launch }])
  const left = bricksLeft(shot.grid)
  if (!left) return clear()
  if (used.value >= BALLS) {
    play('bad')
    return say('think', `球用完了，還剩 ${left} 塊！按「收回」拿回上一球，換個角度試試。`)
  }
  if (blocked) say('think', `數字磚的順序不對喔！現在要先打 ${nextNumber(shot.grid)}。`)
  else if (shot.lost) say('think', '球飛太久，累倒了！換下一球吧。')
  else if (!shot.broken) say('think', '這一球沒有打掉磚塊，可以按「收回」重來。')
  else say(shot.broken >= 4 ? 'jump' : 'cheer', `打掉 ${shot.broken} 塊！還剩 ${left} 塊、${BALLS - used.value} 顆球。`)
}
async function clear() {
  if (index.value === total.value - 1) {
    if (isDaily.value) saveDaily(fired.value)
    record(fired.value)
    return end(true, '三關都清完了！你是反彈大師！')
  }
  const mine = token
  waiting.value = true
  play('good')
  say('jump', '清空了！下一關準備！')
  await new Promise(resolve => setTimeout(resolve, 1000))
  if (mine !== token) return
  openLevel(index.value + 1)
  say('cheer', introduce())
}
function undo() {
  if (!canAim.value || !used.value) return
  const back = (hint.value?.back || 0) - 1
  restore(history.value.slice(0, -1))
  pops.value = []
  play('tap')
  hint.value = back > 0 ? { angle: null, back } : null
  say('think', back > 0 ? `再收回 ${back} 顆球。` : '收回來了，換個角度想想看。')
}
function useHint() {
  if (!canAim.value || hints.value <= 0) return
  hints.value -= 1
  hint.value = findHint(puzzle.value, history.value)
  say('think', hint.value.text)
}

useKeydown(event => {
  if (!canAim.value) return
  if (event.key === 'ArrowLeft') turn(-1)
  else if (event.key === 'ArrowRight') turn(1)
  else if (event.key === ' ' || event.key === 'ArrowUp') { if (!event.repeat) fire() }
  else if (event.key === 'Backspace') undo()
  else return
  event.preventDefault()
})
const colOf = cell => cell % WIDTH
const rowOf = cell => Math.floor(cell / WIDTH)
const boardLabel = computed(() => `磚塊棋盤，還剩 ${bricksLeft(grid.value)} 塊，從第 ${now.value.launch + 1} 欄發射，角度 ${angle.value} 度`)
onUnmounted(() => { token += 1; cancelAnimationFrame(frame) })
resetToReady()
</script>

<template>
  <GameShell :session="session" :stats="stats" :progress="progress" :result="result" :dirty="fired > 0" @start="startGame" @reset="resetToReady">
    <template #title-actions>
      <DailyButton v-if="state === 'ready'" :done="dailyBest === undefined ? '' : `${dailyBest} 球`" @click="startDaily" />
    </template>

    <template #board>
      <div class="brick-game">
        <svg ref="field" class="brick-field" :viewBox="`0 0 ${WIDTH} ${HEIGHT + 0.8}`" role="img" :aria-label="boardLabel" @pointerdown="onAim" @pointermove="onAim">
          <rect class="ground" x="0" :y="HEIGHT" :width="WIDTH" height="0.8" />
          <polyline v-if="hintLine" class="hint-line" :points="hintLine" />
          <polyline v-for="(points, i) in preview" :key="`p${i}`" class="aim-line" :points="points" />
          <g v-for="(brick, cell) in grid" :key="cell" :transform="`translate(${colOf(cell)} ${rowOf(cell)})`">
            <template v-if="isMirror(brick)">
              <rect class="mirror-back" x="0.04" y="0.04" width="0.92" height="0.92" rx="0.14" />
              <line class="mirror" :x1="brick === '/' ? 0 : 1" y1="1" :x2="brick === '/' ? 1 : 0" y2="0" />
            </template>
            <template v-else-if="brick">
              <rect class="brick" :class="[brick[0] === 'n' ? 'number' : brick, `row-${rowOf(cell) % 3}`]" x="0.03" y="0.03" width="0.94" height="0.94" rx="0.16" />
              <text v-if="brick === 'b2'" x="0.5" y="0.7">2</text>
              <text v-else-if="brick[0] === 'n'" x="0.5" y="0.7">{{ brick.slice(1) }}</text>
              <g v-else-if="brick === 's'" class="split-mark"><path d="M.5 .78V.52L.28 .3M.5 .52L.72 .3" /><circle cx="0.27" cy="0.28" r="0.1" /><circle cx="0.73" cy="0.28" r="0.1" /></g>
            </template>
          </g>
          <circle v-for="pop in pops" :key="pop.id" class="pop" :cx="colOf(pop.cell) + 0.5" :cy="rowOf(pop.cell) + 0.5" r="0.5" />
          <g v-if="!flying" class="launcher" :transform="`translate(${now.launch + 0.5} ${HEIGHT})`">
            <path v-if="used < BALLS" d="M0-.75L.17-.42H-.17Z" :transform="`rotate(${90 - angle})`" />
            <circle r="0.2" />
          </g>
          <circle v-for="(ball, i) in balls" :key="`b${i}`" class="ball" :cx="ball.x" :cy="ball.y" r="0.17" />
          <g class="spare"><circle v-for="n in BALLS" :key="n" :class="{ gone: n > BALLS - used - (flying ? 1 : 0) }" :cx="WIDTH - 0.3 - (BALLS - n) * 0.42" :cy="HEIGHT + 0.5" r="0.14" /></g>
        </svg>

        <div class="aim-row">
          <button class="aim-button" aria-label="往左瞄準" :disabled="!canFire || aim === 0" @click="turn(-1)"><ChevronLeft /></button>
          <button class="pill-button pill-yellow fire-button" :class="{ target: hint?.angle === angle }" :disabled="!canFire" @click="fire"><Rocket :size="20" /> 發射</button>
          <button class="aim-button" aria-label="往右瞄準" :disabled="!canFire || aim === ANGLES.length - 1" @click="turn(1)"><ChevronRight /></button>
        </div>
      </div>
    </template>

    <template #tip-actions>
      <button class="chip-button" :class="{ 'undo-target': hint?.back || (canAim && used >= BALLS) }" :disabled="!canAim || !used" @click="undo"><Undo2 :size="18" /> 收回</button>
      <HintButton :count="hints" :disabled="!canAim" @click="useHint" />
    </template>
  </GameShell>
</template>

<style lang="scss" src="./style.scss"></style>
