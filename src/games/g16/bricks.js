// 三球清磚：球的飛行、出題與提示。
// 球是一個點，在 WIDTH×HEIGHT 的格子裡直線飛行，碰到牆壁或磚塊就反彈，回到底線才結束。
// 角度固定以 5 度為一格，同樣的角度一定得到同樣的結果，所以可以推算，也能確認每一關都有解。
//
// 關卡 { grid, launch, answer }；局面 { grid, launch }，launch 為下一球的發射欄（上一球落下的地方）
//   grid 每格為 ''（空的）或磚塊：
//   'b1' 一般磚  'b2' 要打兩次  's' 分裂磚  '/' '\' 鏡子（不會破，球從裡面轉彎）  'n1'～ 數字磚（要照順序打）
import { pick, shuffle } from '../../shared/random'

export const WIDTH = 7
export const HEIGHT = 9
export const BALLS = 3
export const ANGLES = [] // 由左到右：160 度最左、20 度最右
for (let angle = 160; angle >= 20; angle -= 5) if (Math.abs(angle - 90) > 5) ANGLES.push(angle)
const MAX_TIME = 130 // 飛太久就算結束，避免在鏡子之間轉個不停

export const isMirror = brick => brick === '/' || brick === '\\'
export const bricksLeft = grid => grid.reduce((sum, brick) => sum + (brick && !isMirror(brick) ? 1 : 0), 0)
export const nextNumber = grid => Math.min(...grid.filter(brick => brick?.[0] === 'n').map(brick => Number(brick.slice(1))))

// 發射一球。decide(cell, falling) 只在出題時使用：球第一次進入某一格時，決定那裡要放什麼
// 回傳 { grid, launch, paths, hits, broken, lost }
//   paths 每顆球的轉折點 [{ x, y, time }]；hits 為 [{ time, cell, brick }]，brick 是打到之後的樣子；lost 代表飛太久
export function shoot(state, angle, { decide, maxBounces = Infinity } = {}) {
  const grid = [...state.grid]
  const radians = (angle * Math.PI) / 180
  const balls = [{ x: state.launch + 0.5, y: HEIGHT, dx: Math.cos(radians), dy: -Math.sin(radians), cx: state.launch, cy: HEIGHT, time: 0, turned: false, bounces: 0 }]
  balls[0].path = [{ x: balls[0].x, y: HEIGHT, time: 0 }]
  const paths = [balls[0].path]
  const hits = []
  let broken = 0
  let launch = state.launch
  let lost = false

  // 這顆球的下一個事件：碰到格線，或格子裡的鏡子
  function plan(ball) {
    const wx = ball.dx > 0 ? (ball.cx + 1 - ball.x) / ball.dx : ball.dx < 0 ? (ball.cx - ball.x) / ball.dx : Infinity
    const wy = ball.dy > 0 ? (ball.cy + 1 - ball.y) / ball.dy : ball.dy < 0 ? (ball.cy - ball.y) / ball.dy : Infinity
    let wait = Math.max(0, Math.min(wx, wy))
    let kind = wx < wy ? 'x' : 'y'
    const brick = ball.cy < HEIGHT ? grid[ball.cy * WIDTH + ball.cx] : ''
    if (isMirror(brick) && !ball.turned) {
      const u = ball.x - ball.cx
      const v = ball.y - ball.cy
      // '\' 為 v = u，'/' 為 v = 1 - u
      const meet = brick === '\\' ? (v - u) / (ball.dx - ball.dy) : (1 - u - v) / (ball.dx + ball.dy)
      if (meet > 1e-9 && meet < wait) { wait = meet; kind = brick }
    }
    ball.next = { at: ball.time + wait, wait, kind }
  }
  plan(balls[0])

  while (balls.length) {
    const ball = balls.reduce((a, b) => (b.next.at < a.next.at ? b : a))
    const { wait, kind } = ball.next
    ball.x += ball.dx * wait
    ball.y += ball.dy * wait
    ball.time += wait
    const mark = () => { ball.bounces++; ball.path.push({ x: ball.x, y: ball.y, time: ball.time }) }
    const stop = () => { mark(); balls.splice(balls.indexOf(ball), 1) }

    if (ball.time > MAX_TIME) { lost = true; stop(); continue }
    if (isMirror(kind)) {
      ;[ball.dx, ball.dy] = kind === '\\' ? [ball.dy, ball.dx] : [-ball.dy, -ball.dx]
      ball.turned = true
      mark()
    } else {
      const sideways = kind === 'x'
      if (sideways) ball.x = ball.dx > 0 ? ball.cx + 1 : ball.cx
      else ball.y = ball.dy > 0 ? ball.cy + 1 : ball.cy
      const nx = ball.cx + (sideways ? Math.sign(ball.dx) : 0)
      const ny = ball.cy + (sideways ? 0 : Math.sign(ball.dy))
      const bounce = () => { if (sideways) ball.dx = -ball.dx; else ball.dy = -ball.dy; ball.turned = false; mark() }
      if (ny >= HEIGHT) {
        // 主球落下的地方，就是下一球的發射點
        if (ball.path === paths[0]) launch = Math.min(WIDTH - 1, Math.max(0, Math.floor(ball.x)))
        stop()
        continue
      }
      if (nx < 0 || nx >= WIDTH || ny < 0) bounce()
      else {
        const cell = ny * WIDTH + nx
        if (decide && grid[cell] === null) grid[cell] = decide(cell, ball.dy > 0)
        const brick = grid[cell]
        if (!brick || isMirror(brick)) { ball.cx = nx; ball.cy = ny; ball.turned = false }
        else {
          const wrong = brick[0] === 'n' && Number(brick.slice(1)) !== nextNumber(grid)
          if (!wrong) {
            grid[cell] = brick === 'b2' ? 'b1' : ''
            if (!grid[cell]) broken++
          }
          bounce()
          hits.push({ time: ball.time, cell, brick: grid[cell], wrong })
          if (brick === 's') {
            // 分裂出一顆左右相反的球
            const twin = { ...ball, dx: sideways ? ball.dx : -ball.dx, dy: sideways ? -ball.dy : ball.dy, path: [{ x: ball.x, y: ball.y, time: ball.time }] }
            paths.push(twin.path)
            balls.push(twin)
            plan(twin)
          }
        }
      }
    }
    if (ball.bounces >= maxBounces) { balls.splice(balls.indexOf(ball), 1); continue }
    plan(ball)
  }
  return { grid, launch, paths, hits, broken, lost }
}

// 用剩下的球數能不能清完；回傳角度陣列，沒有就回傳 null
export function solve(state, balls) {
  if (!bricksLeft(state.grid)) return []
  if (!balls) return null
  const seen = new Set()
  const shots = ANGLES.map(angle => ({ angle, after: shoot(state, angle) })).sort((a, b) => b.after.broken - a.after.broken)
  for (const { angle, after } of shots) {
    if (!bricksLeft(after.grid)) return [angle]
    if (balls === 1) continue
    const key = `${after.launch}|${after.grid}`
    if (seen.has(key)) continue
    seen.add(key)
    const rest = solve(after, balls - 1)
    if (rest) return [angle, ...rest]
  }
  return null
}

// 讓三顆球先飛一遍，邊飛邊決定經過的格子要放什麼，所以照著飛一定能清完
function layOut(spec, random) {
  let grid = Array(WIDTH * HEIGHT).fill(null)
  // 最下面三列留空，讓球有空間飛
  for (let cell = WIDTH * (HEIGHT - 3); cell < grid.length; cell++) grid[cell] = ''
  const launch = 3
  let state = { grid, launch }
  let bag = shuffle([...spec.special], random)
  let number = 0
  let count = 0
  let chosen = {}
  const answer = []
  const need = Math.floor(spec.min / BALLS)
  for (let ball = 0; ball < BALLS; ball++) {
    let found = false
    // 這一球打掉的不夠多，就換個角度重飛
    for (let attempt = 0; attempt < 15 && !found; attempt++) {
      const draft = { bag: [...bag], number, count, chosen: { ...chosen } }
      // 球往下掉時多放一點磚，把球再彈回去
      const decide = (cell, falling) => {
        // 磚塊夠多了就不再放
        if (draft.count >= spec.max || random() > (falling ? 0.6 : 0.3)) return ''
        let brick = draft.bag.length && random() < 0.45 ? draft.bag.pop() : 'b1'
        if (brick === 'n') brick = `n${++draft.number}`
        if (brick === 'm') brick = pick(['/', '\\'], random)
        if (!isMirror(brick)) draft.count++
        draft.chosen[cell] = brick
        return brick
      }
      const angle = pick(ANGLES, random)
      const after = shoot(state, angle, { decide })
      if (after.lost || after.broken < need) continue
      found = true
      state = after
      ;({ bag, number, count, chosen } = draft)
      answer.push(angle)
    }
    if (!found) return null
  }
  if (bag.length) return null
  // 只打到一次的雙層磚，改成一般磚
  state.grid.forEach((brick, cell) => { if (brick === 'b1' && chosen[cell] === 'b2') chosen[cell] = 'b1' })
  grid = grid.map((_, cell) => chosen[cell] || '')
  if (count < spec.min) return null
  return { grid, launch, answer }
}

// spec = { min, max, special:['b2'|'s'|'m'|'n'], greedy }；min、max 為要打掉的磚數範圍
//   greedy 為 true 時，每球都挑打掉最多磚塊的角度反而清不完
export function makeLevel(spec, random = Math.random) {
  for (let tries = 1; ; tries++) {
    const level = layOut(spec, random)
    if (!level) continue
    const start = { grid: level.grid, launch: level.launch }
    // 特殊磚要真的留下來
    if (spec.special.includes('b2') && !level.grid.includes('b2')) continue
    // 兩球就能清完的太簡單（暖身關除外）
    if (!spec.warmup && solve(start, BALLS - 1)) continue
    if (spec.greedy) {
      let now = start
      for (let ball = 0; ball < BALLS; ball++) now = ANGLES.map(angle => shoot(now, angle)).reduce((a, b) => (b.broken > a.broken ? b : a))
      if (!bricksLeft(now.grid)) continue
    }
    return { ...level, tries }
  }
}

// 提示。history 為這一關每一球發射前的局面，最後一個是現在；回傳 { angle, back, text }
export function findHint(level, history) {
  const state = history.at(-1)
  const used = history.length - 1
  const answer = used ? solve(state, BALLS - used) : level.answer
  if (!answer) {
    // 第一球之前一定有解
    let back = 1
    while (back < used && !solve(history[used - back], BALLS - used + back)) back++
    return { angle: null, back, text: `剩下的球清不完了！按「收回」拿回 ${back} 顆球，換個角度試試。` }
  }
  const [angle] = answer
  const after = shoot(state, angle)
  const rest = bricksLeft(after.grid)
  const side = after.launch < state.launch ? '左邊' : after.launch > state.launch ? '右邊' : ''
  const text = rest ? `這一球能打掉 ${after.broken} 塊${side ? `，還會落在${side}，下一球更好打` : '，下一球再打剩下的'}！` : '這一球就能全部清完！'
  return { angle, back: 0, text: `照著黃色虛線瞄準：${text}` }
}

// 每局三關，新磚塊一種一種加入
export const specs = {
  easy: [
    { min: 7, max: 10, special: [], greedy: false, warmup: true },
    { min: 8, max: 11, special: ['b2', 'b2'], greedy: false },
    { min: 9, max: 14, special: ['s'], greedy: false },
  ],
  normal: [
    { min: 9, max: 14, special: ['b2', 's'], greedy: false },
    { min: 9, max: 13, special: ['m', 'm', 's'], greedy: false },
    { min: 10, max: 15, special: ['n', 'n', 'n', 's'], greedy: true },
  ],
  hard: [
    { min: 11, max: 16, special: ['m', 'm', 'b2', 's'], greedy: true },
    { min: 11, max: 16, special: ['n', 'n', 'n', 'm', 's'], greedy: true },
    { min: 11, max: 16, special: ['n', 'n', 'n', 'n', 'm', 'm', 's'], greedy: true },
  ],
}
