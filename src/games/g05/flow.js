// 產生「連線」題目：先做一條走遍整個棋盤的路徑，再切成幾段，
// 每段的兩端就是同色的兩個點，因此一定有填滿整個棋盤的解。

function neighbours(index, n) {
  const r = Math.floor(index / n), c = index % n, list = []
  if (r > 0) list.push(index - n)
  if (r < n - 1) list.push(index + n)
  if (c > 0) list.push(index - 1)
  if (c < n - 1) list.push(index + 1)
  return list
}

// 蛇形路徑 + 隨機 backbite，打亂路徑形狀
function randomHamiltonPath(n, random) {
  let path = []
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) path.push(r * n + (r % 2 ? n - 1 - c : c))
  }
  const steps = n * n * 40
  for (let s = 0; s < steps; s++) {
    if (random() < 0.5) path.reverse()
    const head = path[0]
    const options = neighbours(head, n).filter(v => v !== path[1])
    const u = options[Math.floor(random() * options.length)]
    const i = path.indexOf(u)
    path = [...path.slice(0, i).reverse(), ...path.slice(i)]
  }
  return path
}

function adjacent(a, b, n) {
  return neighbours(a, n).includes(b)
}

export function makePuzzle(n, colors, random = Math.random) {
  for (let attempt = 0; attempt < 200; attempt++) {
    const path = randomHamiltonPath(n, random)
    // 隨機切成 colors 段，每段至少 3 格
    const total = path.length
    const lengths = Array(colors).fill(3)
    for (let left = total - colors * 3; left > 0; left--) lengths[Math.floor(random() * colors)]++
    let start = 0
    const segments = lengths.map(len => {
      const seg = path.slice(start, start + len)
      start += len
      return seg
    })
    // 兩端相鄰的題目太簡單（不用繞路），重新產生
    if (segments.some(seg => adjacent(seg[0], seg[seg.length - 1], n))) continue
    return segments.map(seg => ({ ends: [seg[0], seg[seg.length - 1]], solution: seg }))
  }
  throw new Error('無法產生題目')
}

export { neighbours, adjacent }
