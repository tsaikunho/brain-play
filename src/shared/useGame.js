// 每款遊戲共用的流程：難度、狀態、角色對話、最佳紀錄與計時。
// 用法：const session = useGame('g02', { readyText, tip, deco, help, difficulties, ... })，再把 session 交給 GameShell。
import { computed, ref } from 'vue'
import { findGame } from './games'
import { play } from './sound'
import { readBest, readText, saveBest, saveText } from './storage'
import { useTimer } from './timer'

export function useGame(id, {
  difficulties, // [{ id, label, description, detail, time, ... }]，time 為限時秒數，不填就是往上計時
  initial = 'easy', // 第一次玩的難度，之後會記住上次玩的
  timed = true, // 不需要計時的遊戲設為 false
  onTimeout,
  onHelp, // 開關說明時的處理，預設為暫停／繼續計時
  lowerIsBetter = false, // 步數、秒數等越少越好的紀錄
  bestSuffix = () => '', // 同一難度還要再細分紀錄時使用
  ...info // { readyText, tip, deco, help, theme }
}) {
  const { title, subtitle, mascot, color } = findGame(id)
  const game = { code: id.toUpperCase(), title, subtitle, mascot, theme: color, ...info }

  // 記住上次玩的難度
  const levelKey = `brain-play-${id}-level`
  const lastLevel = readText(levelKey)
  const difficulty = ref(difficulties.some(item => item.id === lastLevel) ? lastLevel : initial)
  const level = computed(() => difficulties.find(item => item.id === difficulty.value))
  const state = ref('ready') // ready | playing | won | lost
  const action = ref('peek')
  const message = ref('')
  const timer = timed ? useTimer({ limit: level.value.time, onTimeout }) : null

  const bestKey = computed(() => `brain-play-${id}-best-${difficulty.value}${bestSuffix()}`)
  const best = ref(null)
  const isBest = ref(false)

  function say(newAction, text) {
    action.value = newAction
    message.value = text
  }
  function record(value) {
    isBest.value = saveBest(bestKey.value, value, lowerIsBetter)
    best.value = readBest(bestKey.value)
  }
  function enter(newState) {
    timer?.reset(level.value.time)
    isBest.value = false
    best.value = readBest(bestKey.value)
    state.value = newState
  }

  // 回到難度選擇
  function ready(text = '選好難度了嗎？我們一起開始吧！') {
    enter('ready')
    say('peek', text)
  }
  // 開始一局
  function begin(newAction, text, { startTimer = true } = {}) {
    enter('playing')
    saveText(levelKey, difficulty.value)
    if (startTimer) timer?.start()
    say(newAction, text)
  }
  // 結束一局
  function end(won, text) {
    timer?.stop()
    state.value = won ? 'won' : 'lost'
    play(won ? 'win' : 'lose')
    say(won ? 'celebrate' : 'comfort', text)
  }

  function pauseTimer(paused) {
    paused ? timer?.stop() : timer?.start()
  }
  function toggleHelp(open) {
    if (state.value === 'playing') (onHelp || pauseTimer)(open)
  }

  return { game, difficulties, difficulty, level, state, action, message, timer, best, isBest, say, record, ready, begin, end, pauseTimer, toggleHelp }
}
