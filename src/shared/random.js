export function randInt(min, max) {
  return min + Math.floor(Math.random() * (max - min + 1))
}

export const pick = list => list[Math.floor(Math.random() * list.length)]

export function shuffle(list) {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) {
    const j = randInt(0, i)
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}
