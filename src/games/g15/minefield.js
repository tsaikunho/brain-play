// 偵探踩地雷：出題與推理。
// 每題都由下方的推理器只靠「看得到的線索」從頭解完才會採用，所以保證不用猜；提示也用同一套推理。
//
// 線索（clue）一律是「格子係數 × 是否地雷」的加總等於 total：
//   number  周圍八格有幾顆        row / col  整排有幾顆
//   balance 同一橫排左右兩邊一樣多（左邊 +1、右邊 -1，加總為 0）
//   all     整個棋盤有幾顆
import { shuffle } from '../../shared/random'

const range = n => Array.from({ length: n }, (_, i) => i)

export function neighbours(cell, n) {
  const r = Math.floor(cell / n), c = cell % n, list = []
  for (let y = Math.max(0, r - 1); y <= Math.min(n - 1, r + 1); y++) {
    for (let x = Math.max(0, c - 1); x <= Math.min(n - 1, c + 1); x++) if (y * n + x !== cell) list.push(y * n + x)
  }
  return list
}
const rowCells = (r, n) => range(n).map(c => r * n + c)
const colCells = (c, n) => range(n).map(r => r * n + c)

function makeClue(kind, index, cells, mines, coef = cells.map(() => 1)) {
  return { kind, index, cells, coef, total: cells.reduce((sum, cell, i) => sum + (mines[cell] ? coef[i] : 0), 0) }
}

// 一開始就看得到的線索（整排的數量、地雷總數）
const openClues = puzzle => [...puzzle.lines, puzzle.all]

export function visibleClues(puzzle, isOpen) {
  return [...puzzle.clues.filter((clue, cell) => clue && isOpen(cell)), ...openClues(puzzle)]
}

// 扣掉已知的格子，剩下 { terms: Map(格子 → 係數), rest }
function reduce(clue, known) {
  const terms = new Map()
  let rest = clue.total
  clue.cells.forEach((cell, i) => {
    if (known[cell] === undefined) terms.set(cell, clue.coef[i])
    else if (known[cell]) rest -= clue.coef[i]
  })
  return { clue, terms, rest }
}

// 只看最大與最小可能值，找出一定是／一定不是地雷的格子
function forced(terms, rest) {
  let low = 0, high = 0
  for (const k of terms.values()) k > 0 ? (high += k) : (low += k)
  const mines = [], safe = []
  for (const [cell, k] of terms) {
    const size = Math.abs(k)
    const canBeOn = k > 0 ? low + size <= rest : high - size >= rest // 是地雷時還湊得出來
    const canBeOff = k > 0 ? high - size >= rest : low + size <= rest
    if (!canBeOff) mines.push(cell)
    else if (!canBeOn) safe.push(cell)
  }
  return { mines, safe }
}

function combine(a, b, sign) {
  const terms = new Map(a.terms)
  for (const [cell, k] of b.terms) {
    const value = (terms.get(cell) || 0) + sign * k
    value ? terms.set(cell, value) : terms.delete(cell)
  }
  return { terms, rest: a.rest + sign * b.rest }
}

// 找下一步推理：先看單一線索，再把兩個重疊的線索合起來看。known：格子 → true 地雷 / false 安全
function nextStep(clues, known, maxTier) {
  const active = clues.map(clue => reduce(clue, known)).filter(item => item.terms.size)
  for (const item of active) {
    const { mines, safe } = forced(item.terms, item.rest)
    if (mines.length || safe.length) return { tier: 1, sources: [item], mines, safe }
  }
  if (maxTier < 2) return null
  const local = active.filter(item => item.clue.kind !== 'all')
  for (let i = 0; i < local.length; i++) {
    for (let j = i + 1; j < local.length; j++) {
      const a = local[i], b = local[j]
      if (![...a.terms.keys()].some(cell => b.terms.has(cell))) continue
      const signs = a.clue.kind === 'balance' || b.clue.kind === 'balance' ? [-1, 1] : [-1]
      for (const sign of signs) {
        const { terms, rest } = combine(a, b, sign)
        const { mines, safe } = forced(terms, rest)
        if (mines.length || safe.length) return { tier: 2, sources: [a, b], mines, safe }
      }
    }
  }
  return null
}

// 翻開一格；數字 0 會連周圍一起翻開。回傳新翻開的格子
export function spread(puzzle, start, isOpen) {
  const opened = new Set([start])
  const queue = [start]
  while (queue.length) {
    const cell = queue.pop()
    const clue = puzzle.clues[cell]
    if (clue.kind !== 'number' || clue.total) continue
    for (const next of neighbours(cell, puzzle.n)) if (!opened.has(next) && !isOpen(next)) { opened.add(next); queue.push(next) }
  }
  return [...opened]
}

// 從頭解一次，回傳用了幾次「兩個線索一起看」；解不完回傳 null
export function solve(puzzle, maxTier) {
  const known = []
  const open = cell => spread(puzzle, cell, i => known[i] === false).forEach(i => { known[i] = false })
  open(puzzle.start)
  let hardSteps = 0
  for (;;) {
    if (puzzle.mines.every((mine, cell) => mine || known[cell] === false)) return { hardSteps }
    const step = nextStep(visibleClues(puzzle, i => known[i] === false), known, maxTier)
    if (!step) return null
    if (step.tier === 2) hardSteps += 1
    step.mines.forEach(cell => { known[cell] = true })
    step.safe.forEach(cell => { if (known[cell] === undefined) open(cell) })
  }
}

function build({ n, mines: count, lines, balances }, random) {
  const middle = [Math.floor((n - 1) / 2), Math.ceil((n - 1) / 2)]
  const start = shuffle(middle, random)[0] * n + shuffle(middle, random)[0]
  const clear = new Set([start, ...neighbours(start, n)])
  const mines = Array(n * n).fill(false)
  shuffle(range(n * n).filter(cell => !clear.has(cell)), random).slice(0, count).forEach(cell => { mines[cell] = true })

  const clues = mines.map((mine, cell) => mine ? null : makeClue('number', cell, neighbours(cell, n), mines))
  // 部分數字換成天平：左右兩邊都要有地雷才有意思
  const canBalance = cell => {
    const row = rowCells(Math.floor(cell / n), n).filter(i => mines[i])
    const left = row.filter(i => i < cell).length
    return clues[cell]?.total && left && left * 2 === row.length
  }
  shuffle(range(n * n).filter(canBalance), random).slice(0, balances).forEach(cell => {
    const cells = rowCells(Math.floor(cell / n), n).filter(i => i !== cell)
    clues[cell] = makeClue('balance', cell, cells, mines, cells.map(i => i < cell ? 1 : -1))
  })
  const allLines = [...range(n).map(i => makeClue('row', i, rowCells(i, n), mines)), ...range(n).map(i => makeClue('col', i, colCells(i, n), mines))]
  return { n, start, mines, clues, lines: shuffle(allLines, random).slice(0, lines), all: makeClue('all', 0, range(n * n), mines) }
}

// options：{ n, mines, lines, balances, maxTier, minHard }。random 可換成固定種子，做出每天相同的題目
export function makeMinefield(options, random = Math.random) {
  for (let tries = 1; ; tries++) {
    // 一直找不到就多給整排線索，確保一定出得了題
    const extra = Math.floor(tries / 60)
    const puzzle = build({ ...options, lines: options.lines + extra }, random)
    if (options.balances && !puzzle.clues.some(clue => clue?.kind === 'balance')) continue
    const solved = solve(puzzle, options.maxTier)
    if (solved && solved.hardSteps >= options.minHard) return { ...puzzle, tries }
  }
}

// 玩家下一步可以推出什麼。flagged 為玩家插的旗子，found 為已踩到的地雷
export function findHint(puzzle, { isOpen, isFlagged, isFound }) {
  const known = puzzle.mines.map((_, cell) => isOpen(cell) ? false : isFound(cell) ? true : undefined)
  const clues = visibleClues(puzzle, isOpen)
  for (;;) {
    const step = nextStep(clues, known, 2)
    if (!step) return null
    const mines = step.mines.filter(cell => !isFlagged(cell))
    if (step.safe.length) return { ...step, mine: false, cells: step.safe }
    if (mines.length) return { ...step, mine: true, cells: mines }
    step.mines.forEach(cell => { known[cell] = true })
  }
}

// 踩到地雷後，說明這一格本來看不看得出來
export function whyMine(puzzle, target, { isOpen, isFound }) {
  const known = puzzle.mines.map((_, cell) => isOpen(cell) ? false : isFound(cell) && cell !== target ? true : undefined)
  const clues = visibleClues(puzzle, isOpen)
  for (;;) {
    const step = nextStep(clues, known, 2)
    if (!step) return null
    if (step.mines.includes(target)) return { ...step, mine: true, cells: [target] }
    step.mines.forEach(cell => { known[cell] = true })
    step.safe.forEach(cell => { known[cell] = false })
  }
}

const clueName = ({ kind, index, total }) => ({
  number: `數字「${total}」`,
  row: `第 ${index + 1} 橫排的「${total}」`,
  col: `第 ${index + 1} 直排的「${total}」`,
  balance: '天平',
  all: '地雷總數',
}[kind])

export function explain({ tier, sources: [a, b], mine }) {
  const answer = mine ? '一定是地雷' : '一定安全'
  if (tier === 1) {
    const name = clueName(a.clue)
    if (a.clue.kind === 'balance') return `天平左右兩邊的地雷要一樣多，比一比，發光的格子${answer}！`
    if (mine) return `${name}還差 ${a.rest} 顆，剛好只剩 ${a.terms.size} 格，所以${answer}！`
    return a.clue.total ? `${name}的地雷都找到了，剩下的格子${answer}！` : `${name}代表沒有地雷，所以${answer}！`
  }
  if (a.clue.kind === 'balance' || b.clue.kind === 'balance') return `把${clueName(a.clue)}和${clueName(b.clue)}一起看，發光的格子${answer}！`
  const [big, small] = a.rest >= b.rest ? [a, b] : [b, a]
  const gap = big.rest - small.rest
  return `${clueName(big.clue)}和${clueName(small.clue)}有重疊，${gap ? `還差的地雷多 ${gap} 顆` : '還差的地雷一樣多'}，所以發光的格子${answer}！`
}
