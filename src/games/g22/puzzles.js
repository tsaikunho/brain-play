// 躲躲獸出的動腦小題。每題 { prompt, show:[文字], options:[文字], answer: 第幾個, why }，只有一個正確答案。
import { pick, randInt, shuffle } from '../../shared/random'

const shapes = ['●', '▲', '■', '★', '◆']
const things = ['蘋果', '西瓜', '香蕉', '鳳梨', '橘子', '草莓']

// 由正確答案與錯誤答案組成選項
function choices(right, wrongs, random) {
  const options = shuffle([right, ...wrongs], random).map(String)
  return { options, answer: options.indexOf(String(right)) }
}
// 正確答案附近的三個數字
function near(right, random, gaps = [1, 2, 3, 4]) {
  const list = shuffle(gaps, random).map(gap => (random() < 0.5 && right - gap >= 0 ? right - gap : right + gap))
  return [...new Set(list)].slice(0, 3)
}

// 找數字規律
function numbers(level, random) {
  let step, list, why
  if (level === 2 && random() < 0.5) { // 間隔一次比一次大
    const start = randInt(1, 9, random)
    step = randInt(1, 3, random)
    list = [start]
    for (let i = 0; i < 5; i++) list.push(list[i] + step + i)
    why = `每次多加 1：先加 ${step}，再加 ${step + 1}、${step + 2}……`
  } else if (level === 2) { // 兩種加法輪流
    const a = randInt(2, 6, random), b = pick([1, 2, 3, 4, 5, 6, 7, 8].filter(v => v !== a), random)
    list = [randInt(1, 12, random)]
    for (let i = 0; i < 5; i++) list.push(list[i] + (i % 2 ? b : a))
    why = `加 ${a}、加 ${b} 輪流`
  } else {
    step = level ? randInt(3, 9, random) : randInt(1, 3, random)
    const down = level > 0 && random() < 0.4
    const start = down ? step * 4 + randInt(1, 15, random) : randInt(1, level ? 15 : 6, random)
    list = Array.from({ length: 5 }, (_, i) => start + (down ? -step : step) * i)
    why = `每次${down ? '少' : '多'} ${step}`
  }
  const right = list.at(-1)
  return { type: 'numbers', prompt: '找出規律，「？」是多少？', show: [...list.slice(0, -1).map(String), '？'], ...choices(right, near(right, random), random), why: `${why}，所以是 ${right}！` }
}

// 找圖形規律：同一組圖形一直重複
function pattern(level, random) {
  const [a, b, c, d] = shuffle(shapes, random)
  const unit = pick([[[a, b], [a, a, b], [a, b, b]], [[a, b, c], [a, a, b, c], [a, b, c, b]], [[a, b, a, c], [a, b, b, c, a], [a, b, c, d], [a, a, b, c, c]]][level], random)
  const length = unit.length * 2 + randInt(0, unit.length - 1, random) + 1 // 至少完整看到兩次
  const list = Array.from({ length }, (_, i) => unit[i % unit.length])
  const right = list.at(-1)
  return { type: 'pattern', prompt: '圖形照順序重複，「？」是哪一個？', show: [...list.slice(0, -1), '？'], ...choices(right, shuffle(shapes.filter(s => s !== right), random).slice(0, 3), random), why: `「${unit.join('')}」一直重複，所以是 ${right}！` }
}

// 找出不合規則的數字
function oddOne(level, random) {
  const base = level ? pick(level === 1 ? [3, 5] : [4, 6, 7], random) : 2
  const goods = shuffle(Array.from({ length: 9 }, (_, i) => base * (i + 1)), random).slice(0, 3)
  const right = base * randInt(1, 8, random) + randInt(1, base - 1, random)
  const rule = base === 2 ? '雙數' : `${base} 的倍數`
  return { type: 'odd', prompt: `哪一個不是${base === 2 ? '' : ' '}${rule}？`, show: [], ...choices(right, goods, random), why: `其他都是${base === 2 ? '' : ' '}${rule}，只有 ${right} 不是！` }
}

// 比輕重：由幾句話排出順序
function weights(level, random) {
  const order = shuffle(things, random).slice(0, level ? 4 : 3) // 由重到輕
  const say = i => (level && random() < 0.5 ? `${order[i + 1]}比${order[i]}輕` : `${order[i]}比${order[i + 1]}重`)
  const lines = order.slice(1).map((_, i) => say(i))
  const ask = pick(level === 2 ? [[1, '第二重'], [2, '第三重']] : [[0, '最重'], [order.length - 1, '最輕']], random)
  const right = order[ask[0]]
  return { type: 'weights', prompt: `${ask[1]}的是哪一個？`, show: level ? shuffle(lines, random) : lines, words: true, ...choices(right, order.filter(t => t !== right), random), why: `由重到輕是 ${order.join('、')}！` }
}

const makers = [numbers, pattern, oddOne, weights]

// level：0 簡單、1 普通、2 困難；avoid 為上一題的類型，不會連續出同一種
export function makePuzzle(level, avoid, random = Math.random) {
  for (;;) {
    const puzzle = pick(makers, random)(level, random)
    if (puzzle.type !== avoid) return puzzle
  }
}
