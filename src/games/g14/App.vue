<script setup>
import { computed, ref, shallowRef } from 'vue'
import { Heart, Layers, Repeat2, Spade, Undo2 } from 'lucide-vue-next'
import GameShell from '../../shared/components/GameShell.vue'
import DailyButton from '../../shared/components/DailyButton.vue'
import HintButton from '../../shared/components/HintButton.vue'
import { useDaily } from '../../shared/daily'
import { useGame } from '../../shared/useGame'
import { play } from '../../shared/sound'
import { advance, beginState, canPlay, cardName, cardsLeft, exposed, findHint, listActions, makeDeal, rules, specs, suitOf, suits, valueOf } from './cards'

const HINTS = 3

const session = useGame('g14', {
  readyText: '接牌的規則可以換！想好順序，把牌全部接完吧！',
  tip: '所有牌都看得到，先想好順序再接！',
  deco: [{ icon: Heart, color: 'red' }, { icon: Spade, color: 'blue' }, { icon: Repeat2, color: 'purple' }, { icon: Layers, color: 'green' }],
  help: [
    '每一疊最下面、完整露出來的牌才能拿。符合目前的規則，就能接到「現在的牌」上面。',
    '把上面的牌全部接完就過關。',
    '接不下去時，可以用一張規則卡換規則。每張規則卡只能用一次，要留到最需要的時候。',
    '也可以翻一張補牌，換掉現在的牌。下一張補牌是什麼，已經先讓你看到了。',
    '走錯了可以按「復原」，不限次數。補牌用得越少越厲害，試試看能不能達到目標！',
  ],
  difficulties: [
    { id: 'easy', label: '簡單', description: '兩種規則', detail: '15 張牌' },
    { id: 'normal', label: '普通', description: '加入相加是 10', detail: '24 張牌' },
    { id: 'hard', label: '困難', description: '四種規則', detail: '28 張牌' },
  ],
  timed: false,
  lowerIsBetter: true,
})
const { difficulty, state, best, isBest, say, record, ready, begin, end } = session
const { isDaily, dailyBest, saveDaily, refreshDaily, dailyRandom } = useDaily('g14', difficulty)

const deal = shallowRef(null)
const history = shallowRef([])
const hints = ref(HINTS)
const hint = shallowRef(null) // { action, back }
const shaking = ref(null) // 接不上的那一疊

const now = computed(() => history.value.at(-1))
const total = computed(() => deal.value.columns.flat().length)
const left = computed(() => cardsLeft(now.value))
const nextStock = computed(() => deal.value.stock[now.value.drawn])
const isPlaying = computed(() => state.value === 'playing')
// 簡單難度會標出可以接的牌
const showsPlayable = computed(() => difficulty.value === 'easy' && isPlaying.value)

const stats = computed(() => [
  { label: '剩下的牌', value: left.value },
  { label: '目標補牌', value: `${deal.value.par} 張` },
  isDaily.value ? { label: '今日挑戰', value: dailyBest.value ?? '--' } : { label: '最少補牌', value: best.value ?? '--' },
  { label: '用了補牌', value: now.value.drawn, accent: true },
])
const progress = computed(() => Math.round(((total.value - left.value) / total.value) * 100))
const result = computed(() => ({
  title: '全部接完了！',
  text: isDaily.value ? '今日挑戰完成！明天會有新牌局喔！' : now.value.drawn < deal.value.par ? '比目標還厲害，太神了！' : now.value.drawn === deal.value.par ? '達到目標了，順序想得真好！' : `再少用 ${now.value.drawn - deal.value.par} 張補牌就達到目標了！`,
  badge: isBest.value ? '最少補牌紀錄！' : '',
  stars: 1 + (now.value.drawn <= deal.value.par ? 1 : 0) + (hints.value === HINTS ? 1 : 0),
  items: [{ label: '用了補牌', value: `${now.value.drawn} 張` }, { label: '目標', value: `${deal.value.par} 張` }, { label: '提示', value: `${HINTS - hints.value} 次` }],
  again: isDaily.value ? '玩新牌局' : '再玩一次',
}))

function setup(random) {
  deal.value = makeDeal(specs[difficulty.value], random)
  history.value = [beginState(deal.value)]
  hints.value = HINTS
  hint.value = null
  shaking.value = null
}
const opening = () => `現在的規則是「${rules[now.value.rule].name}」，從下面的 ${valueOf(now.value.top)} 開始接吧！`
function startGame() {
  isDaily.value = false
  setup()
  begin('cheer', opening())
}
function startDaily() {
  isDaily.value = true
  setup(dailyRandom())
  begin('cheer', `今日挑戰！${opening()}`)
}
function resetToReady() {
  isDaily.value = false
  refreshDaily()
  setup()
  ready()
}

// 目前連續接了幾張
function chain() {
  let count = 0
  for (let i = history.value.length - 1; i > 0 && cardsLeft(history.value[i]) < cardsLeft(history.value[i - 1]); i--) count++
  return count
}
function act(action) {
  const next = advance(deal.value, now.value, action)
  if (!next) return
  hint.value = null
  shaking.value = null
  history.value = [...history.value, next]
  if (!cardsLeft(next)) {
    if (isDaily.value) saveDaily(next.drawn)
    record(next.drawn)
    return end(true, '全部接完了！你安排得真好！')
  }
  if (!listActions(deal.value, next).length) {
    play('bad')
    return say('think', '接不下去了！按「復原」退回幾步，換個順序試試。')
  }
  if (action.type === 'play') {
    const count = chain()
    play(440 + Math.min(count, 10) * 60, 0.12)
    if (count >= 3) say('jump', `連接 ${count} 張！`)
    else say('cheer', '接上了！')
  } else if (action.type === 'rule') {
    play('good')
    say('cheer', `規則換成「${rules[next.rule].name}」！`)
  } else {
    play('tap')
    say('cheer', `翻到${cardName(next.top)}，再接接看！`)
  }
}
function onColumn(column) {
  if (!isPlaying.value || !now.value.depths[column]) return
  if (canPlay(deal.value, now.value, column)) return act({ type: 'play', column })
  play('bad')
  shaking.value = null
  requestAnimationFrame(() => { shaking.value = column })
  say('think', `${cardName(exposed(deal.value, now.value, column))} 接不上${cardName(now.value.top)}，現在的規則是「${rules[now.value.rule].name}」。`)
}
function onRule(index) {
  if (!isPlaying.value || !now.value.hand[index]) return
  if (deal.value.hand[index] === now.value.rule) return say('think', '現在就是這個規則喔，先留著吧！')
  act({ type: 'rule', index })
}
function undo() {
  if (!isPlaying.value || history.value.length < 2) return
  history.value = history.value.slice(0, -1)
  shaking.value = null
  play('tap')
  // 照提示退回時，數給玩家看還差幾步
  const back = (hint.value?.back || 0) - 1
  hint.value = back > 0 ? { action: null, back } : null
  say('think', back > 0 ? `再退回 ${back} 步。` : '退回來了，換個順序想想看。')
}
function useHint() {
  if (!isPlaying.value || hints.value <= 0) return
  hints.value -= 1
  hint.value = findHint(deal.value, history.value)
  say('think', hint.value.text)
}
const isTarget = (type, field, value) => hint.value?.action?.type === type && (field === undefined || hint.value.action[field] === value)

resetToReady()
</script>

<template>
  <GameShell :session="session" :stats="stats" :progress="progress" :result="result" :dirty="history.length > 1" @start="startGame" @reset="resetToReady">
    <template #title-actions>
      <DailyButton v-if="state === 'ready'" :done="dailyBest === undefined ? '' : `補牌 ${dailyBest} 張`" @click="startDaily" />
    </template>

    <template #board>
      <div class="card-table">
        <div class="columns" :style="{ '--columns': deal.columns.length, '--height': deal.columns[0].length }">
          <button
            v-for="(column, i) in deal.columns" :key="i" class="column" :class="{ shaking: shaking === i, target: isTarget('play', 'column', i), playable: showsPlayable && canPlay(deal, now, i) }"
            :disabled="!isPlaying || !now.depths[i]" :aria-label="now.depths[i] ? `第 ${i + 1} 疊，可以拿的是${cardName(exposed(deal, now, i))}，共 ${now.depths[i]} 張` : `第 ${i + 1} 疊，空的`"
            @click="onColumn(i)"
          >
            <span v-for="(card, j) in column.slice(0, now.depths[i])" :key="card" class="card" :class="[`suit-${suitOf(card)}`, { covered: j < now.depths[i] - 1 }]" :style="{ '--at': j }">
              <b>{{ valueOf(card) }}<i>{{ suits[suitOf(card)].mark }}</i></b><em>{{ suits[suitOf(card)].mark }}</em>
            </span>
          </button>
        </div>

        <div class="hand-row">
          <button class="stock" :class="{ target: isTarget('draw') }" :disabled="!isPlaying || nextStock === undefined" :aria-label="nextStock === undefined ? '補牌用完了' : `翻補牌，下一張是${cardName(nextStock)}，剩 ${deal.stock.length - now.drawn} 張`" @click="act({ type: 'draw' })">
            <span v-if="nextStock !== undefined" class="card" :class="`suit-${suitOf(nextStock)}`"><b>{{ valueOf(nextStock) }}<i>{{ suits[suitOf(nextStock)].mark }}</i></b><em>{{ suits[suitOf(nextStock)].mark }}</em></span>
            <span v-else class="card empty"></span>
            <small>補牌 {{ deal.stock.length - now.drawn }}</small>
          </button>
          <div class="current">
            <span :key="now.top" class="card" :class="`suit-${suitOf(now.top)}`" role="img" :aria-label="`現在的牌：${cardName(now.top)}`"><b>{{ valueOf(now.top) }}<i>{{ suits[suitOf(now.top)].mark }}</i></b><em>{{ suits[suitOf(now.top)].mark }}</em></span>
            <small>現在的牌</small>
          </div>
          <p class="rule-now" aria-live="polite"><small>現在的規則</small><strong :key="now.rule" :class="`rule-${now.rule}`">{{ rules[now.rule].name }}</strong></p>
        </div>

        <div class="rule-cards">
          <span>規則卡</span>
          <button v-for="(rule, i) in deal.hand" :key="i" :class="[`rule-${rule}`, { used: !now.hand[i], target: isTarget('rule', 'index', i) }]" :disabled="!isPlaying || !now.hand[i]" @click="onRule(i)">{{ rules[rule].name }}</button>
        </div>
      </div>
    </template>

    <template #tip-actions>
      <button class="chip-button" :class="{ 'undo-target': hint?.back }" :disabled="!isPlaying || history.length < 2" @click="undo"><Undo2 :size="18" /> 復原</button>
      <HintButton :count="hints" :disabled="!isPlaying" @click="useHint" />
    </template>
  </GameShell>
</template>

<style lang="scss" src="./style.scss"></style>
