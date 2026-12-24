// 變規則接龍：規則、求解、出題與提示。所有牌都翻開，所以每一局都能靠思考解開。
//
// 牌 id 0～35：點數 1～9、四種花色。牌局 { columns:[[id]], stock:[id], first, rule, hand:[規則], par, answer }
//   columns 每疊最後一張才能拿；par 為目標補牌數（保證做得到），answer 為一組解答
// 局面 { depths:[每疊剩幾張], top, rule, hand:[還能不能用], drawn }
// 動作 { type:'play', column } | { type:'rule', index } | { type:'draw' }
import { pick, shuffle } from '../../shared/random'

export const valueOf = card => (card % 9) + 1
export const suitOf = card => Math.floor(card / 9)
export const suits = [
  { mark: '♥', name: '紅心' }, { mark: '♠', name: '黑桃' }, { mark: '♦', name: '方塊' }, { mark: '♣', name: '梅花' },
]
export const cardName = card => `${suits[suitOf(card)].name} ${valueOf(card)}`

export const rules = {
  near: { name: '相差 1', fits: (a, b) => Math.abs(valueOf(a) - valueOf(b)) === 1, why: (a, b) => `${valueOf(a)} 和 ${valueOf(b)} 相差 1` },
  suit: { name: '同花色', fits: (a, b) => suitOf(a) === suitOf(b), why: a => `都是${suits[suitOf(a)].name}` },
  ten: { name: '相加是 10', fits: (a, b) => valueOf(a) + valueOf(b) === 10, why: (a, b) => `${valueOf(a)} 加 ${valueOf(b)} 是 10` },
  skip: { name: '相差 2', fits: (a, b) => Math.abs(valueOf(a) - valueOf(b)) === 2, why: (a, b) => `${valueOf(a)} 和 ${valueOf(b)} 相差 2` },
}

export const beginState = deal => ({ depths: deal.columns.map(column => column.length), top: deal.first, rule: deal.rule, hand: deal.hand.map(() => true), drawn: 0 })
export const exposed = (deal, state, column) => deal.columns[column][state.depths[column] - 1]
export const cardsLeft = state => state.depths.reduce((sum, depth) => sum + depth, 0)
export const canPlay = (deal, state, column) => state.depths[column] > 0 && rules[state.rule].fits(state.top, exposed(deal, state, column))

export function advance(deal, state, action) {
  if (action.type === 'play') {
    if (!canPlay(deal, state, action.column)) return null
    return { ...state, top: exposed(deal, state, action.column), depths: state.depths.map((depth, i) => i === action.column ? depth - 1 : depth) }
  }
  if (action.type === 'rule') {
    if (!state.hand[action.index]) return null
    return { ...state, rule: deal.hand[action.index], hand: state.hand.map((left, i) => left && i !== action.index) }
  }
  if (state.drawn >= deal.stock.length) return null
  return { ...state, top: deal.stock[state.drawn], drawn: state.drawn + 1 }
}

export function listActions(deal, state) {
  const actions = []
  state.depths.forEach((_, column) => { if (canPlay(deal, state, column)) actions.push({ type: 'play', column }) })
  state.hand.forEach((left, index) => {
    if (left && deal.hand[index] !== state.rule && deal.hand.findIndex((rule, i) => state.hand[i] && rule === deal.hand[index]) === index) actions.push({ type: 'rule', index })
  })
  if (state.drawn < deal.stock.length) actions.push({ type: 'draw' })
  return actions
}

const ruleIds = Object.keys(rules)
function keyOf(state) {
  let key = state.top
  for (const depth of state.depths) key = key * 6 + depth
  key = key * 4 + ruleIds.indexOf(state.rule)
  for (const left of state.hand) key = key * 2 + (left ? 1 : 0)
  return key * 16 + state.drawn
}

// 從補牌少的開始找解，每一種補牌數最多試 limit 個局面，most 為補牌上限。
// 回傳動作陣列；確定無解回傳 null；太複雜沒找到回傳 undefined
export function solve(deal, state, limit = 12000, most = deal.stock.length) {
  let gaveUp = false
  for (let draws = state.drawn; draws <= most; draws++) {
    const dead = new Set()
    const path = []
    const search = (now, mustPlay) => {
      if (!cardsLeft(now)) return true
      if (dead.size > limit) { gaveUp = true; return false }
      const key = keyOf(now) * 2 + (mustPlay ? 1 : 0)
      if (dead.has(key)) return false
      dead.add(key)
      for (const action of listActions(deal, now)) {
        // 換規則後一定要接得下去才有意義
        if (mustPlay && action.type !== 'play') continue
        if (action.type === 'draw' && now.drawn >= draws) continue
        path.push(action)
        if (search(advance(deal, now, action), action.type === 'rule')) return true
        path.pop()
      }
      return false
    }
    if (search(state, false)) return path
  }
  return gaveUp ? undefined : null
}
export const drawsIn = answer => answer.filter(action => action.type === 'draw').length

// 能接就接、接不下去才換規則或補牌的玩法，會不會過關
function luckyRun(deal, random) {
  let state = beginState(deal)
  while (cardsLeft(state)) {
    const actions = listActions(deal, state)
    const useful = kind => actions.filter(action => action.type === kind)
    const switches = useful('rule').filter(action => listActions(deal, advance(deal, state, action)).some(next => next.type === 'play'))
    const options = [useful('play'), switches, useful('draw')].find(list => list.length)
    if (!options) return false
    state = advance(deal, state, options[Math.floor(random() * options.length)])
  }
  return true
}

// 先隨機走出一條可行的接牌順序，再倒推回牌堆，所以一定有解；走不下去回傳 null
function layOut(spec, random) {
  const [rule, ...others] = shuffle([...spec.rules], random)
  const hand = shuffle([...others, rule, ...others].slice(0, spec.hand), random)
  const unused = new Set(Array.from({ length: 36 }, (_, id) => id))
  const take = list => { const card = pick(list, random); unused.delete(card); return card }
  const first = take([...unused])
  const total = spec.columns * spec.height
  const order = []
  const stock = []
  const answer = []
  const waiting = hand.map((_, index) => index)
  let now = rule
  let top = first
  while (order.length < total) {
    const fits = [...unused].filter(card => rules[now].fits(top, card))
    if (fits.length && random() > 0.12) { top = take(fits); order.push(top); answer.push({ type: 'play', card: top }); continue }
    const next = waiting.findIndex(index => hand[index] !== now && [...unused].some(card => rules[hand[index]].fits(top, card)))
    const change = () => { const [index] = waiting.splice(next, 1); now = hand[index]; answer.push({ type: 'rule', index }) }
    if (next >= 0 && random() < 0.5) change()
    else if (stock.length < spec.stock) { top = take([...unused]); stock.push(top); answer.push({ type: 'draw' }) }
    else if (next >= 0) change()
    else if (!fits.length) return null
  }
  // 越早接的牌，放在越外面
  const columns = Array.from({ length: spec.columns }, () => [])
  order.forEach(card => pick(columns.filter(column => column.length < spec.height), random).unshift(card))
  answer.forEach((action, i) => { if (action.type === 'play') answer[i] = { type: 'play', column: columns.findIndex(column => column.includes(action.card)) } })
  return { columns, first, answer, stock: [...stock, ...shuffle([...unused], random)].slice(0, spec.stock), rule, hand }
}

// spec = { columns, height, stock, rules, hand, minPar, maxPar, luck }
//   hand 為規則卡張數；luck 為隨便玩 12 次最多能過關幾次
export function makeDeal(spec, random = Math.random) {
  for (let tries = 1; ; tries++) {
    const deal = layOut(spec, random)
    if (!deal) continue
    let lucky = 0
    for (let i = 0; i < 12 && lucky <= spec.luck; i++) if (luckyRun(deal, random)) lucky++
    if (lucky > spec.luck) continue
    const planned = drawsIn(deal.answer)
    if (planned < spec.minPar || planned > spec.maxPar) continue
    // 看看有沒有明顯更省補牌的解法，有的話就用它當目標
    const answer = solve(deal, beginState(deal), 2500, planned - 1) || deal.answer
    const par = drawsIn(answer)
    if (par < spec.minPar) continue
    return { ...deal, answer, par, tries }
  }
}

// 記住解答一路上的每個局面，之後再問提示就能接著走
function remember(deal, state, answer) {
  deal.known ||= new Map()
  let now = state
  answer.forEach((action, i) => { deal.known.set(keyOf(now), answer.slice(i)); now = advance(deal, now, action) })
}
function findAnswer(deal, state) {
  if (!deal.known) remember(deal, beginState(deal), deal.answer)
  const known = deal.known.get(keyOf(state))
  if (known) return known
  const answer = solve(deal, state)
  if (answer) remember(deal, state, answer)
  return answer
}

// 提示：回傳 { action, back, text }；接不下去時 action 為 null，back 為要復原的步數
export function findHint(deal, history) {
  const state = history.at(-1)
  const answer = findAnswer(deal, state)
  if (!answer) {
    // 開局一定有解，所以最多退回開頭
    let back = 1
    while (!findAnswer(deal, history[history.length - 1 - back])) back++
    return { action: null, back, text: `這樣接下去${answer === null ? '會' : '很容易'}卡住！按「復原」退回 ${back} 步，再換個順序。` }
  }
  const [action] = answer
  // 這個動作之後能一口氣接幾張
  const rest = action.type === 'play' ? answer : answer.slice(1)
  const stop = rest.findIndex(item => item.type !== 'play')
  const run = stop < 0 ? rest.length : stop
  const text = {
    play: () => `接${cardName(exposed(deal, state, action.column))}：${rules[state.rule].why(state.top, exposed(deal, state, action.column))}${run > 1 ? `，照順序能連接 ${run} 張` : ''}！`,
    rule: () => `換成「${rules[deal.hand[action.index]].name}」：接下來能連接 ${run} 張！`,
    draw: () => run ? `翻一張補牌：換成${cardName(deal.stock[state.drawn])}，就能再接 ${run} 張！` : `翻一張補牌：現在的${cardName(state.top)} 用處不大了！`,
  }[action.type]()
  return { action, back: 0, text }
}

export const specs = {
  easy: { columns: 5, height: 3, stock: 6, rules: ['near', 'suit'], hand: 3, minPar: 1, maxPar: 4, luck: 5 },
  normal: { columns: 6, height: 4, stock: 8, rules: ['near', 'suit', 'ten'], hand: 3, minPar: 1, maxPar: 6, luck: 1 },
  hard: { columns: 7, height: 4, stock: 7, rules: ['near', 'suit', 'ten', 'skip'], hand: 3, minPar: 2, maxPar: 6, luck: 0 },
}
