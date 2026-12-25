// 七巧板資料：邊長 8 的經典七巧板，座標全在格點上。
// 每個圖形都用 7 片拼板排出，並已確認彼此不重疊。

const SHAPES = {
  L_dn: [[0, 0], [8, 0], [4, 4]], L_up: [[0, 4], [8, 4], [4, 0]], L_rt: [[0, 0], [0, 8], [4, 4]], L_lt: [[4, 0], [4, 8], [0, 4]],
  M_tl: [[0, 0], [4, 0], [0, 4]], M_tr: [[0, 0], [4, 0], [4, 4]], M_br: [[4, 0], [4, 4], [0, 4]], M_bl: [[0, 0], [0, 4], [4, 4]],
  S_dn: [[0, 0], [4, 0], [2, 2]], S_up: [[0, 2], [4, 2], [2, 0]], S_rt: [[0, 0], [0, 4], [2, 2]], S_lt: [[2, 0], [2, 4], [0, 2]],
  Q: [[2, 0], [4, 2], [2, 4], [0, 2]],
  P_a: [[2, 0], [6, 0], [4, 2], [0, 2]], P_b: [[0, 0], [4, 0], [6, 2], [2, 2]], P_c: [[0, 0], [2, 2], [2, 6], [0, 4]], P_d: [[2, 0], [2, 4], [0, 6], [0, 2]],
}

export const COLORS = { L: ['#ef6b6b', '#f39c3d'], M: ['#f5c43a'], S: ['#5aa0e6', '#3fbf9f'], Q: ['#5cbf7a'], P: ['#9b7ad8'] }

export const FIGURES = [
  { name: '正方形', pieces: [['L_dn', 0, 0], ['L_rt', 0, 0], ['M_br', 4, 4], ['S_lt', 6, 0], ['Q', 4, 2], ['S_up', 2, 4], ['P_a', 0, 6]] },
  { name: '小房子', pieces: [['L_up', 0, 0], ['L_dn', 0, 4], ['M_bl', 0, 4], ['S_lt', 6, 4], ['S_up', 4, 6], ['Q', 5, -1], ['P_a', 1, 8]] },
  { name: '聖誕樹', pieces: [['L_up', -2, -4], ['L_rt', 0, 0], ['M_tr', 0, 0], ['S_lt', 2, 4], ['S_up', 0, 6], ['Q', 0, -8], ['P_a', -1, 8]] },
  { name: '箭頭', pieces: [['L_rt', 8, 0], ['L_up', 0, 2], ['M_tl', 0, 2], ['S_lt', 6, 2], ['S_dn', 4, 2], ['P_c', -2, 0], ['Q', -4, 4]] },
  { name: '帆船', pieces: [['L_dn', 0, 8], ['M_bl', 4, 4], ['L_rt', 4, -4], ['S_up', 0, 6], ['S_lt', 2, 4], ['Q', 2, -8], ['P_a', 6, 8]] },
  // 新圖形一律加在最後面：最佳紀錄依順序編號保存
  { name: '貓咪', pieces: [['Q', 0, 4], ['S_rt', 0, 2], ['S_lt', 2, 2], ['L_rt', 2, 8], ['L_up', 2, 12], ['M_tr', -2, 8], ['P_d', 10, 10]] },
  { name: '小魚', pieces: [['L_up', 0, 0], ['L_dn', 0, 4], ['M_tr', 4, 0], ['Q', 8, 2], ['S_lt', 10, 0], ['S_lt', 10, 4], ['P_a', 4, 6]] },
  { name: '狐狸', pieces: [['L_dn', 0, 4], ['M_bl', 0, 0], ['S_lt', 6, 0], ['S_up', 4, 2], ['L_up', 0, 8], ['P_d', 8, 6], ['Q', 8, 2]] },
  { name: '蠟燭', pieces: [['L_rt', 0, 0], ['M_tr', 0, 0], ['S_up', 0, 6], ['S_lt', 2, 4], ['Q', 0, -4], ['L_dn', -2, 8], ['P_a', 4, 8]] },
  { name: '冰淇淋', pieces: [['L_dn', 0, 8], ['L_dn', 0, 4], ['M_bl', 0, 4], ['S_lt', 6, 4], ['S_up', 4, 6], ['Q', 2, 0], ['P_d', 6, -2]] },
  { name: '跳舞的人', pieces: [['Q', 2, 0], ['L_dn', 0, 4], ['L_up', 0, 8], ['S_dn', 0, 12], ['S_dn', 4, 12], ['P_d', 8, -2], ['M_br', -4, 0]] },
  { name: '鯨魚', pieces: [['L_up', 0, 0], ['L_dn', 4, 0], ['M_tl', 0, 0], ['Q', 2, -4], ['S_dn', 4, 4], ['P_d', 12, -6], ['S_lt', 10, -6]] },
  { name: '大山', pieces: [['L_up', 0, 4], ['L_up', 8, 4], ['M_br', 4, 0], ['Q', 6, 4], ['S_dn', 4, 4], ['P_c', 8, 0], ['S_rt', 10, 2]] },
  { name: '潛水艇', pieces: [['L_up', 0, 0], ['L_dn', 4, 0], ['M_br', 8, 0], ['Q', 12, 0], ['P_a', 4, -2], ['S_rt', 6, -6], ['S_dn', 4, 4]] },
  { name: '蘑菇', pieces: [['L_up', 0, 0], ['P_b', 4, 0], ['S_dn', 6, 2], ['S_up', 8, 2], ['L_rt', 4, 4], ['M_tr', 4, 4], ['Q', 6, 8]] },
  { name: '小鴨', pieces: [['L_dn', 0, 8], ['L_up', 4, 8], ['M_tr', 8, 8], ['Q', 0, 4], ['P_d', 12, 4], ['S_dn', -2, 4], ['S_up', 5, 12]] },
]

const centroid = pts => [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length]

export function rotate(points, quarterTurns) {
  let out = points
  for (let k = 0; k < ((quarterTurns % 4) + 4) % 4; k++) out = out.map(([x, y]) => [-y, x])
  return out
}

// 把圖形放進目標區（中心 cx, cy），回傳每個空位與對應拼板
export function buildFigure(figure, cx, cy) {
  const polys = figure.pieces.map(([key, dx, dy]) => SHAPES[key].map(([x, y]) => [x + dx, y + dy]))
  const all = polys.flat()
  const minX = Math.min(...all.map(p => p[0])), maxX = Math.max(...all.map(p => p[0]))
  const minY = Math.min(...all.map(p => p[1])), maxY = Math.max(...all.map(p => p[1]))
  const ox = cx - (minX + maxX) / 2, oy = cy - (minY + maxY) / 2
  const count = {}
  return figure.pieces.map(([key], i) => {
    const type = key[0]
    const verts = polys[i].map(([x, y]) => [x + ox, y + oy])
    const c = centroid(verts)
    const color = COLORS[type][(count[type] = (count[type] ?? -1) + 1) % COLORS[type].length]
    return { id: i, type, color, verts, c, local: verts.map(([x, y]) => [x - c[0], y - c[1]]) }
  })
}

// 拼板目前的頂點與某個空位是否完全吻合（容許些微誤差）
export function matches(localVerts, slotLocal) {
  return localVerts.every(([x, y]) => slotLocal.some(([sx, sy]) => Math.abs(sx - x) < 0.05 && Math.abs(sy - y) < 0.05))
}

export function bbox(points) {
  const xs = points.map(p => p[0]), ys = points.map(p => p[1])
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) }
}
