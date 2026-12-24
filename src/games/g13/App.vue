<script setup>
import { computed, onUnmounted, ref, shallowRef } from 'vue'
import { ArrowUp, Bell, Gem, Ghost, Hand, Footprints } from 'lucide-vue-next'
import GameShell from '../../shared/components/GameShell.vue'
import ArrowPad from '../../shared/components/ArrowPad.vue'
import DailyButton from '../../shared/components/DailyButton.vue'
import HintButton from '../../shared/components/HintButton.vue'
import { useDaily } from '../../shared/daily'
import { useGame } from '../../shared/useGame'
import { useDirections, useKeydown } from '../../shared/input'
import { getMascot } from '../../shared/mascot'
import { play } from '../../shared/sound'
import { advance, beginState, DOWN, findHint, FREEZE, gemsLeft, ghostInfo, intents, LEFT, makeRound, rewindTo, RIGHT, STAY, step, UP } from './ghosts'

const HEARTS = 3
const HINTS = 3
const directions = { up: UP, right: RIGHT, down: DOWN, left: LEFT }
const { images: hero, name: heroName } = getMascot('dada-elephant')

const session = useGame('g13', {
  readyText: '你走一步，鬼才走一步。先想好再走！',
  tip: '紅格是鬼的下一步，點鬼的名字看個性！',
  deco: [{ icon: Ghost, color: 'purple' }, { icon: Gem, color: 'blue' }, { icon: Bell, color: 'yellow' }, { icon: Footprints, color: 'green' }],
  help: [
    '用方向鍵、滑動，或點旁邊的格子走路，拿完所有寶石就過關，一共三關。',
    '你不動，鬼也不會動，可以慢慢想。也可以按「停一步」讓鬼先走。',
    '鬼身上的箭頭是牠的下一步，紅色格子就是牠會到的地方，不要走進去，也不要和牠面對面交換位置。',
    '每種鬼都有自己的個性，會固定照著做。',
    `拿到鈴鐺，所有的鬼會停 ${FREEZE} 步，這時候可以從牠們身邊穿過去。`,
    '被抓到會少一顆愛心，時間會倒轉幾步，讓你再想一次。',
  ],
  difficulties: [
    { id: 'easy', label: '簡單', description: '1～2 隻鬼', detail: '3 關' },
    { id: 'normal', label: '普通', description: '學學鬼加入', detail: '3 關' },
    { id: 'hard', label: '困難', description: '最多 4 隻鬼', detail: '3 關' },
  ],
  timed: false,
  lowerIsBetter: true,
})
const { difficulty, state, best, isBest, say, record, ready, begin, end } = session
const { isDaily, dailyBest, saveDaily, refreshDaily, dailyRandom } = useDaily('g13', difficulty)

const levels = shallowRef([])
const index = ref(0)
const history = shallowRef([]) // 這一關走過的局面，被抓到時用來倒轉
const steps = ref(0)
const hearts = ref(HEARTS)
const hints = ref(HINTS)
const hint = shallowRef([]) // 提示要走的格子
const busy = ref(false) // 被抓到、換關的動畫中
const caughtBy = ref(-1)
let token = 0

const level = computed(() => levels.value[index.value])
const now = computed(() => history.value.at(-1))
const plan = computed(() => intents(level.value, now.value))
const canPlay = computed(() => state.value === 'playing' && !busy.value)
const targets = computed(() => now.value.frozen > 0 || caughtBy.value >= 0 ? [] : now.value.ghosts.map((at, i) => step(level.value, at, plan.value[i])))

const stats = computed(() => [
  { label: '關卡', value: `${index.value + 1} / ${levels.value.length}` },
  { label: '愛心', value: '♥'.repeat(hearts.value) || '0' },
  isDaily.value ? { label: '今日挑戰', value: dailyBest.value ?? '--' } : { label: '最少步數', value: best.value ?? '--' },
  { label: '步數', value: steps.value, accent: true },
])
const progress = computed(() => {
  const all = levels.value.map(item => item.gems.length)
  const done = all.slice(0, index.value).reduce((sum, count) => sum + count, 0) + all[index.value] - gemsLeft(level.value, now.value)
  return Math.round((done / all.reduce((sum, count) => sum + count, 0)) * 100)
})
const result = computed(() => state.value === 'won'
  ? {
      title: '全部拿到了！', text: isDaily.value ? '今日挑戰完成！明天會有新迷宮喔！' : '你把鬼的個性都看穿了！', badge: isBest.value ? '最少步數紀錄！' : '',
      stars: 1 + (hearts.value === HEARTS ? 1 : 0) + (hints.value === HINTS ? 1 : 0),
      items: [{ label: '步數', value: steps.value }, { label: '愛心', value: hearts.value }, { label: '提示', value: `${HINTS - hints.value} 次` }],
      again: isDaily.value ? '玩新迷宮' : '再玩一次',
    }
  : { title: '再試一次！', text: '愛心用完了，走之前先看看紅色格子喔！', items: [{ label: '關卡', value: `${index.value + 1} / ${levels.value.length}` }, { label: '步數', value: steps.value }] })

function openLevel(number) {
  index.value = number
  history.value = [beginState(level.value)]
  hint.value = []
  caughtBy.value = -1
  busy.value = false
}
function setup(random) {
  token += 1
  levels.value = makeRound(difficulty.value, random)
  steps.value = 0
  hearts.value = HEARTS
  hints.value = HINTS
  openLevel(0)
}
const describe = type => `${ghostInfo[type].name}：${ghostInfo[type].rule}`
// 每關開始時介紹這一局第一次出現的鬼
function introduce() {
  const known = levels.value.slice(0, index.value).flatMap(item => item.ghosts.map(ghost => ghost.type))
  const fresh = level.value.ghosts.map(ghost => ghost.type).filter(type => !known.includes(type))
  return fresh.length ? describe(fresh.at(-1)) : '鬼變多了，走之前先看清楚箭頭喔！'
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

const pause = ms => new Promise(resolve => setTimeout(resolve, ms))
async function walk(dir) {
  if (!canPlay.value) return
  const before = now.value
  const next = advance(level.value, before, dir)
  if (!next) return say('think', '那邊是牆壁，走不過去喔！')
  const hadHint = hint.value.length > 0
  const mine = token
  hint.value = []
  steps.value += 1
  history.value = [...history.value, next]
  if (next.caught >= 0) return beCaught(next.caught, mine)
  if (!next.gems) return clear(mine)
  if (next.bells !== before.bells) {
    play('combo')
    say('jump', `鈴鈴鈴！鬼要停 ${FREEZE} 步，快趁現在！`)
  } else if (next.gems !== before.gems) {
    play('good')
    say('cheer', `拿到寶石了！還剩 ${gemsLeft(level.value, next)} 顆。`)
  } else {
    play('tap')
    if (before.frozen === 1) say('think', '鬼又開始動了，小心！')
    else if (hadHint) say('think', '接下來呢？先看看鬼的箭頭。')
  }
}
async function beCaught(ghost, mine) {
  busy.value = true
  caughtBy.value = ghost
  hearts.value -= 1
  const { name } = ghostInfo[level.value.ghosts[ghost].type]
  if (hearts.value <= 0) return end(false, `被${name}抓到，愛心用完了。沒關係，再來一次！`)
  play('bad')
  const last = history.value.length - 2 // 被抓到之前的局面
  const target = rewindTo(level.value, history.value.slice(0, -1))
  say('think', `被${name}抓到了！時間倒轉${last > target ? ` ${last - target} 步` : ''}，再想一次。`)
  await pause(1100)
  if (mine !== token) return
  history.value = history.value.slice(0, target + 1)
  caughtBy.value = -1
  busy.value = false
}
async function clear(mine) {
  if (index.value === levels.value.length - 1) {
    if (isDaily.value) saveDaily(steps.value)
    record(steps.value)
    return end(true, '三關的寶石都拿到了！你真會動腦筋！')
  }
  busy.value = true
  play('good')
  say('jump', '這一關的寶石都拿到了！')
  await pause(1000)
  if (mine !== token) return
  openLevel(index.value + 1)
  say('cheer', introduce())
}

// 點旁邊的格子走過去，點自己就停一步
function onCell(cell) {
  const { player } = now.value
  if (cell === player) return walk(STAY)
  const dir = [UP, RIGHT, DOWN, LEFT].find(item => cell === player + [-level.value.n, 1, level.value.n, -1][item] && (item % 2 === 0 || Math.floor(cell / level.value.n) === Math.floor(player / level.value.n)))
  if (dir !== undefined) walk(dir)
}
function useHint() {
  if (!canPlay.value || hints.value <= 0) return
  hints.value -= 1
  const { path, text } = findHint(level.value, now.value)
  let at = now.value.player
  hint.value = path.map(dir => (at = step(level.value, at, dir)))
  say('think', text)
}

const { swipeStart, swipeEnd } = useDirections(name => walk(directions[name]), () => canPlay.value)
useKeydown(event => {
  if (event.key !== ' ' || !canPlay.value) return
  event.preventDefault()
  if (!event.repeat) walk(STAY)
})

const place = cell => ({ left: `${((cell % level.value.n) / level.value.n) * 100}%`, top: `${(Math.floor(cell / level.value.n) / level.value.n) * 100}%` })
// 幾隻鬼疊在同一格時錯開一點
const crowd = i => now.value.ghosts.slice(0, i).filter(at => at === now.value.ghosts[i]).length
const cellClass = cell => ({
  'wall-right': !level.value.open[cell][RIGHT],
  'wall-down': !level.value.open[cell][DOWN],
  danger: targets.value.includes(cell),
  target: hint.value.includes(cell),
})
function cellLabel(cell) {
  const { n, gems, bells } = level.value
  const things = [
    now.value.player === cell && '你',
    ...now.value.ghosts.map((at, i) => at === cell && ghostInfo[level.value.ghosts[i].type].name),
    now.value.gems & (1 << gems.indexOf(cell)) && gems.includes(cell) && '寶石',
    now.value.bells & (1 << bells.indexOf(cell)) && bells.includes(cell) && '鈴鐺',
    targets.value.includes(cell) && '鬼下一步會到',
  ].filter(Boolean)
  return `第 ${Math.floor(cell / n) + 1} 橫排第 ${(cell % n) + 1} 格${things.length ? `，${things.join('、')}` : ''}`
}
onUnmounted(() => { token += 1 })
resetToReady()
</script>

<template>
  <GameShell :session="session" :stats="stats" :progress="progress" :result="result" :dirty="steps > 0" @start="startGame" @reset="resetToReady">
    <template #title-actions>
      <DailyButton v-if="state === 'ready'" :done="dailyBest === undefined ? '' : `${dailyBest} 步`" @click="startDaily" />
    </template>

    <template #board>
      <div class="ghost-game">
        <div class="ghost-list">
          <button v-for="ghost in level.ghosts" :key="ghost.type" :class="`ghost-${ghost.type}`" @click="say('think', describe(ghost.type))"><i></i>{{ ghostInfo[ghost.type].name }}</button>
          <span v-if="now.frozen" class="frozen-note"><Bell :size="15" /> 鬼停 {{ now.frozen }} 步</span>
        </div>
        <div :key="index" class="ghost-board" :class="{ frozen: now.frozen > 0 }" :style="{ '--n': level.n }" @touchstart.passive="swipeStart" @touchend.passive="swipeEnd">
          <button v-for="(_, cell) in level.open" :key="cell" class="ghost-cell" :class="cellClass(cell)" :disabled="!canPlay" :aria-label="cellLabel(cell)" tabindex="-1" @click="onCell(cell)"></button>
          <template v-for="(cell, i) in level.gems" :key="`gem${i}`"><span v-if="now.gems & (1 << i)" class="item gem" :style="place(cell)"><Gem fill="currentColor" /></span></template>
          <template v-for="(cell, i) in level.bells" :key="`bell${i}`"><span v-if="now.bells & (1 << i)" class="item bell" :style="place(cell)"><Bell fill="currentColor" /></span></template>
          <span class="walker hero-piece" :class="{ oops: caughtBy >= 0 }" :style="place(now.player)"><img :src="hero.wave.src" :alt="heroName" /></span>
          <span v-for="(ghost, i) in level.ghosts" :key="ghost.type" class="walker" :class="[`ghost-${ghost.type}`, { catcher: caughtBy === i }]" :style="{ ...place(now.ghosts[i]), '--crowd': crowd(i) }">
            <svg viewBox="0 0 40 40" role="img" :aria-label="ghostInfo[ghost.type].name">
              <path d="M5 37V19a15 15 0 0 1 30 0v18l-5-4-5 4-5-4-5 4-5-4z" fill="var(--ghost)" />
              <circle cx="14" cy="15" r="4" fill="#fff" /><circle cx="26" cy="15" r="4" fill="#fff" />
              <circle cx="14.6" cy="15.5" r="2" fill="#33231a" /><circle cx="26.6" cy="15.5" r="2" fill="#33231a" />
              <text x="20" y="31.5" text-anchor="middle" font-size="12" fill="#fff">{{ ghostInfo[ghost.type].name[0] }}</text>
            </svg>
            <b v-if="plan[i] !== STAY && caughtBy < 0" class="intent" :style="{ '--turn': `${plan[i] * 90}deg` }"><ArrowUp :stroke-width="4" /></b>
          </span>
        </div>
      </div>
    </template>

    <template #tip-actions>
      <button class="chip-button" :disabled="!canPlay" @click="walk(STAY)"><Hand :size="18" /> 停一步</button>
      <HintButton :count="hints" :disabled="!canPlay" @click="useHint" />
    </template>
    <template #controls>
      <ArrowPad :disabled="!canPlay" hint="方向鍵走路，空白鍵停一步" @move="name => walk(directions[name])" />
    </template>
  </GameShell>
</template>

<style lang="scss" src="./style.scss"></style>
