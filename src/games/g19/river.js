// 程式青蛙：過河模擬、出題與提示。
// 時間以「步」計算：青蛙每做一個動作，車子和木頭也同時移動一次，所以結果完全可以推算。
//
// 關卡 { lanes, start, goals, slots, commands }
//   lanes 由下往上排列：{ kind:'road'|'river'|'grass', dir:1|-1, speed, items:[{ x, len }] }
//   第 0 列是起點岸邊，最後一列（lanes.length + 1）是對岸；goals 為對岸可以停的欄。
import { pick, randInt } from '../../shared/random'

export const WIDTH = 7
export const MAX_STEPS = 24 // 重複疊很多次時，最多執行的步數

const mod = value => ((value % WIDTH) + WIDTH) % WIDTH
const covers = (lane, col, shift) => lane.items.some(item => mod(col - item.x - lane.dir * shift) < item.len)
export const isCovered = (lane, col, time) => covers(lane, col, lane.speed * time)

// 執行一個動作。spot = { row, col, time }，回傳新的 spot；fail 為失敗原因，won 為抵達對岸
export function advance(level, spot, move) {
  const from = level.lanes[spot.row - 1]
  const jump = move === 'jump'
  const side = { left: -1, right: 1 }[move] || 0
  const carried = !jump && from?.kind === 'river' ? from.dir * from.speed : 0
  const next = { row: spot.row + (jump ? 1 : 0), col: spot.col + side + carried, time: spot.time + 1 }

  if (next.col < 0 || next.col >= WIDTH) return { ...next, fail: carried ? 'drift' : 'edge' }
  if (next.row > level.lanes.length) return level.goals.includes(next.col) ? { ...next, won: true } : { ...next, fail: 'bank' }
  const lane = level.lanes[next.row - 1]
  if (lane?.kind === 'river' && !isCovered(lane, next.col, next.time)) return { ...next, fail: 'water' }
  if (lane?.kind === 'road') {
    let hit = isCovered(lane, next.col, next.time)
    if (!jump) {
      // 留在馬路上時，車子中途經過或迎面交會也算撞到
      for (let i = 1; i < lane.speed; i++) hit ||= covers(lane, next.col, lane.speed * spot.time + i)
      hit ||= side === -lane.dir && isCovered(lane, next.col, spot.time)
    }
    if (hit) return { ...next, fail: 'car' }
  }
  return next
}

const startSpot = level => ({ row: 0, col: level.start, time: 0 })

// 把指令展開成動作；「重複」會把它前面的動作整個再做一遍
export function expand(program) {
  const moves = []
  program.forEach((command, slot) => {
    if (command === 'repeat') moves.push(...moves.map(item => ({ ...item, slot })))
    else moves.push({ move: command, slot, source: slot })
  })
  return moves.slice(0, MAX_STEPS)
}

// 執行整個程式：frames 為每一步的位置，fail 為 null 代表成功
export function run(level, program) {
  let spot = startSpot(level)
  const frames = []
  for (const item of expand(program)) {
    spot = advance(level, spot, item.move)
    frames.push({ ...item, ...spot })
    if (spot.won) return { frames, fail: null }
    if (spot.fail) return { frames, fail: spot.fail }
  }
  return { frames, fail: 'unfinished' }
}

// 從 prefix 接下去，找出最短的解；找不到回傳 null
export function solve(level, prefix = [], limit = level.slots) {
  if (prefix.length > limit) return null
  const base = run(level, prefix)
  if (!base.fail) return prefix
  if (base.fail !== 'unfinished') return null

  function search(program, moves, spot, left) {
    for (const command of level.commands) {
      const added = command === 'repeat' ? moves : [command]
      if (!added.length || moves.length + added.length > MAX_STEPS) continue
      let now = spot
      for (const move of added) {
        now = advance(level, now, move)
        if (now.won || now.fail) break
      }
      if (now.fail) continue
      const next = [...program, command]
      if (now.won) return next
      const found = left > 1 && search(next, [...moves, ...added], now, left - 1)
      if (found) return found
    }
    return null
  }
  const moves = expand(prefix).map(item => item.move)
  const spot = base.frames.at(-1) || startSpot(level)
  for (let depth = 1; depth <= limit - prefix.length; depth++) {
    const found = search(prefix, moves, spot, depth)
    if (found) return found
  }
  return null
}

function makeLane(kind, spec, random) {
  const dir = random() < 0.5 ? 1 : -1
  if (kind === 'grass') return { kind, dir, speed: 0, items: [] }
  const river = kind === 'river'
  const first = randInt(0, WIDTH - 1, random)
  const lens = river ? [randInt(2, 3, random), 2] : pick([[1, 1], [2, 1], [2]], random)
  // 兩個物件中間至少留一格空隙
  const items = [{ x: first, len: lens[0] }]
  if (lens[1]) items.push({ x: mod(first + lens[0] + randInt(1, WIDTH - lens[0] - lens[1] - 1, random)), len: lens[1] })
  return { kind, dir, speed: river ? 1 : randInt(1, spec.maxSpeed, random), items }
}

// spec = { kinds:[...], commands, minSlots, maxSlots, spare, maxSpeed, pads, need }
//   kinds 會打亂順序；spare 為比最短解多給的格數；pads 為荷葉數（0 代表整排都能停）；need 為解法一定要用到的指令
export function makeLevel(spec, random = Math.random) {
  for (let tries = 1; ; tries++) {
    const kinds = [...spec.kinds]
    for (let i = kinds.length - 1; i > 0; i--) {
      const j = randInt(0, i, random)
      ;[kinds[i], kinds[j]] = [kinds[j], kinds[i]]
    }
    const cols = Array.from({ length: WIDTH }, (_, i) => i)
    const goals = spec.pads ? Array.from({ length: spec.pads }, () => randInt(0, WIDTH - 1, random)) : cols
    const level = {
      lanes: kinds.map(kind => makeLane(kind, spec, random)),
      start: randInt(2, WIDTH - 3, random),
      goals: [...new Set(goals)],
      commands: spec.commands,
      slots: spec.maxSlots,
      tries,
    }
    // 草地在最上或最下面就沒有作用
    if (kinds[0] === 'grass' || kinds.at(-1) === 'grass') continue
    const answer = solve(level)
    if (!answer || answer.length < spec.minSlots) continue
    // 不能一路往前跳就過關，而且指定的指令缺一不可
    const without = command => solve({ ...level, commands: spec.commands.filter(item => item !== command) })
    if (answer.every(command => command === 'jump' || command === 'repeat')) continue
    if (spec.need.some(needs => (needs === 'side'
      ? solve({ ...level, commands: spec.commands.filter(item => item !== 'left' && item !== 'right') })
      : without(needs)))) continue
    level.slots = Math.min(spec.maxSlots, answer.length + spec.spare)
    return level
  }
}

export const names = { jump: '跳', wait: '等', left: '左', right: '右', repeat: '重複' }

const reasons = {
  car: jump => `會被${jump ? '前面' : '這條路'}的車子撞到`,
  water: jump => `${jump ? '前面' : '腳下'}沒有木頭，會掉進水裡`,
  drift: () => '會被木頭載出畫面',
  edge: () => '會走出邊界',
  bank: () => '對岸那裡沒有荷葉',
}

// 提示：保留前面還有救的指令，指出下一個該放什麼，並說明原因。
// 回傳 { slot, command, text }；command 為 null 代表程式已經正確
export function findHint(level, program) {
  let keep = program.length
  let answer = null
  for (; keep >= 0; keep--) {
    answer = solve(level, program.slice(0, keep))
    if (answer) break
  }
  if (answer.length === keep) return { slot: null, command: null, text: '這樣就對了，按「執行」出發吧！' }

  const command = answer[keep]
  const { frames } = run(level, program.slice(0, keep))
  const spot = frames.at(-1) || startSpot(level)
  const why = move => {
    const next = advance(level, spot, move)
    return next.fail ? reasons[next.fail](move === 'jump') : ''
  }
  const jumpFails = why('jump')
  const waitFails = why('wait')
  let reason
  if (command === 'repeat') reason = '前面的動作剛好可以整個再做一遍'
  else if (command === 'jump') reason = waitFails ? `再等下去的話，${waitFails}` : '現在前面剛好安全'
  else if (jumpFails) reason = `現在往前跳的話，${jumpFails}`
  else reason = command === 'wait' ? '現在跳過去，之後會卡住' : '要先對準後面的路'
  return { slot: keep, command, text: `第 ${keep + 1} 個指令放「${names[command]}」：${reason}！` }
}

export function explainFail(fail, frame) {
  const at = frame ? `第 ${frame.slot + 1} 個指令` : ''
  return {
    car: () => `${at}時被車子撞到了！想想看，要早一步還是晚一步？`,
    water: () => `${at}時掉進水裡了！那一刻木頭不在那裡。`,
    drift: () => `${at}時被木頭載出畫面了！要早點跳走喔。`,
    edge: () => `${at}走出邊界了！換個方向試試。`,
    bank: () => '差一點！對岸只有荷葉可以停，要對準再跳。',
    unfinished: () => '指令做完了，還沒到對岸。再加一些，或用別的排法！',
  }[fail]()
}

const basic = ['jump', 'wait']
const withRepeat = [...basic, 'repeat']
const all = ['jump', 'wait', 'left', 'right', 'repeat']
const [R, V, G] = ['road', 'river', 'grass']
// 每局三關，逐關變難
export const specs = {
  easy: [
    { kinds: [R, R], commands: basic, minSlots: 4, maxSlots: 5, spare: 1, maxSpeed: 1, pads: 0, need: [] },
    { kinds: [R, R, G], commands: basic, minSlots: 5, maxSlots: 6, spare: 1, maxSpeed: 1, pads: 0, need: [] },
    { kinds: [R, V, R], commands: basic, minSlots: 5, maxSlots: 6, spare: 0, maxSpeed: 1, pads: 0, need: [] },
  ],
  normal: [
    { kinds: [R, R, R], commands: withRepeat, minSlots: 3, maxSlots: 4, spare: 0, maxSpeed: 2, pads: 0, need: ['repeat'] },
    { kinds: [R, R, V, G], commands: withRepeat, minSlots: 4, maxSlots: 5, spare: 0, maxSpeed: 2, pads: 0, need: ['repeat'] },
    { kinds: [R, R, V, V, R], commands: withRepeat, minSlots: 4, maxSlots: 5, spare: 0, maxSpeed: 2, pads: 0, need: ['repeat'] },
  ],
  hard: [
    { kinds: [R, V, R], commands: all, minSlots: 4, maxSlots: 6, spare: 0, maxSpeed: 2, pads: 2, need: ['side'] },
    { kinds: [R, V, R, V], commands: all, minSlots: 5, maxSlots: 6, spare: 0, maxSpeed: 2, pads: 2, need: ['side', 'repeat'] },
    { kinds: [R, V, R, V, R, G], commands: all, minSlots: 5, maxSlots: 6, spare: 0, maxSpeed: 2, pads: 2, need: ['side', 'repeat'] },
  ],
}
export const makeRound = (difficulty, random) => specs[difficulty].map(spec => makeLevel(spec, random))
