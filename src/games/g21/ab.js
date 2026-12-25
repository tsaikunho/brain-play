// 幾A幾B：比對、推理與提示。
// 答案是 length 個不重複的數字。A＝數字和位置都對，B＝數字對、位置不對。
// 猜測與答案都是數字陣列；線索 { guess, a, b }。
import { shuffle } from '../../shared/random'

export const makeSecret = ({ digits, length }, random) => shuffle(digits, random).slice(0, length)

export function compare(secret, guess) {
  let a = 0, b = 0
  guess.forEach((d, i) => {
    if (secret[i] === d) a++
    else if (secret.includes(d)) b++
  })
  return { a, b }
}

// 所有可能的答案
export function allCodes({ digits, length }) {
  let codes = [[]]
  for (let i = 0; i < length; i++) codes = codes.flatMap(code => digits.filter(d => !code.includes(d)).map(d => [...code, d]))
  return codes
}

export function fits(code, clue) {
  const { a, b } = compare(code, clue.guess)
  return a === clue.a && b === clue.b
}

// 這次的猜測和哪一條舊線索不合；都符合就回傳 null
export function findConflict(guess, clues) {
  const i = clues.findIndex(clue => !fits(guess, clue))
  if (i < 0) return null
  const clue = clues[i], now = compare(guess, clue.guess)
  const need = clue.a + clue.b, used = now.a + now.b
  if (need !== used) return { index: i, text: `第 ${i + 1} 次有 ${need} 個數字對，${used ? `但這次用了其中 ${used} 個` : '但這次一個都沒用到'}` }
  return { index: i, text: `和第 ${i + 1} 次的 ${clue.a}A${clue.b}B 比，位置對不起來` }
}

// 一群可能的答案裡，能確定的事：{ type: 'in' | 'out', digit } 或 { type: 'at', digit, pos }
function certain(codes, { digits, length }) {
  if (!codes.length) return []
  const facts = []
  for (const digit of digits) {
    const n = codes.reduce((sum, code) => sum + code.includes(digit), 0)
    if (!n) facts.push({ type: 'out', digit })
    if (n === codes.length) facts.push({ type: 'in', digit })
  }
  for (let pos = 0; pos < length; pos++) {
    const digit = codes[0][pos]
    if (codes.every(code => code[pos] === digit)) facts.push({ type: 'at', digit, pos })
  }
  return facts
}

const factText = ({ type, digit, pos }) => ({ in: `答案一定有 ${digit}`, out: `答案沒有 ${digit}`, at: `第 ${pos + 1} 格一定是 ${digit}` })[type]
const opposite = ({ type, digit, pos }) => ({ in: `沒有 ${digit}`, out: `有 ${digit}`, at: `第 ${pos + 1} 格不是 ${digit}` })[type]

function explain(fact, used, clues, { length }) {
  const names = used.map(i => i + 1).join('、')
  if (used.length === 1) {
    const { a, b } = clues[used[0]]
    if (a + b === 0) return `第 ${names} 次是 0A0B，所以${factText(fact)}！`
    if (a + b === length && fact.type === 'in') return `第 ${names} 次的數字全都對，所以${factText(fact)}！`
  }
  const which = used.length === clues.length && used.length > 2 ? '把全部線索一起看' : `只看第 ${names} 次`
  return `${which}：如果${opposite(fact)}，線索就會矛盾，所以${factText(fact)}！`
}

// 提示：known(fact) 回傳玩家是否已經知道。
// 優先找用最少條線索就能確定、玩家還不知道的事；沒有的話，推薦一個符合所有線索的猜測。
// 回傳 { fact, used, text } 或 { guess, text }
export function findHint(rules, clues, candidates, known) {
  const isNew = fact => !known(fact)
  if (certain(candidates, rules).some(isNew)) {
    const codes = allCodes(rules)
    const groups = [...clues.keys()].map(i => [i])
    for (let i = 0; i < clues.length; i++) for (let j = i + 1; j < clues.length; j++) groups.push([i, j])
    for (const used of groups) {
      const fact = certain(codes.filter(code => used.every(i => fits(code, clues[i]))), rules).find(isNew)
      if (fact) return { fact, used, text: explain(fact, used, clues, rules) }
    }
    const fact = certain(candidates, rules).find(isNew), used = [...clues.keys()]
    return { fact, used, text: explain(fact, used, clues, rules) }
  }
  const guess = bestGuess(candidates)
  return { guess, text: `還不能確定更多數字，試試 ${guess.join('')}：它符合目前所有的線索！` }
}

// 從可能的答案中挑出最能縮小範圍的（取樣計算，避免太慢）
function bestGuess(candidates) {
  const sample = (n) => candidates.filter((_, i) => i % Math.ceil(candidates.length / n) === 0)
  const against = sample(400)
  let best = null, bestScore = Infinity
  for (const guess of sample(40)) {
    const groups = {}
    for (const code of against) { const { a, b } = compare(code, guess); groups[a * 10 + b] = (groups[a * 10 + b] || 0) + 1 }
    const score = Object.values(groups).reduce((sum, n) => sum + n * n, 0)
    if (score < bestScore) { bestScore = score; best = guess }
  }
  return best
}
