// 一步一鬼：規則、鬼的個性、出題與提示。
// 你走一步，鬼才走一步。鬼在你動之前就決定好下一步（畫面上的箭頭），所以每一步都能先想清楚。
//
// 關卡 { n, open, start, gems, bells, ghosts }
//   open[格][方向] 為能不能通過；gems / bells 為格子編號；ghosts 為 [{ type, start }]
// 局面 { player, heading, ghosts:[格], gems, bells, frozen }
//   heading 為你上一步的方向；gems / bells 用位元記錄還剩哪些；frozen 為鬼還要停幾步
import { pick, randInt, shuffle } from '../../shared/random'

export const [UP, RIGHT, DOWN, LEFT, STAY] = [0, 1, 2, 3, 4]
export const moveNames = ['上', '右', '下', '左', '原地']
export const FREEZE = 4
const OPPOSITE = [DOWN, LEFT, UP, RIGHT]

export const ghostInfo = {
  chaser: { name: '追追鬼', rule: '一直走最近的路來追你。' },
  guard: { name: '守守鬼', rule: '守在原本的位置，你走到兩步以內才會過來，離開後就回去。' },
  mimic: { name: '學學鬼', rule: '會照著你上一步的方向走，撞到牆就停下來。' },
  blocker: { name: '攔攔鬼', rule: '會跑到你前方兩格的地方攔住你。' },
}

const shift = (cell, dir, n) => cell + [-n, 1, n, -1, 0][dir]
export const step = (level, cell, dir) => dir !== STAY && level.open[cell][dir] ? shift(cell, dir, level.n) : cell

// 任兩格的距離，建立關卡時算好
function measure(level) {
  level.dist = level.open.map((_, from) => {
    const dist = Array(level.open.length).fill(Infinity)
    dist[from] = 0
    const queue = [from]
    for (const cell of queue) {
      for (let dir = 0; dir < 4; dir++) {
        const next = step(level, cell, dir)
        if (dist[next] === Infinity) { dist[next] = dist[cell] + 1; queue.push(next) }
      }
    }
    return dist
  })
  return level
}
// 往目標走最近的一步
function toward(level, from, to) {
  if (from === to) return STAY
  for (let dir = 0; dir < 4; dir++) if (level.open[from][dir] && level.dist[step(level, from, dir)][to] < level.dist[from][to]) return dir
  return STAY
}

// 每隻鬼的下一步
export function intents(level, state) {
  return level.ghosts.map(({ type, start }, i) => {
    if (state.frozen > 0) return STAY
    const at = state.ghosts[i]
    if (type === 'mimic') return state.heading !== STAY && level.open[at][state.heading] ? state.heading : STAY
    if (type === 'guard') return toward(level, at, level.dist[start][state.player] <= 2 ? state.player : start)
    if (type === 'blocker') {
      const ahead = step(level, step(level, state.player, state.heading), state.heading)
      return toward(level, at, at === ahead ? state.player : ahead)
    }
    return toward(level, at, state.player)
  })
}

export const beginState = level => ({
  player: level.start,
  heading: STAY,
  ghosts: level.ghosts.map(ghost => ghost.start),
  gems: (1 << level.gems.length) - 1,
  bells: (1 << level.bells.length) - 1,
  frozen: 0,
})

// 走一步。撞牆回傳 null；caught 為抓到你的鬼的編號，沒有就是 -1
export function advance(level, state, dir) {
  if (dir !== STAY && !level.open[state.player][dir]) return null
  const player = step(level, state.player, dir)
  const plan = intents(level, state)
  const ghosts = state.ghosts.map((at, i) => step(level, at, plan[i]))
  // 走到同一格，或面對面交換位置，都算被抓到
  const caught = state.frozen > 0 ? -1 : ghosts.findIndex((at, i) => at === player || (at === state.player && state.ghosts[i] === player))
  let { gems, bells } = state
  let frozen = Math.max(0, state.frozen - 1)
  if (caught < 0) {
    gems &= ~(1 << level.gems.indexOf(player)) | (level.gems.includes(player) ? 0 : -1)
    const bell = level.bells.indexOf(player)
    if (bell >= 0 && bells & (1 << bell)) { bells &= ~(1 << bell); frozen = FREEZE }
  }
  return { player, heading: dir, ghosts, gems, bells, frozen, caught }
}

const left = (level, state) => level.gems.filter((_, i) => state.gems & (1 << i))
export const gemsLeft = (level, state) => left(level, state).length
const nearest = (level, state) => Math.min(...left(level, state).map(gem => level.dist[state.player][gem]))

// 找一條能拿完寶石又不被抓的路（方向陣列）；每一層只留最有希望的 width 個局面
export function solve(level, state, width = 90, depth = 110) {
  if (!state.gems) return []
  const score = item => gemsLeft(level, item) * 12 + nearest(level, item) - Math.min(6, ...item.ghosts.map(at => level.dist[item.player][at])) * 0.6
  let layer = [{ state, path: null }]
  const seen = new Set()
  for (let turn = 0; turn < depth && layer.length; turn++) {
    const next = []
    for (const node of layer) {
      for (let dir = 0; dir < 5; dir++) {
        const after = advance(level, node.state, dir)
        if (!after || after.caught >= 0) continue
        const item = { state: after, path: { dir, before: node.path } }
        if (!after.gems) {
          const path = []
          for (let p = item.path; p; p = p.before) path.unshift(p.dir)
          return path
        }
        const key = `${after.player},${after.heading},${after.ghosts},${after.gems},${after.bells},${after.frozen}`
        if (seen.has(key)) continue
        seen.add(key)
        item.score = score(after)
        next.push(item)
      }
    }
    next.sort((a, b) => a.score - b.score)
    layer = next.slice(0, width)
  }
  return null
}

// 只顧著拿最近的寶石，不看鬼，會不會被抓
function isCareless(level) {
  let state = beginState(level)
  for (let turn = 0; turn < 80; turn++) {
    const target = left(level, state).sort((a, b) => level.dist[state.player][a] - level.dist[state.player][b])[0]
    state = advance(level, state, toward(level, state.player, target))
    if (state.caught >= 0) return true
    if (!state.gems) return false
  }
  return true
}

// 隨機加牆，但每一格至少留兩個出口，而且全部相通（不會有死路）
function makeWalls(n, amount, random) {
  const total = n * n
  const open = Array.from({ length: total }, (_, cell) => [cell >= n, cell % n < n - 1, cell < total - n, cell % n > 0])
  const edges = []
  open.forEach((dirs, cell) => { if (dirs[RIGHT]) edges.push([cell, RIGHT]); if (dirs[DOWN]) edges.push([cell, DOWN]) })
  const exits = cell => open[cell].filter(Boolean).length
  let count = Math.round(edges.length * amount)
  for (const [cell, dir] of shuffle(edges, random)) {
    if (!count) break
    const next = shift(cell, dir, n)
    if (exits(cell) <= 2 || exits(next) <= 2) continue
    open[cell][dir] = open[next][OPPOSITE[dir]] = false
    if (measure({ n, open }).dist[0].includes(Infinity)) open[cell][dir] = open[next][OPPOSITE[dir]] = true
    else count--
  }
  return open
}

// spec = { n, walls, ghosts:[type], gems, bells, careful }；careful 代表不看鬼亂走一定會被抓
export function makeLevel(spec, random = Math.random) {
  for (let tries = 1; ; tries++) {
    const { n } = spec
    const open = makeWalls(n, spec.walls, random)
    const level = measure({ n, open, tries })
    const cells = shuffle(open.map((_, cell) => cell), random)
    level.start = pick(cells.filter(cell => cell >= n * (n - 1)), random)
    const far = cells.filter(cell => level.dist[level.start][cell] >= Math.min(5, n - 1))
    if (far.length < spec.ghosts.length) continue
    level.ghosts = spec.ghosts.map((type, i) => ({ type, start: far[i] }))
    const free = cells.filter(cell => cell !== level.start && !level.ghosts.some(ghost => ghost.start === cell))
    level.gems = free.slice(0, spec.gems)
    level.bells = free.slice(spec.gems, spec.gems + spec.bells)
    if (spec.careful && !isCareless(level)) continue
    if (solve(level, beginState(level))) return level
  }
}

// 被抓到後，退回最近一個「還有救」的局面，至少退三步
export function rewindTo(level, history) {
  for (let i = Math.max(0, history.length - 3); i > 0; i--) if (solve(level, history[i], 60)) return i
  return 0
}

// 提示：回傳 { path:[方向], text }
export function findHint(level, state) {
  const path = solve(level, state) || solve(level, state, 500)
  const target = left(level, state).sort((a, b) => level.dist[state.player][a] - level.dist[state.player][b])[0]
  const direct = toward(level, state.player, target)
  const caughtBy = dir => {
    const after = advance(level, state, dir)
    return after?.caught >= 0 ? ghostInfo[level.ghosts[after.caught].type].name : null
  }
  if (!path) {
    // 已經被包圍，選一個這一步不會被抓的方向
    const safe = [0, 1, 2, 3, 4].find(dir => advance(level, state, dir)?.caught === -1) ?? STAY
    return { path: [safe], text: `這裡很危險！${safe === STAY ? '先停一步' : `先往${moveNames[safe]}躲`}，再找機會。` }
  }
  const go = path[0] === STAY ? '停一步' : `往${moveNames[path[0]]}走`
  const danger = caughtBy(direct)
  const stay = caughtBy(STAY)
  let reason
  if (path[0] === direct) reason = `寶石在 ${level.dist[state.player][target]} 步外，這條路現在安全`
  else if (danger) reason = `往${moveNames[direct]}會被${danger}抓到`
  else if (!solve(level, advance(level, state, direct))) reason = `往${moveNames[direct]}看起來近，之後會被包圍`
  else if (stay) reason = `停在這裡會被${stay}抓到`
  else reason = '這樣走，鬼比較不容易包圍你'
  return { path: path.slice(0, 3), text: `${go}：${reason}！` }
}

const [C, G, M, B] = ['chaser', 'guard', 'mimic', 'blocker']
// 每局三關，新的鬼一隻一隻加入
export const specs = {
  easy: [
    { n: 5, walls: 0.25, ghosts: [G], gems: 5, bells: 0, careful: false },
    { n: 5, walls: 0.25, ghosts: [C], gems: 5, bells: 1, careful: true },
    { n: 6, walls: 0.3, ghosts: [C, G], gems: 6, bells: 1, careful: true },
  ],
  normal: [
    { n: 6, walls: 0.3, ghosts: [C, M], gems: 7, bells: 1, careful: true },
    { n: 6, walls: 0.33, ghosts: [C, G], gems: 8, bells: 1, careful: true },
    { n: 6, walls: 0.33, ghosts: [C, G, M], gems: 8, bells: 1, careful: true },
  ],
  hard: [
    { n: 7, walls: 0.33, ghosts: [C, B], gems: 9, bells: 1, careful: true },
    { n: 7, walls: 0.35, ghosts: [C, B, G], gems: 9, bells: 1, careful: true },
    { n: 7, walls: 0.35, ghosts: [C, B, G, M], gems: 10, bells: 2, careful: true },
  ],
}
export const makeRound = (difficulty, random) => specs[difficulty].map(spec => makeLevel(spec, random))
