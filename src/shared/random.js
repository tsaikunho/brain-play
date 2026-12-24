// random 預設為 Math.random；傳入 seededRandom() 可做出每次都相同的結果（例如每日挑戰）。
export function randInt(min, max, random = Math.random) {
  return min + Math.floor(random() * (max - min + 1))
}

export const pick = (list, random = Math.random) => list[Math.floor(random() * list.length)]

export function shuffle(list, random = Math.random) {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) {
    const j = randInt(0, i, random)
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

// 由文字種子產生固定的亂數序列
export function seededRandom(seed) {
  let state = 2166136261
  for (const char of seed) state = Math.imul(state ^ char.codePointAt(0), 16777619)
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), state | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
