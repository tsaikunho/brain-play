// 最佳紀錄存在瀏覽器 LocalStorage，依遊戲與難度分開保存。
export function readBest(key) {
  const value = localStorage.getItem(key)
  return value === null ? null : Number(value)
}

// lowerIsBetter：步數、秒數等越少越好的紀錄
export function saveBest(key, value, lowerIsBetter = false) {
  const old = readBest(key)
  const better = old === null || (lowerIsBetter ? value < old : value > old)
  if (better) localStorage.setItem(key, String(value))
  return better
}

// 一般文字設定；無法使用瀏覽器儲存時安靜略過
export function readText(key) {
  try { return localStorage.getItem(key) } catch { return null }
}
export function saveText(key, value) {
  try { localStorage.setItem(key, value) } catch { /* 只影響下次的預設 */ }
}
