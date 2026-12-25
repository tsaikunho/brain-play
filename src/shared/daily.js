// 每日挑戰：同一天、同一難度，大家的題目都相同。
// 成績存在 brain-play-<id>-daily：{ date, times: { 難度: 成績 } }，只留當天；預設越小越好。
//
// 最簡單的用法：const daily = useDaily('g05', difficulty, { unit: '秒' })，交給 GameShell 的 :daily，
// 出題時的亂數都用 daily.random，過關時呼叫 daily.saveDaily(成績)；按鈕、標示與切換由 GameShell 處理。
import { computed, ref } from 'vue'
import { seededRandom } from './random'

// 今天的日期（玩家當地時間）
export function today() {
  const now = new Date()
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(v => String(v).padStart(2, '0')).join('-')
}

// 今天是第幾天；題庫不大時，用它輪流出題，就不會連兩天相同
export const dayNumber = () => Math.floor(Date.parse(today()) / 864e5)

export function useDaily(id, difficulty, { unit = '', higherIsBetter = false } = {}) {
  const key = `brain-play-${id}-daily`
  function read() {
    try {
      const saved = JSON.parse(localStorage.getItem(key))
      if (saved?.date === today() && saved.times) return saved
    } catch { /* 資料損壞時當作還沒玩 */ }
    return { date: today(), times: {} }
  }
  const saved = ref(read())
  const isDaily = ref(false) // 這一局是不是每日挑戰
  const dailyBest = computed(() => saved.value.times[difficulty.value])

  const dailyScore = ref(0) // 這一局的成績

  function saveDaily(value) {
    const now = read()
    const old = now.times[difficulty.value] ?? value
    now.times[difficulty.value] = higherIsBetter ? Math.max(value, old) : Math.min(value, old)
    dailyScore.value = value
    saved.value = now
    localStorage.setItem(key, JSON.stringify(now))
  }
  const refreshDaily = () => { saved.value = read() }
  const dailyRandom = () => seededRandom(`${id}-${today()}-${difficulty.value}`)

  // 出題用的亂數：每日挑戰時固定，平常則是真的隨機
  let source = Math.random
  const random = () => source()
  function openDaily(on) {
    isDaily.value = on
    source = on ? dailyRandom() : Math.random
    refreshDaily()
  }

  return { isDaily, dailyBest, dailyScore, unit, random, openDaily, saveDaily, refreshDaily, dailyRandom }
}
