<script setup>
import { computed, onUnmounted, ref, shallowRef } from 'vue'
import { ChevronLeft, ChevronRight, Mountain, Move, RotateCw, Search, Star } from 'lucide-vue-next'
import GameShell from '../../shared/components/GameShell.vue'
import DailyButton from '../../shared/components/DailyButton.vue'
import HintButton from '../../shared/components/HintButton.vue'
import { useDaily } from '../../shared/daily'
import { useGame } from '../../shared/useGame'
import { play } from '../../shared/sound'
import {
  actionName, apply, area, cardNames, CARDS, chooseMove, clampCenter, EMPTY, findFive, findKeyMove, FOE, isFull,
  levels, makeStart, neighbours, reasonFor, ROCK, SIZE, think, touched, winnerAfter, YOU,
} from './gomoku'

const HINTS = 3
const GOOD_ROUNDS = 12 // 這麼多回合以內獲勝，多得一顆星
const FOE_NAME = '呼呼狐'
const icons = { move: Move, rock: Mountain, rotate: RotateCw }

const session = useGame('g17', {
  readyText: '和呼呼狐比一比，先把五顆棋連成一線就贏！',
  tip: '用技能卡會用掉一個回合，留到緊要關頭最有用！',
  deco: [{ icon: Move, color: 'blue' }, { icon: RotateCw, color: 'purple' }, { icon: Mountain, color: 'green' }, { icon: Star, color: 'yellow' }],
  help: [
    '你和呼呼狐輪流下棋，先把自己的五顆棋連成一線就贏，橫、直、斜都可以。',
    '雙方各有三張技能卡，每張只能用一次，用了就不能再下棋，換對方。',
    '「移一子」：把棋盤上任何一顆棋，移到旁邊的空格。',
    '「放石頭」：一次放兩顆石頭，誰都不能下在那裡。',
    '「轉一轉」：把一塊 3×3 的棋盤順時針轉動一次。',
    '比賽結束後，可以看看哪一手最關鍵。',
  ],
  difficulties: [
    { id: 'easy', label: '簡單', description: '狐狸會分心', detail: '9×9' },
    { id: 'normal', label: '普通', description: '狐狸很專心', detail: '9×9' },
    { id: 'hard', label: '困難', description: '狐狸會多想幾步', detail: '9×9' },
  ],
  timed: false,
  lowerIsBetter: true,
})
const { difficulty, state, best, isBest, say, record, ready, begin, end } = session
const { isDaily, dailyBest, saveDaily, refreshDaily, dailyRandom } = useDaily('g17', difficulty)

const position = shallowRef(makeStart()) // 目前局面 { board, cards }
const history = shallowRef([]) // [{ state, player, action }]，state 為動作前的局面
const thinking = ref(false)
const draw = ref(false)
const card = ref(null) // 正在使用的技能卡
const chosen = ref([]) // 技能卡已經點選的格子
const hints = ref(HINTS)
const hint = shallowRef(null)
const review = ref(null) // 賽後正在看第幾手
const keyMove = shallowRef(null)
const analysing = ref(false)
let random = Math.random
let token = 0 // 離開或重新開始時，讓還在進行的思考作廢

const pause = ms => new Promise(resolve => setTimeout(resolve, ms))
const canPlay = computed(() => state.value === 'playing' && !thinking.value)
const rounds = computed(() => history.value.filter(item => item.player === YOU).length)
const last = computed(() => history.value.at(-1))

const stats = computed(() => [
  { label: '回合', value: rounds.value },
  isDaily.value ? { label: '今日挑戰', value: dailyBest.value ?? '--' } : { label: '最少回合', value: best.value ?? '--' },
  { label: '輪到', value: state.value !== 'playing' ? '--' : thinking.value ? FOE_NAME : '你', accent: true },
])
const result = computed(() => {
  const items = [{ label: '回合', value: rounds.value }, { label: '剩下的卡', value: position.value.cards[YOU].length }]
  const again = isDaily.value ? '玩新棋盤' : '再玩一次'
  if (state.value === 'won') {
    return {
      title: '你贏了！', text: isDaily.value ? '今日挑戰完成！明天會有新棋盤喔！' : '五顆連成一線，太厲害了！', badge: isBest.value ? '最少回合紀錄！' : '',
      stars: 1 + (rounds.value <= GOOD_ROUNDS ? 1 : 0) + (hints.value === HINTS ? 1 : 0), items, again,
    }
  }
  return { title: draw.value ? '平手！' : '再試一次！', text: draw.value ? '棋盤下滿了，雙方都很會防守！' : '看看關鍵的一手，下次就知道怎麼擋了！', items, again }
})

function setup(source) {
  token += 1
  random = source
  position.value = makeStart(random)
  history.value = []
  thinking.value = false
  draw.value = false
  hints.value = HINTS
  review.value = null
  keyMove.value = null
  analysing.value = false
  putAway()
}
function startGame() {
  isDaily.value = false
  setup(Math.random)
  begin('cheer', '你先下！藍色是你的棋，橘色是我的。')
}
function startDaily() {
  isDaily.value = true
  setup(dailyRandom())
  begin('cheer', '這是今日挑戰，今天每個人的棋盤都一樣。你先下！')
}
function resetToReady() {
  isDaily.value = false
  refreshDaily()
  setup(Math.random)
  ready()
}

// 執行一個動作；分出勝負時回傳 true
function commit(player, action) {
  history.value = [...history.value, { state: position.value, player, action }]
  position.value = apply(position.value, player, action)
  const winner = winnerAfter(position.value.board, player)
  if (!winner && !isFull(position.value.board)) return false
  thinking.value = false
  draw.value = !winner
  if (winner === YOU) {
    if (isDaily.value) saveDaily(rounds.value)
    record(rounds.value)
  }
  end(winner === YOU, winner === YOU ? '你贏了！這一局下得真漂亮！' : winner ? '這次我贏了！我們再下一局吧！' : '棋盤下滿了，這局平手！')
  if (winner) analyse(winner === YOU)
  return true
}
async function yourAction(action) {
  putAway()
  play(action.type === 'place' ? 'tap' : 'good')
  if (commit(YOU, action)) return
  const mine = token
  thinking.value = true
  say('think', '嗯……換我想一想。')
  await pause(550)
  if (mine !== token) return
  const reply = chooseMove(position.value, levels[difficulty.value], random)
  const fours = reply.type === 'place' && reasonFor(position.value, FOE, reply, '你')
  if (commit(FOE, reply)) return
  thinking.value = false
  play(reply.type === 'place' ? 330 : 'combo', 0.1)
  if (reply.type !== 'place') say('jump', `我用了「${cardNames[reply.type]}」！看看發光的地方有什麼變化。`)
  else if (fours.startsWith('連成四顆') || fours.startsWith('一次做出')) say('cheer', '我快連成五顆囉！你要怎麼辦呢？')
  else if (fours.startsWith('可以擋住')) say('cheer', '好險，差點讓你連成五顆！')
  else say('cheer', '換你了！')
}

// 收起技能卡與提示
function putAway() {
  card.value = null
  chosen.value = []
  hint.value = null
}
const guides = {
  move: '點一顆棋，再點它旁邊的空格。我的棋也可以移喔！',
  rock: '點兩個空格，放上兩顆石頭。',
  rotate: '點你想轉動的地方，再點一次就會順時針轉動。',
}
function useCard(type) {
  if (!canPlay.value || !position.value.cards[YOU].includes(type)) return
  const same = card.value === type
  putAway()
  if (same) return say('cheer', '卡片收起來了，繼續下棋吧！')
  card.value = type
  say('think', guides[type])
}
function onCell(cell) {
  if (!canPlay.value) return
  const stone = position.value.board[cell]
  if (!card.value) {
    if (stone === EMPTY) yourAction({ type: 'place', cell })
    return
  }
  const [first] = chosen.value
  if (card.value === 'move') {
    if (stone === YOU || stone === FOE) {
      if (first === cell) chosen.value = []
      else if (neighbours(cell).some(i => position.value.board[i] === EMPTY)) chosen.value = [cell]
      else say('think', '這顆棋旁邊都滿了，換一顆吧！')
    } else if (first !== undefined && stone === EMPTY && neighbours(first).includes(cell)) yourAction({ type: 'move', from: first, to: cell })
    else say('think', first === undefined ? '先點一顆要移動的棋喔！' : '只能移到旁邊發光的空格喔！')
  } else if (card.value === 'rock') {
    if (stone !== EMPTY) return say('think', '石頭只能放在空格喔！')
    if (first === cell) chosen.value = []
    else if (first === undefined) chosen.value = [cell]
    else yourAction({ type: 'rock', cells: [first, cell] })
  } else {
    const center = clampCenter(cell)
    if (first !== undefined && area(first).includes(cell)) yourAction({ type: 'rotate', center: first })
    else {
      chosen.value = [center]
      say('think', '再點一次發光的地方，就會順時針轉動！')
    }
  }
}

async function useHint() {
  if (!canPlay.value || hints.value <= 0) return
  putAway()
  const found = think(position.value, YOU, { depth: 3, budget: 20000 })
  if (!found) return
  hints.value -= 1
  hint.value = found.action
  say('think', `偷偷告訴你：${actionName(found.action)}，${reasonFor(position.value, YOU, found.action, '我')}！`)
}

// 賽後分析
async function analyse(won) {
  const mine = token
  analysing.value = true
  const found = await findKeyMove(history.value, won, () => pause(0))
  if (mine !== token) return
  keyMove.value = found
  analysing.value = false
}
function openReview() {
  showStep(keyMove.value?.index ?? history.value.length - 1)
  if (!keyMove.value) say('think', '這局你沒有明顯的失誤，只差一點點！')
}
function showStep(index) {
  review.value = Math.min(history.value.length - 1, Math.max(0, index))
  const { state: before, player, action } = history.value[review.value]
  if (keyMove.value?.index === review.value) {
    const { better } = keyMove.value
    const reason = reasonFor(before, YOU, better || action, '我')
    say('think', better ? `關鍵在這裡！${actionName(better)}，${reason}。虛線是你原本的動作。` : `這是最關鍵的一手！${reason}！`)
  } else say('cheer', `${player === YOU ? '你' : '我'}${action.type === 'place' ? '下在這裡。' : `用了「${cardNames[action.type]}」。`}`)
}
function closeReview() {
  review.value = null
  say(state.value === 'won' ? 'celebrate' : 'comfort', '要再下一局嗎？')
}

// 畫面要顯示的棋盤與標示
const view = computed(() => {
  if (review.value === null) {
    const spots = hint.value ? touched(hint.value) : []
    return { board: position.value.board, changed: last.value ? touched(last.value.action) : [], better: spots, yours: [], five: state.value === 'playing' ? [] : findFive(position.value.board, YOU) || findFive(position.value.board, FOE) || [] }
  }
  const { state: before, player, action } = history.value[review.value]
  const better = keyMove.value?.index === review.value && keyMove.value.better
  if (better) return { board: before.board, changed: [], better: touched(better), yours: touched(action), five: [] }
  const { board } = apply(before, player, action)
  return { board, changed: touched(action), better: [], yours: [], five: findFive(board, YOU) || findFive(board, FOE) || [] }
})
const reach = computed(() => {
  const [first] = chosen.value
  if (first === undefined) return []
  if (card.value === 'rotate') return area(first)
  return card.value === 'move' ? neighbours(first).filter(cell => position.value.board[cell] === EMPTY) : []
})
const cellClass = cell => ({
  changed: view.value.changed.includes(cell),
  target: view.value.better.includes(cell),
  yours: view.value.yours.includes(cell),
  five: view.value.five.includes(cell),
  chosen: card.value !== 'rotate' && chosen.value.includes(cell),
  reach: reach.value.includes(cell),
})
const stoneNames = { [EMPTY]: '空格', [YOU]: '你的棋', [FOE]: `${FOE_NAME}的棋`, [ROCK]: '石頭' }
const cellLabel = (stone, cell) => `第 ${Math.floor(cell / SIZE) + 1} 橫排第 ${(cell % SIZE) + 1} 格，${stoneNames[stone]}`

onUnmounted(() => { token += 1 })
resetToReady()
</script>

<template>
  <GameShell :session="session" :stats="stats" :result="result" :dirty="history.length > 0" :hide-result="review !== null" @start="startGame" @reset="resetToReady">
    <template #title-actions>
      <DailyButton v-if="state === 'ready'" :done="dailyBest === undefined ? '' : `${dailyBest} 回合`" @click="startDaily" />
    </template>

    <template #board>
      <div class="gomoku">
        <div class="foe-cards" :aria-label="`${FOE_NAME}剩下的技能卡`">
          <span>{{ FOE_NAME }}的卡</span>
          <b v-for="type in CARDS" :key="type" :class="{ used: !position.cards[FOE].includes(type) }"><component :is="icons[type]" :size="15" />{{ cardNames[type] }}</b>
        </div>
        <div class="stone-board" :class="card && `using-${card}`" :style="{ '--n': SIZE }">
          <button v-for="(stone, cell) in view.board" :key="cell" class="stone-cell" :class="cellClass(cell)" :disabled="!canPlay" :aria-label="cellLabel(stone, cell)" @click="onCell(cell)">
            <i v-if="stone" :class="['', 'you', 'foe', 'rock'][stone]"></i>
          </button>
        </div>
        <div v-if="review !== null" class="review-row">
          <button class="chip-button" aria-label="上一手" :disabled="review === 0" @click="showStep(review - 1)"><ChevronLeft :size="18" /></button>
          <span>第 {{ review + 1 }} / {{ history.length }} 手</span>
          <button class="chip-button" aria-label="下一手" :disabled="review === history.length - 1" @click="showStep(review + 1)"><ChevronRight :size="18" /></button>
          <button class="chip-button" @click="closeReview">看完了</button>
        </div>
        <div v-else class="skill-row">
          <button v-for="type in CARDS" :key="type" class="skill-card" :class="[`skill-${type}`, { active: card === type, target: hint?.type === type }]" :disabled="!canPlay || !position.cards[YOU].includes(type)" :aria-pressed="card === type" @click="useCard(type)">
            <component :is="icons[type]" :size="20" /> {{ cardNames[type] }}
          </button>
        </div>
      </div>
    </template>

    <template #result-actions>
      <button v-if="!draw" class="pill-button pill-green" :disabled="analysing" @click="openReview">{{ analysing ? '分析中…' : '看關鍵一手' }}</button>
    </template>
    <template #tip-actions>
      <HintButton :count="hints" :disabled="!canPlay" @click="useHint" />
    </template>
  </GameShell>
</template>

<style lang="scss" src="./style.scss"></style>
