// 難度建議：依最近的表現建議換難度，由玩家自己決定要不要換。
// 每款遊戲、每種難度各記一個數字（brain-play-<id>-streak）：三顆星 +1、輸了 -1、中途放棄 -0.5，
// 其他過關歸零，方向相反時也重新算。
import { computed, ref } from 'vue'

const ENOUGH = 2 // 累積到這麼多才建議

export function useAdvice(id, difficulties, difficulty) {
  const key = `brain-play-${id}-streak`
  function read() {
    try {
      return JSON.parse(localStorage.getItem(key)) || {}
    } catch { return {} /* 資料損壞時重新開始算 */ }
  }
  const streaks = ref(read())
  const streak = computed(() => Number(streaks.value[difficulty.value]) || 0)

  function set(value) {
    streaks.value = { ...streaks.value, [difficulty.value]: value }
    try {
      localStorage.setItem(key, JSON.stringify(streaks.value))
    } catch { /* 無法儲存時，只在這次有效 */ }
  }
  const worse = amount => set(Math.min(0, streak.value) - amount)

  // 沒有建議時為 null
  const advice = computed(() => {
    const index = difficulties.findIndex(item => item.id === difficulty.value)
    const harder = streak.value >= ENOUGH
    const target = harder ? difficulties[index + 1] : streak.value <= -ENOUGH ? difficulties[index - 1] : null
    return target ? { id: target.id, harder, text: harder ? `好厲害！挑戰「${target.label}」` : `先玩「${target.label}」練習看看` } : null
  })

  return {
    advice,
    won: stars => set(stars === 3 ? Math.max(0, streak.value) + 1 : 0),
    lost: () => worse(1),
    gaveUp: () => worse(0.5),
    clear: () => set(0),
  }
}
