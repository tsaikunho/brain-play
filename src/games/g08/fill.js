// 自由拼法（困難）：只看剪影，拼板放得進去、不重疊就算數，填滿就過關。
//
// 所有拼板的頂點都在格點上、邊只有水平、垂直與 45 度，所以把每個方格用兩條對角線切成 4 個小三角形，
// 剪影和拼板就都是「小三角形的集合」，可以精確判斷有沒有重疊或超出。
import { bbox, rotate } from './tangram'

const ROW = 128 // 一列的格數，足夠放下整個畫面
const cellId = (x, y, part) => ((y + 64) * ROW + x + 64) * 4 + part
const shift = (x, y) => (y * ROW + x) * 4
const parts = [[1 / 2, 1 / 6], [5 / 6, 1 / 2], [1 / 2, 5 / 6], [1 / 6, 1 / 2]] // 上、右、下、左的中心
// 相鄰的小三角形：同一方格的左右兩個，以及隔壁方格的一個
const beside = id => {
  const part = id % 4, base = id - part
  return [base + (part + 1) % 4, base + (part + 3) % 4, base + [shift(0, -1) + 2, shift(1, 0) + 3, shift(0, 1), shift(-1, 0) + 1][part]]
}

function inside([x, y], verts) {
  const sides = verts.map(([ax, ay], i) => {
    const [bx, by] = verts[(i + 1) % verts.length]
    return (bx - ax) * (y - ay) - (by - ay) * (x - ax) > 0
  })
  return sides.every(side => side === sides[0])
}
// verts 必須是整數座標
function cellsOf(verts) {
  const box = bbox(verts)
  const cells = []
  for (let y = box.minY; y < box.maxY; y++) {
    for (let x = box.minX; x < box.maxX; x++) parts.forEach(([px, py], part) => { if (inside([x + px, y + py], verts)) cells.push(cellId(x, y, part)) })
  }
  return cells
}

// 某片拼板轉到 rot 時的樣子；以第一個頂點為基準
function shapeOf(base, rot) {
  const local = rotate(base, rot)
  const [ax, ay] = local[0]
  return { anchor: local[0], cells: cellsOf(local.map(([x, y]) => [Math.round(x - ax), Math.round(y - ay)])) }
}

export function makeRegion(slots) {
  const origin = slots[0].verts[0]
  const toGrid = verts => verts.map(([x, y]) => [Math.round(x - origin[0]), Math.round(y - origin[1])])
  return { origin, cells: new Set(slots.flatMap(slot => cellsOf(toGrid(slot.verts)))) }
}
// 還沒被佔用的小三角形
function freeCells(region, placed) {
  const free = new Set(region.cells)
  placed.forEach(piece => locate(region, piece).cells.forEach(cell => free.delete(cell)))
  return free
}
// 拼板現在最接近的格點與佔用的小三角形
function locate(region, piece) {
  const { anchor, cells } = shapeOf(piece.base, piece.rot)
  const x = Math.round(piece.x + anchor[0] - region.origin[0]), y = Math.round(piece.y + anchor[1] - region.origin[1])
  return { x, y, anchor, shape: cells, cells: cells.map(cell => cell + shift(x, y)) }
}
const position = (region, anchor, x, y) => ({ x: region.origin[0] + x - anchor[0], y: region.origin[1] + y - anchor[1] })

export const isOver = (region, piece) => locate(region, piece).cells.some(cell => region.cells.has(cell))

// 找附近放得下的位置；越近越好，邊緣貼得越緊也越好。放不下回傳 null
export function findSpot(region, piece, placed) {
  const free = freeCells(region, placed)
  const { x, y, anchor, shape } = locate(region, piece)
  let best = null
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      const spot = position(region, anchor, x + dx, y + dy)
      const distance = Math.hypot(spot.x - piece.x, spot.y - piece.y)
      if (distance > 1.6) continue
      const cells = shape.map(cell => cell + shift(x + dx, y + dy))
      if (!cells.every(cell => free.has(cell))) continue
      const own = new Set(cells)
      const border = cells.flatMap(beside).filter(cell => !own.has(cell))
      const score = distance - 1.2 * (border.filter(cell => !free.has(cell)).length / border.length)
      if (!best || score < best.score) best = { ...spot, score }
    }
  }
  return best && { x: best.x, y: best.y }
}

// 用剩下的拼板填滿剩下的空間；回傳 Map(拼板 => { rot, x, y })，做不到回傳 null
export function complete(region, placed, rest) {
  const free = freeCells(region, placed)
  const shapes = new Map(rest.map(piece => [piece, [0, 1, 2, 3].map(rot => ({ rot, ...shapeOf(piece.base, rot) }))]))
  const answer = new Map()
  function step(left) {
    if (!left.length) return free.size === 0
    const first = Math.min(...free) // 一定要有一片蓋住最前面的小三角形
    const tried = new Set()
    for (const piece of left) {
      for (const { rot, anchor, cells } of shapes.get(piece)) {
        for (const cell of cells) {
          if (cell % 4 !== first % 4) continue
          const move = first - cell
          const covered = cells.map(c => c + move)
          const key = [...covered].sort((a, b) => a - b).join()
          if (tried.has(key)) continue // 一樣的拼板或轉起來一樣的方向
          tried.add(key)
          if (!covered.every(c => free.has(c))) continue
          covered.forEach(c => free.delete(c))
          const x = ((move / 4) % ROW + ROW + ROW / 2) % ROW - ROW / 2
          answer.set(piece, { rot, ...position(region, anchor, x, (move / 4 - x) / ROW) })
          if (step(left.filter(p => p !== piece))) return true
          answer.delete(piece)
          covered.forEach(c => free.add(c))
        }
      }
    }
    return false
  }
  return step(rest) ? answer : null
}

// 提示：現在的擺法拼得完就直接給答案；拼不完就找出最少要拿開哪幾片
export function rescue(region, pieces) {
  const placed = pieces.filter(piece => piece.placed)
  const rest = pieces.filter(piece => !piece.placed)
  const groups = Array.from({ length: 2 ** placed.length }, (_, mask) => placed.filter((_, i) => mask & (1 << i))).sort((a, b) => a.length - b.length)
  for (const remove of groups) {
    const answer = complete(region, placed.filter(piece => !remove.includes(piece)), [...rest, ...remove])
    if (answer) return { remove, answer }
  }
  return null
}
