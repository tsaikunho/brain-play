// 火箭聽口令：口令、出題與說明。
// 每一排目標最多只有一個符合口令（或都不符合，要「放行」），所以答案一定明確。
//
// 目標 { number, color }；一排 { targets, answer（-1 為放行）, ref（上一個數字）, cue（'sun' | 'moon'） }
// 口令 { id, text, example, color, hideRef, rows }
import { pick, randInt, shuffle } from '../../shared/random'

export const COLORS = { red: '紅色', blue: '藍色', yellow: '黃色', green: '綠色' }
export const CUES = { sun: '太陽', moon: '月亮' }

const isEven = n => n % 2 === 0
const parity = n => (isEven(n) ? '偶數' : '奇數')
const numbers = row => row.targets.map(target => target.number)
const biggest = row => Math.max(...numbers(row))
const smallest = row => Math.min(...numbers(row))
const size = (target, row, big) => {
  const best = big ? biggest(row) : smallest(row)
  return `這一排最${big ? '大' : '小'}的是 ${best}${target.number === best ? '' : `，不是 ${target.number}`}`
}

// test：這個目標能不能打；why：說明這個目標為什麼能打或不能打。c 為口令的顏色。
const rules = {
  even: { text: () => '只打偶數', example: () => '2、4、6、8、0 結尾的是偶數', test: t => isEven(t.number), why: t => `${t.number} 是${parity(t.number)}` },
  odd: { text: () => '只打奇數', example: () => '1、3、5、7、9 結尾的是奇數', test: t => !isEven(t.number), why: t => `${t.number} 是${parity(t.number)}` },
  color: { colored: true, text: c => `只打${COLORS[c]}`, example: () => '不用管數字，看顏色就好', test: (t, row, c) => t.color === c, why: t => `${t.number} 是${COLORS[t.color]}` },
  notColor: { colored: true, text: c => `${COLORS[c]}不能打`, example: c => `打不是${COLORS[c]}的那一個`, test: (t, row, c) => t.color !== c, why: t => `${t.number} 是${COLORS[t.color]}` },
  max: { always: true, text: () => '只打最大的', example: () => '比一比，哪個數字最大', test: (t, row) => t.number === biggest(row), why: (t, row) => size(t, row, true) },
  min: { always: true, text: () => '只打最小的', example: () => '比一比，哪個數字最小', test: (t, row) => t.number === smallest(row), why: (t, row) => size(t, row, false) },
  colorEven: { colored: true, text: c => `只打${COLORS[c]}的偶數`, example: () => '顏色和數字都要對', test: (t, row, c) => t.color === c && isEven(t.number), why: t => `${t.number} 是${COLORS[t.color]}的${parity(t.number)}` },
  evenNotColor: { colored: true, text: c => `打偶數，但${COLORS[c]}不能打`, example: c => `${COLORS[c]}的偶數也不能打喔`, test: (t, row, c) => t.color !== c && isEven(t.number), why: t => `${t.number} 是${COLORS[t.color]}的${parity(t.number)}` },
  rising: { step: 1, text: () => '只打比上一個大的', example: () => '打中的數字會變成新的「上一個」', test: (t, row) => t.number > row.ref, why: (t, row) => `${t.number} 比上一個 ${row.ref} ${t.number > row.ref ? '大' : '小'}` },
  falling: { step: -1, text: () => '只打比上一個小的', example: () => '打中的數字會變成新的「上一個」', test: (t, row) => t.number < row.ref, why: (t, row) => `${t.number} 比上一個 ${row.ref} ${t.number > row.ref ? '大' : '小'}` },
  cueSize: { cued: true, always: true, text: () => '太陽打最大，月亮打最小', example: () => '每一排都要先看是太陽還是月亮', test: (t, row) => t.number === (row.cue === 'sun' ? biggest(row) : smallest(row)), why: (t, row) => `${CUES[row.cue]}要打最${row.cue === 'sun' ? '大' : '小'}的，${size(t, row, row.cue === 'sun')}` },
  cueParity: { cued: true, text: () => '太陽打偶數，月亮打奇數', example: () => '每一排都要先看是太陽還是月亮', test: (t, row) => isEven(t.number) === (row.cue === 'sun'), why: (t, row) => `${CUES[row.cue]}要打${row.cue === 'sun' ? '偶數' : '奇數'}，${t.number} 是${parity(t.number)}` },
}

// groups：每一回合從該組挑一個口令，越後面越難；skips：每個口令有幾排要放行
export const specs = {
  easy: { lanes: 3, max: 9, rows: 5, skips: 0, fall: 8, groups: [['color'], ['notColor'], ['even', 'odd'], ['max', 'min'], ['even', 'odd', 'color', 'notColor']] },
  normal: { lanes: 3, max: 12, rows: 6, skips: 1, fall: 7, groups: [['color', 'notColor'], ['even', 'odd'], ['max', 'min'], ['rising', 'falling'], ['colorEven', 'evenNotColor'], ['odd', 'notColor', 'max', 'min']] },
  hard: { lanes: 4, max: 20, rows: 6, skips: 1, fall: 7, hideRef: true, groups: [['even', 'odd', 'notColor'], ['colorEven', 'evenNotColor'], ['cueSize'], ['rising', 'falling'], ['cueParity'], ['colorEven', 'evenNotColor'], ['rising', 'falling']] },
}

export const matches = (command, row) => row.targets.flatMap((target, i) => (rules[command.id].test(target, row, command.color) ? [i] : []))

function randomRow(spec, random, extra) {
  const list = shuffle(Array.from({ length: spec.max }, (_, i) => i + 1).filter(n => n !== extra.ref), random).slice(0, spec.lanes)
  return { ...extra, targets: list.map(number => ({ number, color: pick(Object.keys(COLORS), random) })) }
}

function makeCommand(id, spec, previous, random) {
  const rule = rules[id]
  const command = { id, color: null, hideRef: Boolean(rule.step && spec.hideRef), rows: [] }
  if (rule.colored) command.color = pick(Object.keys(COLORS), random)
  Object.assign(command, { text: rule.text(command.color), example: rule.example(command.color) })

  // 放行的排不放在第一排，先讓玩家熟悉口令
  const skipAt = rule.always ? [] : shuffle(Array.from({ length: spec.rows - 1 }, (_, i) => i + 1), random).slice(0, spec.skips)
  const cues = shuffle(Array.from({ length: spec.rows }, (_, i) => (i % 2 ? 'sun' : 'moon')), random)
  let ref = rule.step ? (rule.step > 0 ? spec.lanes : spec.max + 1 - spec.lanes) : null
  let hits = spec.rows - skipAt.length // 還有幾排要打，用來留住「更大」的空間

  for (let i = 0; i < spec.rows; i++) {
    const skip = skipAt.includes(i)
    const extra = { ref, cue: rule.cued ? cues[i] : null }
    const room = rule.step > 0 ? spec.max - ref : ref - 1
    const fits = row => {
      const found = matches(command, row)
      if (found.length !== (skip ? 0 : 1)) return false
      return skip || !rule.step || Math.abs(row.targets[found[0]].number - ref) <= Math.max(1, Math.floor((room / hits) * 1.5)) && room - Math.abs(row.targets[found[0]].number - ref) >= hits - 1
    }
    // 換口令後的前兩排，盡量放一個「照舊口令會打錯」的目標
    const tricky = row => !previous || i > 1 || rules[previous.id].step || rules[previous.id].cued
      || matches(previous, row).some(cell => !matches(command, row).includes(cell))
    let row = null
    for (let tries = 0; tries < 5000 && !(row && (tries > 400 || tricky(row))); tries++) {
      const next = randomRow(spec, random, extra)
      if (fits(next)) row = next
    }
    if (!row) return null
    row.answer = skip ? -1 : matches(command, row)[0]
    if (!skip) {
      hits -= 1
      if (rule.step) ref = row.targets[row.answer].number
    }
    command.rows.push(row)
  }
  return command
}

// 一局的所有口令；相鄰的口令不會相同
export function makeRun(difficulty, random = Math.random) {
  const spec = specs[difficulty]
  const run = []
  for (const group of spec.groups) {
    const used = run.map(command => command.id)
    const fresh = group.filter(id => !used.includes(id))
    const choices = fresh.length ? fresh : group.filter(id => id !== used.at(-1))
    let command = null
    while (!command) command = makeCommand(pick(choices, random), spec, run.at(-1), random)
    run.push(command)
  }
  return run
}

const why = (command, row, cell) => rules[command.id].why(row.targets[cell], row)
const SKIP = '這一排沒有符合口令的，要放行！'

export function hintText(command, row) {
  return row.answer < 0 ? SKIP : `${why(command, row, row.answer)}，打它！`
}
// 答錯的說明；chosen 為 -1 表示放行或漏掉
export function mistakeText(command, row, chosen) {
  if (chosen < 0) return `漏掉了！${why(command, row, row.answer)}，要打它。`
  if (row.answer < 0) return `${why(command, row, chosen)}。${SKIP}`
  const reason = why(command, row, chosen)
  return `${reason}${reason.includes('不是') ? '' : `，要打 ${row.targets[row.answer].number} 才對`}！`
}
