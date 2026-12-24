<script setup>
import { computed, ref } from 'vue'
import { Apple, Carrot, Cherry, Star, Heart, Moon, Sun, Cloud, Flower2, Fish, Gift, Music, PawPrint, Eye } from 'lucide-vue-next'
import GameShell from './components/GameShell.vue'
import { useTimer, formatTime } from './timer'
import { readBest, saveBest, shuffle } from './storage'
import { play } from './sound'

const game = {
  code: 'G02',
  title: '記憶翻牌',
  subtitle: '翻開卡片，找出相同的圖案！',
  theme: 'pink',
  readyText: '和甜甜兔一起考考記憶力吧！',
  tip: '先記住位置，再一次翻開一對！',
  deco: [{ icon: Carrot, color: 'orange' }, { icon: Heart, color: 'pink' }, { icon: Star, color: 'yellow' }, { icon: Cherry, color: 'red' }],
  help: [
    '開始時會先讓你看一下所有卡片，請記住圖案的位置。',
    '每次翻開兩張卡片，圖案相同就配對成功。',
    '圖案不同時，卡片會自動蓋回去。',
    '在時間內找出所有配對即可過關；連續配對可以得到額外分數！',
  ],
}

const difficulties = [
  { id: 'easy', label: '簡單', description: '6 組卡片', detail: '90 秒', cols: 4, pairs: 6, time: 90, preview: 3 },
  { id: 'normal', label: '普通', description: '8 組卡片', detail: '120 秒', cols: 4, pairs: 8, time: 120, preview: 2.5 },
  { id: 'hard', label: '困難', description: '10 組卡片', detail: '150 秒', cols: 5, pairs: 10, time: 150, preview: 2 },
]
const faces = [
  { icon: Carrot, color: '#f08a3c' }, { icon: Cherry, color: '#d9454f' }, { icon: Apple, color: '#6aa84f' },
  { icon: Star, color: '#f0b323' }, { icon: Heart, color: '#ec6f9a' }, { icon: Moon, color: '#7c66b3' },
  { icon: Sun, color: '#f39c12' }, { icon: Cloud, color: '#5b9bd5' }, { icon: Flower2, color: '#e86a8e' },
  { icon: Fish, color: '#3fa7a0' }, { icon: Gift, color: '#c0504d' }, { icon: Music, color: '#4a7dc0' },
]

const difficulty = ref('easy')
const level = computed(() => difficulties.find(d => d.id === difficulty.value))
const state = ref('ready')
const action = ref('peek')
const message = ref('翻開卡片，找出一樣的圖案吧！')
const cards = ref([])
const opened = ref([])
const moves = ref(0)
const score = ref(0)
const streak = ref(0)
const previewing = ref(false)
const locked = ref(false)
const isBest = ref(false)
let previewTimer = null
let flipTimer = null

const timer = useTimer({ limit: 90, onTimeout: timeUp })
const matched = computed(() => cards.value.filter(c => c.matched).length / 2)
const bestKey = computed(() => `brain-play-g02-best-${difficulty.value}`)
const best = ref(readBest(bestKey.value))

const stats = computed(() => [
  { label: '剩餘時間', value: formatTime(timer.remaining.value) },
  { label: '步數', value: moves.value },
  { label: '配對', value: `${matched.value}/${level.value.pairs}` },
  { label: '分數', value: score.value, accent: true },
])
const progress = computed(() => Math.round((matched.value / level.value.pairs) * 100))
const result = computed(() => state.value === 'won'
  ? {
      title: '太棒了！', text: '全部配對成功！', badge: isBest.value ? '新紀錄！' : '',
      items: [{ label: '完成時間', value: formatTime(timer.seconds.value) }, { label: '步數', value: moves.value }, { label: '分數', value: score.value }],
    }
  : { title: '時間到了！', text: `找到 ${matched.value} 組，差一點點！`, items: [{ label: '配對', value: `${matched.value}/${level.value.pairs}` }, { label: '分數', value: score.value }] })

function say(a, text) { action.value = a; message.value = text }

function startGame() {
  clearTimeout(previewTimer); clearTimeout(flipTimer)
  const picks = shuffle(faces.map((_, i) => i)).slice(0, level.value.pairs)
  cards.value = shuffle([...picks, ...picks].map((face, i) => ({ id: i, face, open: true, matched: false })))
  opened.value = []
  moves.value = 0
  score.value = 0
  streak.value = 0
  isBest.value = false
  locked.value = true
  previewing.value = true
  timer.reset(level.value.time)
  state.value = 'playing'
  say('think', `先看 ${level.value.preview} 秒，記住卡片的位置喔！`)
  previewTimer = setTimeout(() => {
    cards.value.forEach(c => { c.open = false })
    previewing.value = false
    locked.value = false
    timer.start()
    say('cheer', '開始囉！翻開兩張一樣的卡片吧！')
  }, level.value.preview * 1000)
}

function flip(card) {
  if (state.value !== 'playing' || locked.value || card.open || card.matched) return
  card.open = true
  play('tap')
  opened.value.push(card)
  if (opened.value.length < 2) return
  moves.value += 1
  const [a, b] = opened.value
  if (a.face === b.face) {
    a.matched = b.matched = true
    opened.value = []
    streak.value += 1
    score.value += 100 + (streak.value >= 2 ? 50 * (streak.value - 1) : 0)
    if (matched.value === level.value.pairs) return finish()
    if (streak.value >= 2) { play('combo'); say('jump', `連續配對 ${streak.value} 次！好厲害！`) }
    else { play('good'); say('cheer', '配對成功！繼續加油！') }
  } else {
    streak.value = 0
    locked.value = true
    play('bad')
    say('think', '不一樣耶，記住它們的位置吧！')
    flipTimer = setTimeout(() => {
      a.open = b.open = false
      opened.value = []
      locked.value = false
    }, 750)
  }
}

function finish() {
  timer.stop()
  score.value += timer.remaining.value * 5
  isBest.value = saveBest(bestKey.value, score.value)
  best.value = readBest(bestKey.value)
  state.value = 'won'
  play('win')
  say('celebrate', `全部找到了！還剩 ${timer.remaining.value} 秒，加 ${timer.remaining.value * 5} 分！`)
}

function timeUp() {
  locked.value = true
  state.value = 'lost'
  play('lose')
  say('comfort', '時間到了，沒關係！我們再挑戰一次吧。')
}

function resetToReady() {
  clearTimeout(previewTimer); clearTimeout(flipTimer)
  timer.reset(level.value.time)
  state.value = 'ready'
  previewing.value = false
  best.value = readBest(bestKey.value)
  cards.value = Array.from({ length: level.value.pairs * 2 }, (_, i) => ({ id: i, face: 0, open: false, matched: false }))
  moves.value = 0
  score.value = 0
  streak.value = 0
  say('peek', '選好難度了嗎？我們一起開始吧！')
}
function onHelp(open) {
  if (state.value !== 'playing' || previewing.value) return
  open ? timer.stop() : timer.start()
}
resetToReady()
</script>

<template>
  <GameShell
    v-model:difficulty="difficulty"
    :game="game" :state="state" :action="action" :message="message" :difficulties="difficulties"
    :stats="stats" :progress="progress" :result="result" :dirty="moves > 0"
    :chip="streak >= 2 ? `連續配對 x${streak}` : ''"
    @start="startGame" @reset="resetToReady" @help="onHelp"
  >
    <template #board>
      <div class="memory-board" :style="{ '--cols': level.cols }">
        <button
          v-for="(card, i) in cards" :key="card.id" class="memory-card"
          :class="{ open: card.open || card.matched, matched: card.matched }"
          :aria-label="card.open || card.matched ? `第 ${i + 1} 張，已翻開` : `第 ${i + 1} 張卡片`"
          :disabled="state !== 'playing'"
          @click="flip(card)"
        >
          <span class="card-inner">
            <span class="card-back"><PawPrint :size="28" /></span>
            <span class="card-face"><component :is="faces[card.face].icon" :color="faces[card.face].color" :stroke-width="2.4" /></span>
          </span>
        </button>
      </div>
    </template>
    <template #tip-actions>
      <span v-if="best !== null" class="best-chip">最高 {{ best }}</span>
      <span v-if="previewing" class="best-chip"><Eye :size="16" /> 記憶中</span>
    </template>
  </GameShell>
</template>
