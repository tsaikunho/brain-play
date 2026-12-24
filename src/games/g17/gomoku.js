// 技能五子棋：規則、電腦對手、提示與賽後分析。
//
// 局面 { board, cards }：board 為 SIZE×SIZE 的一維陣列（EMPTY / YOU / FOE / ROCK），
//   cards[玩家] 為還沒用過的技能卡。每回合只能下一子，或用一張技能卡。
// 動作 { type:'place', cell } | { type:'move', from, to } | { type:'rock', cells:[a, b] } | { type:'rotate', center }
import { randInt } from '../../shared/random'

export const SIZE = 9
export const [EMPTY, YOU, FOE, ROCK] = [0, 1, 2, 3]
export const CARDS = ['move', 'rock', 'rotate']
const WIN = 100000
const other = player => 3 - player
const rowOf = cell => Math.floor(cell / SIZE)
const colOf = cell => cell % SIZE
const inside = (row, col) => row >= 0 && col >= 0 && row < SIZE && col < SIZE

// 所有可能連成五顆的線，每 5 個數字一組
const lines = []
for (let row = 0; row < SIZE; row++) {
  for (let col = 0; col < SIZE; col++) {
    for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
      if (inside(row + dr * 4, col + dc * 4)) for (let i = 0; i < 5; i++) lines.push((row + dr * i) * SIZE + col + dc * i)
    }
  }
}
const around = (cell, far) => {
  const list = []
  for (let dr = -far; dr <= far; dr++) for (let dc = -far; dc <= far; dc++) if ((dr || dc) && inside(rowOf(cell) + dr, colOf(cell) + dc)) list.push(cell + dr * SIZE + dc)
  return list
}
const nextTo = Array.from({ length: SIZE * SIZE }, (_, cell) => around(cell, 1))
const nearby = Array.from({ length: SIZE * SIZE }, (_, cell) => around(cell, 2))
export const neighbours = cell => nextTo[cell]

// 轉動以 center 為中心的 3×3，順時針 90 度
export const area = center => [center - SIZE - 1, center - SIZE, center - SIZE + 1, center - 1, center, center + 1, center + SIZE - 1, center + SIZE, center + SIZE + 1]
export const clampCenter = cell => Math.min(SIZE - 2, Math.max(1, rowOf(cell))) * SIZE + Math.min(SIZE - 2, Math.max(1, colOf(cell)))
const TURN = [6, 3, 0, 7, 4, 1, 8, 5, 2] // 新的第 i 格來自原本的第 TURN[i] 格

export function apply({ board, cards }, player, action) {
  const next = board.slice()
  if (action.type === 'place') next[action.cell] = player
  else if (action.type === 'move') { next[action.to] = board[action.from]; next[action.from] = EMPTY }
  else if (action.type === 'rock') action.cells.forEach(cell => { next[cell] = ROCK })
  else { const cells = area(action.center); cells.forEach((cell, i) => { next[cell] = board[cells[TURN[i]]] }) }
  if (action.type === 'place') return { board: next, cards }
  return { board: next, cards: { ...cards, [player]: cards[player].filter(card => card !== action.type) } }
}

// 這一步動到的格子，用來標示
export function touched(action) {
  return { place: () => [action.cell], move: () => [action.from, action.to], rock: () => action.cells, rotate: () => area(action.center) }[action.type]()
}

// 連成五顆的格子；沒有就回傳 null
export function findFive(board, player) {
  for (let i = 0; i < lines.length; i += 5) {
    const line = lines.slice(i, i + 5)
    if (line.every(cell => board[cell] === player)) return line
  }
  return null
}
// 動作結束後的勝負：雙方同時連成五顆時，由動手的一方獲勝
export function winnerAfter(board, player) {
  return findFive(board, player) ? player : findFive(board, other(player)) ? other(player) : null
}

// 棋盤下滿就是平手
export const isFull = board => !board.includes(EMPTY)

const WEIGHT = [0, 1, 9, 60, 260]
const CARD_VALUE = 70 // 留著技能卡的價值，讓電腦不會亂用
let evaluated = 0

// player 剛動完、換對手時的局面分數（以 player 的角度）
function evaluate(state, player) {
  evaluated++
  const { board, cards } = state
  const foe = other(player)
  let score = (cards[player].length - cards[foe].length) * CARD_VALUE
  let foeFive = false
  let foeFour = false
  let mine = -1 // 我方可以連成五顆的格子
  let double = false
  for (let i = 0; i < lines.length; i += 5) {
    let a = 0
    let b = 0
    let empty = -1
    let rock = false
    for (let k = i; k < i + 5; k++) {
      const stone = board[lines[k]]
      if (stone === player) a++
      else if (stone === foe) b++
      else if (stone === ROCK) { rock = true; break }
      else empty = lines[k]
    }
    if (rock || (a && b)) continue
    if (a === 5) return WIN
    if (b === 5) foeFive = true
    else if (b === 4) foeFour = true
    else if (a === 4) { if (mine >= 0 && mine !== empty) double = true; mine = empty }
    score += WEIGHT[a] - WEIGHT[b] * 1.15
  }
  if (foeFive) return -WIN
  if (foeFour) return score - WIN / 2 // 對手下一步就能贏
  return score + (double ? 4000 / (1 + cards[foe].length) : 0)
}

// 對 player 最有發展的空格，由好到壞
function hotCells(board, player, limit) {
  const heat = new Map()
  for (let i = 0; i < lines.length; i += 5) {
    const line = lines.slice(i, i + 5)
    const count = line.filter(cell => board[cell] === player).length
    if (count < 2 || line.some(cell => board[cell] !== player && board[cell] !== EMPTY)) continue
    line.forEach(cell => { if (board[cell] === EMPTY) heat.set(cell, (heat.get(cell) || 0) + WEIGHT[count]) })
  }
  return [...heat].sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, limit).map(item => item[0])
}

function listActions({ board, cards }, player, useCards = true) {
  const actions = []
  const stones = []
  const seen = new Set()
  board.forEach((stone, cell) => { if (stone === YOU || stone === FOE) stones.push(cell) })
  for (const stone of stones) for (const cell of nearby[stone]) if (board[cell] === EMPTY && !seen.has(cell)) { seen.add(cell); actions.push({ type: 'place', cell }) }
  if (!stones.length) return [{ type: 'place', cell: 40 }]
  if (!actions.length) board.forEach((stone, cell) => { if (stone === EMPTY) actions.push({ type: 'place', cell }) })
  if (!useCards || stones.length < 5) return actions
  if (cards[player].includes('move')) for (const from of stones) for (const to of nextTo[from]) if (board[to] === EMPTY) actions.push({ type: 'move', from, to })
  if (cards[player].includes('rock')) {
    const hot = hotCells(board, other(player), 5)
    hot.forEach((a, i) => hot.slice(i + 1).forEach(b => actions.push({ type: 'rock', cells: [a, b] })))
  }
  if (cards[player].includes('rotate')) {
    for (let row = 1; row < SIZE - 1; row++) for (let col = 1; col < SIZE - 1; col++) {
      const center = row * SIZE + col
      if (area(center).some(cell => board[cell] !== EMPTY && cell !== center)) actions.push({ type: 'rotate', center })
    }
  }
  return actions
}

function rank(state, player, useCards) {
  return listActions(state, player, useCards)
    .map(action => { const next = apply(state, player, action); return { action, next, value: evaluate(next, player) } })
    .sort((a, b) => b.value - a.value)
}

function negamax(state, player, depth, alpha, beta, width, limit) {
  const ranked = rank(state, player)
  if (!ranked.length) return 0
  if (depth <= 1 || Math.abs(ranked[0].value) >= WIN || evaluated > limit) return ranked[0].value
  let best = -Infinity
  for (const { next, value } of ranked.slice(0, width)) {
    const deep = value <= -WIN ? value : -negamax(next, other(player), depth - 1, -beta, -alpha, width, limit)
    if (deep > best) best = deep
    if (best > alpha) alpha = best
    if (alpha >= beta) break
  }
  return best * 0.999 // 一樣會贏的話，越快越好
}

// 逐層加深，用「評估次數」而不是時間當上限，所以同一局面每次結果都相同
export function think(state, player, { depth = 2, width = 10, budget = 20000, useCards = true } = {}) {
  evaluated = 0
  let ranked = rank(state, player, useCards)
  if (!ranked.length) return null
  for (let level = 2; level <= depth && ranked[0].value < WIN && evaluated < budget; level++) {
    let alpha = -Infinity
    const deeper = []
    for (const item of ranked.slice(0, width)) {
      const value = item.value <= -WIN ? item.value : -negamax(item.next, other(player), level - 1, -Infinity, -alpha, width, budget)
      if (evaluated > budget && deeper.length) break
      deeper.push({ ...item, value })
      alpha = Math.max(alpha, value)
    }
    // 這一層沒算完就不採用
    if (deeper.length < Math.min(width, ranked.length)) break
    deeper.sort((a, b) => b.value - a.value)
    ranked = [...deeper, ...ranked.slice(width)]
  }
  return ranked[0]
}

// 電腦選一步。slip 為分心的機率：只顧自己，不管對手
export function chooseMove(state, { slip = 0, ...options }, random = Math.random) {
  if (random() < slip) {
    const free = rank(state, FOE, false)
    const pick = free.filter(item => item.value < WIN).slice(0, 6)
    if (free[0].value < WIN && pick.length) return pick[randInt(0, pick.length - 1, random)].action
  }
  return think(state, FOE, options)?.action ?? null
}

// 開局的石頭：兩兩對稱，不放在中間 3×3
export function makeStart(random = Math.random) {
  const board = Array(SIZE * SIZE).fill(EMPTY)
  while (board.filter(stone => stone === ROCK).length < 4) {
    const cell = randInt(0, SIZE * SIZE - 1, random)
    if (Math.abs(rowOf(cell) - 4) <= 1 && Math.abs(colOf(cell) - 4) <= 1) continue
    board[cell] = ROCK
    board[SIZE * SIZE - 1 - cell] = ROCK
  }
  return { board, cards: { [YOU]: [...CARDS], [FOE]: [...CARDS] } }
}

// 再下一子就能連成五顆的格子
function finishing(board, player) {
  const cells = new Set()
  for (let i = 0; i < lines.length; i += 5) {
    const line = lines.slice(i, i + 5)
    if (line.filter(cell => board[cell] === player).length !== 4) continue
    const last = line.find(cell => board[cell] !== player)
    if (board[last] === EMPTY) cells.add(last)
  }
  return cells
}
// 再下一子就能同時做出兩個「差一顆」
function canFork(board, player) {
  return hotCells(board, player, 12).some(cell => {
    const next = board.slice()
    next[cell] = player
    return finishing(next, player).size >= 2
  })
}

// 說明這一步好在哪裡（以 player 的角度，foeName 為對手的稱呼）
export function reasonFor(state, player, action, foeName) {
  const foe = other(player)
  const after = apply(state, player, action).board
  if (findFive(after, player)) return '可以直接連成五顆'
  const mine = finishing(after, player).size
  if (finishing(state.board, foe).size && !finishing(after, foe).size) return `可以擋住${foeName}快連成的五顆`
  if (mine >= 2) return `一次做出兩個威脅，${foeName}很難全部擋住`
  if (canFork(state.board, foe) && !canFork(after, foe)) return `可以先擋住${foeName}的活三，不然會越來越難擋`
  if (mine === 1) return `連成四顆，逼${foeName}來擋`
  if (canFork(after, player)) return '做出活三，下一步就能有兩個威脅'
  return action.type === 'place' ? '這裡可以往好幾個方向發展' : `可以打亂${foeName}的排列`
}

export const cardNames = { move: '移一子', rock: '放石頭', rotate: '轉一轉' }
export const actionName = action => action.type === 'place' ? '下在發光的格子' : `用「${cardNames[action.type]}」`

// 找出關鍵的一手。history 為 [{ state, player, action }]（state 是動作前的局面）
// 輸：和最佳下法差最多的一手；贏：讓局面變好最多的一手。每次分析一手就交回控制權，畫面不會卡住
export async function findKeyMove(history, won, rest = () => Promise.resolve()) {
  const clamp = value => Math.max(-5000, Math.min(5000, value))
  let key = null
  let before = 0
  const turns = history.map((item, index) => ({ ...item, index })).filter(item => item.player === YOU).slice(-14)
  for (const { state, action, index } of turns) {
    await rest()
    const next = apply(state, YOU, action)
    const winner = winnerAfter(next.board, YOU)
    if (won && winner === YOU && key) break // 最後連成五顆那一手不用說明
    const reply = winner ? null : think(next, FOE, { depth: 2, budget: 12000 })
    const played = winner ? (winner === YOU ? 5000 : -5000) : clamp(-(reply?.value ?? 0))
    if (won) {
      const gain = played - before
      if (!key || gain > key.gain) key = { index, gain, better: null }
      before = played
    } else {
      const best = think(state, YOU, { depth: 3, budget: 12000 })
      const gain = clamp(best.value) - played
      if (JSON.stringify(best.action) !== JSON.stringify(action) && (!key || gain > key.gain)) key = { index, gain, better: best.action }
    }
  }
  return !won && key?.gain < 40 ? null : key // 沒有明顯失誤
}

export const levels = {
  easy: { depth: 1, slip: 0.35 },
  normal: { depth: 2, budget: 15000, slip: 0.08 },
  hard: { depth: 4, budget: 90000 },
}
