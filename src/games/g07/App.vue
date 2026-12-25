<script setup>
import { computed, onUnmounted, ref } from 'vue'
import { Star, Coins, Bomb, Timer, Zap } from 'lucide-vue-next'
import GameShell from '../../shared/components/GameShell.vue'
import { useDaily } from '../../shared/daily'
import { useGame } from '../../shared/useGame'
import { shuffle } from '../../shared/random'
import { play } from '../../shared/sound'

const info = {
  readyText: '和速速松鼠一起比比看誰的反應快！',
  tip: '金幣分數最高，看到炸彈千萬別點！',
  deco: [{ icon: Star, color: 'yellow' }, { icon: Zap, color: 'orange' }, { icon: Coins, color: 'green' }, { icon: Timer, color: 'blue' }],
  help: [
    '星星會從洞裡冒出來，在它躲回去之前點一下！',
    '星星 +10 分，金幣 +30 分；連續點中還有連擊加分。',
    '炸彈會扣 20 分，也會讓連擊歸零。',
    '時間結束時，分數達到目標就挑戰成功！',
    '分數超過目標四分之一得兩顆星，超過一半得三顆星。',
  ],
}

const difficulties = [
  { id: 'easy', label: '簡單', description: '9 個洞・慢速', detail: '30 秒・目標 200', holes: 9, cols: 3, time: 30, goal: 200, spawn: 900, life: 1500, bomb: 0 },
  { id: 'normal', label: '普通', description: '12 個洞・有炸彈', detail: '40 秒・目標 350', holes: 12, cols: 4, time: 40, goal: 350, spawn: 720, life: 1200, bomb: 0.15 },
  { id: 'hard', label: '困難', description: '16 個洞・快速', detail: '50 秒・目標 500', holes: 16, cols: 4, time: 50, goal: 500, spawn: 560, life: 950, bomb: 0.22 },
]
const kinds = {
  star: { icon: Star, points: 10, color: '#f5b52d' },
  coin: { icon: Coins, points: 30, color: '#e88a1c' },
  bomb: { icon: Bomb, points: -20, color: '#5a4a42' },
}

const session = useGame('g07', {
  ...info,
  difficulties,
  onTimeout: finish,
  onHelp: open => { nextSpawn = Date.now() + 400; pauseTimer(open) },
})
const { difficulty, level, state, message, timer, best, isBest, say, record, ready, begin, end, pauseTimer } = session
const daily = useDaily('g07', difficulty, { unit: '分', higherIsBetter: true })
const { random, saveDaily } = daily

const targets = ref([]) // { id, hole, kind, born, life, hit }
const score = ref(0)
const combo = ref(0)
const maxCombo = ref(0)
const hits = ref(0)
const pops = ref([]) // 分數飄字
let loop = null
let nextSpawn = 0
let uid = 0
let lastTalk = 0
let plan = null // 下一個目標：{ roll, holes, delay }；先決定好，每日挑戰的順序才會都相同

const stats = computed(() => [
  { label: '時間', value: timer.remaining.value },
  { label: '得分', value: score.value },
  { label: '連擊', value: `x${combo.value}` },
  { label: '目標', value: level.value.goal, accent: true },
])
const progress = computed(() => Math.min(100, Math.round((Math.max(0, score.value) / level.value.goal) * 100)))
const result = computed(() => ({
  title: state.value === 'won' ? (isBest.value ? '新紀錄！' : '反應超快！') : '差一點點！',
  text: state.value === 'won' ? `達成目標 ${level.value.goal} 分！` : `目標是 ${level.value.goal} 分，再快一點點就成功了！`,
  stars: state.value === 'won' ? (score.value >= level.value.goal * 1.5 ? 3 : score.value >= level.value.goal * 1.25 ? 2 : 1) : undefined,
  items: [{ label: '得分', value: score.value }, { label: '最高連擊', value: maxCombo.value }, { label: '最高分', value: best.value ?? score.value }],
}))

// 對話太密集時略過，force 為一定要說的話
function chat(action, text, force = false) {
  const now = Date.now()
  if (!force && now - lastTalk < 900) return
  lastTalk = now
  say(action, text)
}

function planNext() {
  plan = { roll: random(), holes: shuffle([...Array(level.value.holes).keys()], random), delay: 0.7 + random() * 0.6 }
}

function startGame() {
  clearInterval(loop)
  targets.value = []
  pops.value = []
  score.value = 0
  combo.value = 0
  maxCombo.value = 0
  hits.value = 0
  begin('cheer', '開始！看到星星就快點！')
  planNext()
  lastTalk = Date.now()
  nextSpawn = lastTalk + 500
  loop = setInterval(tick, 60)
}

function tick() {
  if (!timer.running.value) return
  const now = Date.now()
  // 沒點到就躲回去，連擊歸零
  targets.value = targets.value.filter(t => {
    if (t.hit) return now - t.hit < 260
    if (now - t.born < t.life) return true
    if (t.kind !== 'bomb' && combo.value) {
      combo.value = 0
      chat('think', '溜走了！下一個要更快喔！')
    }
    return false
  })
  const remaining = timer.remaining.value
  const speed = remaining <= 10 ? 0.8 : 1 // 最後 10 秒加速
  if (now >= nextSpawn) {
    const used = new Set(targets.value.map(t => t.hole))
    const hole = plan.holes.find(h => !used.has(h))
    if (hole !== undefined) {
      const r = plan.roll
      const kind = r < level.value.bomb ? 'bomb' : r < level.value.bomb + 0.14 ? 'coin' : 'star'
      const life = level.value.life * (kind === 'coin' ? 0.75 : 1) * speed
      targets.value.push({ id: uid++, hole, kind, born: now, life, hit: 0 })
    }
    nextSpawn = now + level.value.spawn * speed * plan.delay
    if (hole !== undefined) planNext()
  }
  if (remaining === 10 && message.value !== '最後 10 秒！衝刺！') chat('jump', '最後 10 秒！衝刺！', true)
}

function whack(hole) {
  if (state.value !== 'playing' || !timer.running.value) return
  const target = targets.value.find(t => t.hole === hole && !t.hit)
  if (!target) {
    if (combo.value) { combo.value = 0; chat('think', '那裡沒有東西喔！') }
    return
  }
  target.hit = Date.now()
  let points = kinds[target.kind].points
  if (target.kind === 'bomb') {
    combo.value = 0
    play('bad')
    chat('think', '哎呀，是炸彈！小心看清楚再點！', true)
  } else {
    combo.value += 1
    hits.value += 1
    maxCombo.value = Math.max(maxCombo.value, combo.value)
    if (combo.value >= 3) points += Math.min(combo.value, 10)
    play(target.kind === 'coin' ? 'combo' : 'good')
    if (combo.value > 0 && combo.value % 5 === 0) chat('jump', `連擊 x${combo.value}！太快了！`, true)
    else if (target.kind === 'coin') chat('cheer', '金幣！+30 分！')
    else chat('cheer', hits.value % 4 === 0 ? '好準！繼續保持！' : '點中了！')
  }
  score.value = Math.max(0, score.value + points)
  const pop = { id: uid++, hole, text: points > 0 ? `+${points}` : `${points}`, bad: points < 0 }
  pops.value.push(pop)
  setTimeout(() => { pops.value = pops.value.filter(p => p !== pop) }, 650)
}

function finish() {
  clearInterval(loop)
  targets.value = []
  record(score.value)
  if (score.value >= level.value.goal) {
    if (daily.isDaily.value) saveDaily(score.value)
    end(true, `時間到！${score.value} 分，挑戰成功！`)
  } else end(false, `時間到！${score.value} 分，再練習一下一定可以！`)
}

function resetToReady() {
  clearInterval(loop)
  targets.value = []
  pops.value = []
  score.value = 0
  combo.value = 0
  ready()
}
const targetAt = hole => targets.value.find(t => t.hole === hole)
onUnmounted(() => clearInterval(loop))
resetToReady()
</script>

<template>
  <GameShell
    :session="session" :daily="daily" :stats="stats" :progress="progress" :result="result" :dirty="hits > 0"
    :chip="combo >= 3 ? `連擊 x${combo}` : ''"
    @start="startGame" @reset="resetToReady"
  >
    <template #board>
      <div class="field" :style="{ '--cols': level.cols }">
        <button
          v-for="hole in level.holes" :key="hole" class="hole-cell" :aria-label="targetAt(hole - 1) ? '點擊目標' : '洞'"
          :disabled="state !== 'playing'" @pointerdown.prevent="whack(hole - 1)"
        >
          <span class="hole"></span>
          <Transition name="pop">
            <span
              v-if="targetAt(hole - 1)" :key="targetAt(hole - 1).id" class="target"
              :class="[`target-${targetAt(hole - 1).kind}`, { hit: targetAt(hole - 1).hit }]"
            >
              <component :is="kinds[targetAt(hole - 1).kind].icon" :stroke-width="2.4" />
            </span>
          </Transition>
          <span class="hole-front"></span>
          <span v-for="p in pops.filter(p => p.hole === hole - 1)" :key="p.id" class="score-pop" :class="{ bad: p.bad }">{{ p.text }}</span>
        </button>
      </div>
    </template>
    <template #tip-actions>
      <span class="best-chip">最高 {{ best ?? 0 }}</span>
    </template>
  </GameShell>
</template>

<style lang="scss" src="./style.scss"></style>
