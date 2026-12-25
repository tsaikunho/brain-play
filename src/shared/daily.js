// 每日挑戰：同一天、同一難度，大家的題目都相同。
// 成績存在 brain-play-<id>-daily：{ date, times: { 難度: 成績 } }，只留當天，成績越小越好。
import { computed, ref } from 'vue'
import { seededRandom } from './random'

// 今天的日期（玩家當地時間）
export function today() {
  const now = new Date()
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(v => String(v).padStart(2, '0')).join('-')
}

export function useDaily(id, difficulty) {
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

  function saveDaily(value) {
    const now = read()
    now.times[difficulty.value] = Math.min(value, now.times[difficulty.value] ?? Infinity)
    saved.value = now
    localStorage.setItem(key, JSON.stringify(now))
  }
  const refreshDaily = () => { saved.value = read() }
  const dailyRandom = () => seededRandom(`${id}-${today()}-${difficulty.value}`)

  return { isDaily, dailyBest, saveDaily, refreshDaily, dailyRandom }
}
