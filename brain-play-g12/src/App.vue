<script setup>
import { computed, onUnmounted, ref } from 'vue'
import { Star, Heart, Moon, Sun, Cloud, Music, Lightbulb, Eye, RotateCcw } from 'lucide-vue-next'
import GameShell from './components/GameShell.vue'
import { readBest, saveBest, randInt } from './storage'
import { play, soundOn } from './sound'

const game = {
  code: 'G12',
  title: '彩燈記憶王',
  subtitle: '記住彩燈亮起的順序！',
  theme: 'teal',
  readyText: '和咪咪貓一起考考記憶力吧！',
  tip: '可以一邊看一邊小聲念出圖案，比較好記！',
  deco: [{ icon: Star, color: 'yellow' }, { icon: Heart, color: 'pink' }, { icon: Music, color: 'purple' }, { icon: Lightbulb, color: 'orange' }],
  help: [
    '彩燈會依序亮起，請仔細看好順序。',
    '輪到你的時候，照著同樣的順序點彩燈。',
    '每過一回合，順序就會多一個彩燈。',
    '完成目標回合數就過關；點錯會用掉一次機會。',
  ],
}

const difficulties = [
  { id: 'easy', label: '簡單', description: '4 個彩燈・慢速', detail: '完成 6 回合', pads: 4, goal: 6, speed: 700, lives: 3 },
  { id: 'normal', label: '普通', description: '4 個彩燈・中速', detail: '完成 9 回合', pads: 4, goal: 9, speed: 520, lives: 2 },
  { id: 'hard', label: '困難', description: '6 個彩燈・快速', detail: '完成 12 回合', pads: 6, goal: 12, speed: 420, lives: 2 },
]
const PADS = [
  { icon: Star, color: '#f5b32c', name: '星星', tone: 523 },
  { icon: Heart, color: '#ec6f9a', name: '愛心', tone: 587 },
  { icon: Moon, color: '#7c66b3', name: '月亮', tone: 659 },
  { icon: Cloud, color: '#4a9be0', name: '雲朵', tone: 784 },
  { icon: Sun, color: '#f08a3c', name: '太陽', tone: 880 },
  { icon: Music, color: '#3fae8f', name: '音符', tone: 988 },
]

const difficulty = ref('easy')
const level = computed(() => difficulties.find(d => d.id === difficulty.value))
const pads = computed(() => PADS.slice(0, level.value.pads))
const state = ref('ready')
const phase = ref('idle') // show | input | idle
const action = ref('peek')
const message = ref('一起來玩彩燈記憶吧！')
const sequence = ref([])
const step = ref(0)
const lit = ref(-1)
const wrongPad = ref(-1)
const lives = ref(3)
const score = ref(0)
const isBest = ref(false)
let timers = []

const round = computed(() => sequence.value.length)
// 已完成的回合數
const cleared = computed(() => state.value === 'won' ? level.value.goal : Math.max(0, round.value - 1))
const bestKey = computed(() => `brain-play-g12-best-${difficulty.value}`)
const best = ref(readBest(bestKey.value))
const stats = computed(() => [
  { label: '回合', value: `${round.value}/${level.value.goal}` },
  { label: '機會', value: '♥'.repeat(lives.value) || '0' },
  { label: '分數', value: score.value },
  { label: '最長', value: best.value ?? 0, accent: true },
])
const progress = computed(() => Math.round((cleared.value / level.value.goal) * 100))
const result = computed(() => state.value === 'won'
  ? { title: '記憶王就是你！', text: `連續記住 ${level.value.goal} 個彩燈！`, badge: isBest.value ? '新紀錄！' : '', stars: lives.value >= level.value.lives ? 3 : lives.value >= 2 ? 2 : 1,
      items: [{ label: '回合', value: level.value.goal }, { label: '分數', value: score.value }] }
  : { title: '再試一次！', text: `這次記住了 ${cleared.value} 個彩燈。`, items: [{ label: '完成回合', value: cleared.value }, { label: '分數', value: score.value }] })

function say(a, text) { action.value = a; message.value = text }
function later(fn, ms) { timers.push(setTimeout(fn, ms)) }
function clearTimers() { timers.forEach(clearTimeout); timers = [] }

function flash(index, ms) {
  lit.value = index
  if (soundOn.value) play(PADS[index].tone, ms / 1000)
  later(() => { if (lit.value === index) lit.value = -1 }, ms)
}

function showSequence() {
  phase.value = 'show'
  step.value = 0
  say('think', `仔細看！這回合有 ${round.value} 個彩燈。`)
  const gap = level.value.speed
  sequence.value.forEach((pad, i) => later(() => flash(pad, gap * 0.7), 600 + i * gap))
  later(() => {
    phase.value = 'input'
    say('cheer', '換你了！照順序點彩燈吧！')
  }, 600 + sequence.value.length * gap)
}

function nextRound() {
  sequence.value = [...sequence.value, randInt(0, level.value.pads - 1)]
  showSequence()
}

function startGame() {
  clearTimers()
  sequence.value = []
  lives.value = level.value.lives
  score.value = 0
  lit.value = -1
  isBest.value = false
  state.value = 'playing'
  nextRound()
}

function press(index) {
  if (state.value !== 'playing' || phase.value !== 'input') return
  flash(index, 220)
  if (sequence.value[step.value] !== index) {
    lives.value -= 1
    wrongPad.value = index
    later(() => { wrongPad.value = -1 }, 500)
    play('bad')
    if (lives.value <= 0) return lose()
    phase.value = 'idle'
    say('think', `順序不對喔，是「${PADS[sequence.value[step.value]].name}」。再看一次！`)
    later(showSequence, 1200)
    return
  }
  step.value += 1
  score.value += 10
  if (step.value < sequence.value.length) return
  // 完成一回合
  score.value += round.value * 5
  phase.value = 'idle'
  if (round.value >= level.value.goal) return win()
  play('good')
  if (round.value % 3 === 0) say('jump', `完成第 ${round.value} 回合！記憶力超好！`)
  else say('cheer', '全部正確！下一回合會多一個喔！')
  later(nextRound, 1000)
}

function replay() {
  if (state.value !== 'playing' || phase.value !== 'input' || step.value > 0) return
  showSequence()
}

function win() {
  isBest.value = saveBest(bestKey.value, round.value)
  best.value = readBest(bestKey.value)
  state.value = 'won'
  play('win')
  say('celebrate', `${level.value.goal} 回合全部完成！太厲害了！`)
}
function lose() {
  phase.value = 'idle'
  saveBest(bestKey.value, Math.max(0, round.value - 1))
  best.value = readBest(bestKey.value)
  state.value = 'lost'
  play('lose')
  say('comfort', '機會用完了，沒關係！休息一下再挑戰！')
}

function resetToReady() {
  clearTimers()
  state.value = 'ready'
  phase.value = 'idle'
  sequence.value = []
  lives.value = level.value.lives
  score.value = 0
  lit.value = -1
  best.value = readBest(bestKey.value)
  say('peek', '選好難度了嗎？我們一起開始吧！')
}
onUnmounted(clearTimers)
resetToReady()
</script>

<template>
  <GameShell
    v-model:difficulty="difficulty"
    :game="game" :state="state" :action="action" :message="message" :difficulties="difficulties"
    :stats="stats" :progress="progress" :result="result" :dirty="round > 1 || lives < level.lives"
    @start="startGame" @reset="resetToReady"
  >
    <template #board>
      <div class="lamp-stage">
        <p class="phase-label" :class="phase">
          <template v-if="phase === 'show'"><Eye :size="18" /> 看仔細…</template>
          <template v-else-if="phase === 'input'">換你了！（{{ step }}/{{ round }}）</template>
          <template v-else>準備中…</template>
        </p>
        <div class="lamps" :class="`lamps-${pads.length}`">
          <button
            v-for="(pad, i) in pads" :key="i" class="lamp" :style="{ '--c': pad.color }"
            :class="{ lit: lit === i, wrong: wrongPad === i }" :aria-label="pad.name"
            :disabled="state !== 'playing' || phase !== 'input'" @pointerdown.prevent="press(i)"
          >
            <component :is="pad.icon" :stroke-width="2.4" />
          </button>
        </div>
      </div>
    </template>
    <template #tip-actions>
      <button class="chip-button" :disabled="state !== 'playing' || phase !== 'input' || step > 0" @click="replay"><RotateCcw :size="18" /> 再看一次</button>
    </template>
  </GameShell>
</template>
