// 數獨題目產生器：支援 4×4（2×2 宮）、6×6（2×3 宮）、9×9（3×3 宮）。
// 先隨機填滿答案，再逐格挖空，每挖一格都確認仍然只有唯一解。
import { shuffle } from '../../shared/random'

export function makeSudoku(size, boxRows, boxCols, givens, random = Math.random) {
  const cells = size * size
  const boxOf = i => {
    const r = Math.floor(i / size), c = i % size
    return Math.floor(r / boxRows) * (size / boxCols) + Math.floor(c / boxCols)
  }
  const rowOf = i => Math.floor(i / size)
  const colOf = i => i % size
  const full = (1 << (size + 1)) - 2 // 位元 1..size

  function solve(grid, limit, randomize) {
    const rows = Array(size).fill(0), cols = Array(size).fill(0), boxes = Array(size).fill(0)
    for (let i = 0; i < cells; i++) {
      const v = grid[i]
      if (v) {
        const bit = 1 << v
        rows[rowOf(i)] |= bit; cols[colOf(i)] |= bit; boxes[boxOf(i)] |= bit
      }
    }
    let count = 0
    let solution = null
    const work = [...grid]
    function step() {
      // 挑可填數字最少的空格
      let best = -1, bestMask = 0, bestCount = 99
      for (let i = 0; i < cells; i++) {
        if (work[i]) continue
        const mask = full & ~(rows[rowOf(i)] | cols[colOf(i)] | boxes[boxOf(i)])
        let n = 0
        for (let m = mask; m; m &= m - 1) n++
        if (n < bestCount) { best = i; bestMask = mask; bestCount = n; if (n <= 1) break }
      }
      if (best < 0) {
        count++
        if (!solution) solution = [...work]
        return count >= limit
      }
      let options = []
      for (let v = 1; v <= size; v++) if (bestMask & (1 << v)) options.push(v)
      if (randomize) options = shuffle(options, random)
      const r = rowOf(best), c = colOf(best), b = boxOf(best)
      for (const v of options) {
        const bit = 1 << v
        work[best] = v
        rows[r] |= bit; cols[c] |= bit; boxes[b] |= bit
        if (step()) return true
        rows[r] &= ~bit; cols[c] &= ~bit; boxes[b] &= ~bit
        work[best] = 0
      }
      return false
    }
    step()
    return { count, solution }
  }

  const solution = solve(Array(cells).fill(0), 1, true).solution
  const puzzle = [...solution]
  const order = shuffle([...Array(cells).keys()], random)
  let filled = cells
  for (const i of order) {
    if (filled <= givens) break
    const keep = puzzle[i]
    puzzle[i] = 0
    if (solve(puzzle, 2, false).count !== 1) puzzle[i] = keep
    else filled--
  }
  return { puzzle, solution, boxOf, rowOf, colOf }
}
