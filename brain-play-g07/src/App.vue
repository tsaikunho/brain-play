<script setup>
import { computed, onUnmounted, ref } from 'vue'
import { Star, Coins, Bomb, Timer, Zap } from 'lucide-vue-next'
import GameShell from './components/GameShell.vue'
import { useTimer } from './timer'
import { readBest, saveBest, randInt } from './storage'
import { play } from './sound'

const game = {
  code: 'G07',
  title: '反應力大考驗',
  subtitle: '快速點擊出現的目標！',
  theme: 'orange',
  readyText: '和樂樂龍一起比比看誰的反應快！',
  tip: '金幣分數最高，看到炸彈千萬別點！',
  deco: [{ icon: Star, color: 'yellow' }, { icon: Zap, color: 'orange' }, { icon: Coins, color: 'green' }, { icon: Timer, color: 'blue' }],
  help: [
    '星星會從洞裡冒出來，在它躲回去之前點一下！',
    '星星 +10 分，金幣 +30 分；連續點中還有連擊加分。',
    '炸彈會扣 20 分，也會讓連擊歸零。',
    '時間結束時，分數達到目標就挑戰成功！',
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

const difficulty = ref('easy')
const level = computed(() => difficulties.find(d => d.id === difficulty.value))
const state = ref('ready')
const action = ref('peek')
const message = ref('準備好你的手指了嗎？')
const targets = ref([]) // { id, hole, kind, born, life, hit }
const score = ref(0)
const combo = ref(0)
const maxCombo = ref(0)
const hits = ref(0)
const pops = ref([]) // 分數飄字
const isBest = ref(false)
let loop = null
let nextSpawn = 0
let uid = 0
let lastTalk = 0

const timer = useTimer({ limit: 30, onTimeout: finish })
const bestKey = computed(() => `brain-play-g07-best-${difficulty.value}`)
const best = ref(readBest(bestKey.value))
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
  items: [{ label: '得分', value: score.value }, { label: '最高連擊', value: maxCombo.value }, { label: '最高分', value: best.value ?? score.value }],
}))

function say(a, text, force = false) {
  const now = Date.now()
  if (!force && now - lastTalk < 900) return
  lastTalk = now
  action.value = a
  message.value = text
}

function startGame() {
  clearInterval(loop)
  targets.value = []
  pops.value = []
  score.value = 0
  combo.value = 0
  maxCombo.value = 0
  hits.value = 0
  isBest.value = false
  timer.reset(level.value.time)
  timer.start()
  state.value = 'playing'
  nextSpawn = Date.now() + 500
  loop = setInterval(tick, 60)
  say('cheer', '開始！看到星星就快點！', true)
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
      say('think', '溜走了！下一個要更快喔！')
    }
    return false
  })
  const remaining = timer.remaining.value
  const speed = remaining <= 10 ? 0.8 : 1 // 最後 10 秒加速
  if (now >= nextSpawn) {
    const used = new Set(targets.value.map(t => t.hole))
    const free = [...Array(level.value.holes).keys()].filter(h => !used.has(h))
    if (free.length) {
      const r = Math.random()
      const kind = r < level.value.bomb ? 'bomb' : r < level.value.bomb + 0.14 ? 'coin' : 'star'
      const life = level.value.life * (kind === 'coin' ? 0.75 : 1) * speed
      targets.value.push({ id: uid++, hole: free[randInt(0, free.length - 1)], kind, born: now, life, hit: 0 })
    }
    nextSpawn = now + level.value.spawn * speed * (0.7 + Math.random() * 0.6)
  }
  if (remaining === 10 && message.value !== '最後 10 秒！衝刺！') say('jump', '最後 10 秒！衝刺！', true)
}

function whack(hole, event) {
  if (state.value !== 'playing' || !timer.running.value) return
  const target = targets.value.find(t => t.hole === hole && !t.hit)
  if (!target) {
    if (combo.value) { combo.value = 0; say('think', '那裡沒有東西喔！') }
    return
  }
  target.hit = Date.now()
  let points = kinds[target.kind].points
  if (target.kind === 'bomb') {
    combo.value = 0
    play('bad')
    say('think', '哎呀，是炸彈！小心看清楚再點！', true)
  } else {
    combo.value += 1
    hits.value += 1
    maxCombo.value = Math.max(maxCombo.value, combo.value)
    if (combo.value >= 3) points += Math.min(combo.value, 10)
    play(target.kind === 'coin' ? 'combo' : 'good')
    if (combo.value > 0 && combo.value % 5 === 0) say('jump', `連擊 x${combo.value}！太快了！`, true)
    else if (target.kind === 'coin') say('cheer', '金幣！+30 分！')
    else say('cheer', hits.value % 4 === 0 ? '好準！繼續保持！' : '點中了！')
  }
  score.value = Math.max(0, score.value + points)
  const pop = { id: uid++, hole, text: points > 0 ? `+${points}` : `${points}`, bad: points < 0 }
  pops.value.push(pop)
  setTimeout(() => { pops.value = pops.value.filter(p => p !== pop) }, 650)
}

function finish() {
  clearInterval(loop)
  targets.value = []
  isBest.value = saveBest(bestKey.value, score.value)
  best.value = readBest(bestKey.value)
  if (score.value >= level.value.goal) {
    state.value = 'won'
    play('win')
    say('celebrate', `時間到！${score.value} 分，挑戰成功！`, true)
  } else {
    state.value = 'lost'
    play('lose')
    say('comfort', `時間到！${score.value} 分，再練習一下一定可以！`, true)
  }
}

function resetToReady() {
  clearInterval(loop)
  timer.reset(level.value.time)
  targets.value = []
  pops.value = []
  score.value = 0
  combo.value = 0
  state.value = 'ready'
  best.value = readBest(bestKey.value)
  say('peek', '選好難度了嗎？我們一起開始吧！', true)
}
function onHelp(open) {
  if (state.value !== 'playing') return
  if (open) timer.stop()
  else { nextSpawn = Date.now() + 400; timer.start() }
}
const targetAt = hole => targets.value.find(t => t.hole === hole)
onUnmounted(() => clearInterval(loop))
resetToReady()
</script>

<template>
  <GameShell
    v-model:difficulty="difficulty"
    :game="game" :state="state" :action="action" :message="message" :difficulties="difficulties"
    :stats="stats" :progress="progress" :result="result" :dirty="hits > 0"
    :chip="combo >= 3 ? `連擊 x${combo}` : ''"
    @start="startGame" @reset="resetToReady" @help="onHelp"
  >
    <template #board>
      <div class="field" :style="{ '--cols': level.cols }">
        <button
          v-for="hole in level.holes" :key="hole" class="hole-cell" :aria-label="targetAt(hole - 1) ? '點擊目標' : '洞'"
          :disabled="state !== 'playing'" @pointerdown.prevent="whack(hole - 1, $event)"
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
