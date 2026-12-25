// 鍵盤探險家：題庫、鍵盤配置與出題。
// 按鍵一律用 KeyboardEvent.code（實體位置）判斷，所以不受輸入法與大小寫影響。
import { randInt, shuffle } from '../../shared/random'

// 英文：[單字, 中文, 圖]
const english = {
  easy: [
    ['cat', '貓', '🐱'], ['dog', '狗', '🐶'], ['pig', '豬', '🐷'], ['cow', '乳牛', '🐮'], ['hen', '母雞', '🐔'], ['bee', '蜜蜂', '🐝'], ['ant', '螞蟻', '🐜'], ['fox', '狐狸', '🦊'],
    ['bus', '公車', '🚌'], ['car', '汽車', '🚗'], ['sun', '太陽', '🌞'], ['egg', '蛋', '🥚'], ['hat', '帽子', '🎩'], ['box', '箱子', '📦'], ['key', '鑰匙', '🔑'], ['pen', '筆', '🖊️'],
    ['cup', '杯子', '🥤'], ['bed', '床', '🛏️'], ['bat', '蝙蝠', '🦇'], ['owl', '貓頭鷹', '🦉'], ['map', '地圖', '🗺️'], ['ice', '冰塊', '🧊'], ['pie', '派', '🥧'], ['ear', '耳朵', '👂'],
  ],
  normal: [
    ['fish', '魚', '🐟'], ['bird', '鳥', '🐦'], ['frog', '青蛙', '🐸'], ['bear', '熊', '🐻'], ['lion', '獅子', '🦁'], ['duck', '鴨子', '🦆'], ['tiger', '老虎', '🐯'], ['horse', '馬', '🐴'],
    ['apple', '蘋果', '🍎'], ['lemon', '檸檬', '🍋'], ['grape', '葡萄', '🍇'], ['bread', '麵包', '🍞'], ['cake', '蛋糕', '🍰'], ['milk', '牛奶', '🥛'], ['train', '火車', '🚂'], ['plane', '飛機', '✈️'],
    ['moon', '月亮', '🌙'], ['star', '星星', '⭐'], ['tree', '樹', '🌳'], ['house', '房子', '🏠'], ['clock', '時鐘', '🕐'], ['book', '書', '📖'], ['ball', '球', '⚽'], ['shoe', '鞋子', '👟'],
  ],
  hard: [
    ['rabbit', '兔子', '🐰'], ['monkey', '猴子', '🐵'], ['elephant', '大象', '🐘'], ['dolphin', '海豚', '🐬'], ['penguin', '企鵝', '🐧'], ['octopus', '章魚', '🐙'], ['butterfly', '蝴蝶', '🦋'], ['dinosaur', '恐龍', '🦖'],
    ['giraffe', '長頸鹿', '🦒'], ['banana', '香蕉', '🍌'], ['pineapple', '鳳梨', '🍍'], ['strawberry', '草莓', '🍓'], ['sandwich', '三明治', '🥪'], ['hamburger', '漢堡', '🍔'], ['pumpkin', '南瓜', '🎃'], ['umbrella', '雨傘', '☂️'],
    ['computer', '電腦', '💻'], ['rainbow', '彩虹', '🌈'], ['guitar', '吉他', '🎸'], ['rocket', '火箭', '🚀'], ['flower', '花', '🌸'], ['bicycle', '腳踏車', '🚲'], ['snowman', '雪人', '⛄'], ['present', '禮物', '🎁'],
  ],
}
// 注音：[國字, 注音（以空格分字）, 圖]；沒有寫聲調的是一聲，要按空白鍵
const zhuyin = {
  easy: [
    ['貓', 'ㄇㄠ', '🐱'], ['狗', 'ㄍㄡˇ', '🐶'], ['豬', 'ㄓㄨ', '🐷'], ['牛', 'ㄋㄧㄡˊ', '🐮'], ['魚', 'ㄩˊ', '🐟'], ['鳥', 'ㄋㄧㄠˇ', '🐦'], ['馬', 'ㄇㄚˇ', '🐴'], ['羊', 'ㄧㄤˊ', '🐑'],
    ['熊', 'ㄒㄩㄥˊ', '🐻'], ['蛇', 'ㄕㄜˊ', '🐍'], ['花', 'ㄏㄨㄚ', '🌸'], ['樹', 'ㄕㄨˋ', '🌳'], ['山', 'ㄕㄢ', '⛰️'], ['水', 'ㄕㄨㄟˇ', '💧'], ['火', 'ㄏㄨㄛˇ', '🔥'], ['雨', 'ㄩˇ', '🌧️'],
    ['車', 'ㄔㄜ', '🚗'], ['書', 'ㄕㄨ', '📖'], ['球', 'ㄑㄧㄡˊ', '⚽'], ['筆', 'ㄅㄧˇ', '🖊️'], ['門', 'ㄇㄣˊ', '🚪'], ['傘', 'ㄙㄢˇ', '☂️'], ['蛋', 'ㄉㄢˋ', '🥚'], ['冰', 'ㄅㄧㄥ', '🧊'],
  ],
  normal: [
    ['蘋果', 'ㄆㄧㄥˊ ㄍㄨㄛˇ', '🍎'], ['香蕉', 'ㄒㄧㄤ ㄐㄧㄠ', '🍌'], ['西瓜', 'ㄒㄧ ㄍㄨㄚ', '🍉'], ['草莓', 'ㄘㄠˇ ㄇㄟˊ', '🍓'], ['兔子', 'ㄊㄨˋ ㄗ˙', '🐰'], ['獅子', 'ㄕ ㄗ˙', '🦁'], ['老虎', 'ㄌㄠˇ ㄏㄨˇ', '🐯'], ['大象', 'ㄉㄚˋ ㄒㄧㄤˋ', '🐘'],
    ['青蛙', 'ㄑㄧㄥ ㄨㄚ', '🐸'], ['烏龜', 'ㄨ ㄍㄨㄟ', '🐢'], ['太陽', 'ㄊㄞˋ ㄧㄤˊ', '🌞'], ['月亮', 'ㄩㄝˋ ㄌㄧㄤˋ', '🌙'], ['彩虹', 'ㄘㄞˇ ㄏㄨㄥˊ', '🌈'], ['飛機', 'ㄈㄟ ㄐㄧ', '✈️'], ['火車', 'ㄏㄨㄛˇ ㄔㄜ', '🚂'], ['公車', 'ㄍㄨㄥ ㄔㄜ', '🚌'],
    ['火箭', 'ㄏㄨㄛˇ ㄐㄧㄢˋ', '🚀'], ['時鐘', 'ㄕˊ ㄓㄨㄥ', '🕐'], ['電腦', 'ㄉㄧㄢˋ ㄋㄠˇ', '💻'], ['牛奶', 'ㄋㄧㄡˊ ㄋㄞˇ', '🥛'], ['麵包', 'ㄇㄧㄢˋ ㄅㄠ', '🍞'], ['蛋糕', 'ㄉㄢˋ ㄍㄠ', '🍰'], ['房子', 'ㄈㄤˊ ㄗ˙', '🏠'], ['氣球', 'ㄑㄧˋ ㄑㄧㄡˊ', '🎈'],
  ],
  hard: [
    ['長頸鹿', 'ㄔㄤˊ ㄐㄧㄥˇ ㄌㄨˋ', '🦒'], ['貓頭鷹', 'ㄇㄠ ㄊㄡˊ ㄧㄥ', '🦉'], ['北極熊', 'ㄅㄟˇ ㄐㄧˊ ㄒㄩㄥˊ', '🐻‍❄️'], ['獨角獸', 'ㄉㄨˊ ㄐㄧㄠˇ ㄕㄡˋ', '🦄'], ['美人魚', 'ㄇㄟˇ ㄖㄣˊ ㄩˊ', '🧜‍♀️'], ['機器人', 'ㄐㄧ ㄑㄧˋ ㄖㄣˊ', '🤖'], ['太空人', 'ㄊㄞˋ ㄎㄨㄥ ㄖㄣˊ', '👨‍🚀'], ['向日葵', 'ㄒㄧㄤˋ ㄖˋ ㄎㄨㄟˊ', '🌻'],
    ['腳踏車', 'ㄐㄧㄠˇ ㄊㄚˋ ㄔㄜ', '🚲'], ['消防車', 'ㄒㄧㄠ ㄈㄤˊ ㄔㄜ', '🚒'], ['救護車', 'ㄐㄧㄡˋ ㄏㄨˋ ㄔㄜ', '🚑'], ['直升機', 'ㄓˊ ㄕㄥ ㄐㄧ', '🚁'], ['摩天輪', 'ㄇㄛˊ ㄊㄧㄢ ㄌㄨㄣˊ', '🎡'], ['望遠鏡', 'ㄨㄤˋ ㄩㄢˇ ㄐㄧㄥˋ', '🔭'], ['溫度計', 'ㄨㄣ ㄉㄨˋ ㄐㄧˋ', '🌡️'], ['小提琴', 'ㄒㄧㄠˇ ㄊㄧˊ ㄑㄧㄣˊ', '🎻'],
    ['聖誕樹', 'ㄕㄥˋ ㄉㄢˋ ㄕㄨˋ', '🎄'], ['巧克力', 'ㄑㄧㄠˇ ㄎㄜˋ ㄌㄧˋ', '🍫'], ['冰淇淋', 'ㄅㄧㄥ ㄑㄧˊ ㄌㄧㄣˊ', '🍦'], ['三明治', 'ㄙㄢ ㄇㄧㄥˊ ㄓˋ', '🥪'], ['爆米花', 'ㄅㄠˋ ㄇㄧˇ ㄏㄨㄚ', '🍿'], ['棒棒糖', 'ㄅㄤˋ ㄅㄤˋ ㄊㄤˊ', '🍭'], ['紅綠燈', 'ㄏㄨㄥˊ ㄌㄩˋ ㄉㄥ', '🚦'], ['熱氣球', 'ㄖㄜˋ ㄑㄧˋ ㄑㄧㄡˊ', '🎈'],
  ],
}
export const banks = { en: english, zh: zhuyin }

// 鍵盤：每一排的 code 與印在鍵上的字
const letterRow = text => [...text].map(char => [`Key${char}`, char])
const pairs = (codes, labels) => codes.map((code, i) => [code, [...labels][i]])
const keyCodes = text => [...text].map(char => `Key${char}`)
export const SPACE = 'Space'
export const layouts = {
  en: [letterRow('QWERTYUIOP'), letterRow('ASDFGHJKL'), letterRow('ZXCVBNM')],
  zh: [
    pairs([...'1234567890'].map(n => `Digit${n}`).concat('Minus'), 'ㄅㄉˇˋㄓˊ˙ㄚㄞㄢㄦ'),
    pairs(keyCodes('QWERTYUIOP'), 'ㄆㄊㄍㄐㄔㄗㄧㄛㄟㄣ'),
    pairs([...keyCodes('ASDFGHJKL'), 'Semicolon'], 'ㄇㄋㄎㄑㄕㄘㄨㄜㄠㄤ'),
    pairs([...keyCodes('ZXCVBNM'), 'Comma', 'Period', 'Slash'], 'ㄈㄌㄏㄒㄖㄙㄩㄝㄡㄥ'),
  ],
}

// 標準指法：每根手指負責的按鍵
const fingerKeys = [
  ['左手小指', ['Digit1', 'KeyQ', 'KeyA', 'KeyZ']],
  ['左手無名指', ['Digit2', 'KeyW', 'KeyS', 'KeyX']],
  ['左手中指', ['Digit3', 'KeyE', 'KeyD', 'KeyC']],
  ['左手食指', ['Digit4', 'Digit5', 'KeyR', 'KeyT', 'KeyF', 'KeyG', 'KeyV', 'KeyB']],
  ['右手食指', ['Digit6', 'Digit7', 'KeyY', 'KeyU', 'KeyH', 'KeyJ', 'KeyN', 'KeyM']],
  ['右手中指', ['Digit8', 'KeyI', 'KeyK', 'Comma']],
  ['右手無名指', ['Digit9', 'KeyO', 'KeyL', 'Period']],
  ['右手小指', ['Digit0', 'Minus', 'KeyP', 'Semicolon', 'Slash']],
  ['大拇指', [SPACE]],
]
export const fingers = Object.fromEntries(fingerKeys.flatMap(([name, codes], index) => codes.map(code => [code, { name, index }])))

// 一局的題型：copy 照著打、blank 補缺字、recall 記住再打；blanks 為缺幾個字
export const specs = {
  easy: { copy: 6, blank: 4, recall: 0, blanks: 1, guide: true },
  normal: { copy: 4, blank: 4, recall: 4, blanks: 2 },
  hard: { copy: 2, blank: 5, recall: 5, blanks: 3 },
}

// 把一個詞拆成要按的鍵：[{ code, label, group }]，group 為第幾個字
export function toKeys(lang, text) {
  if (lang === 'en') return [...text].map(char => ({ code: `Key${char.toUpperCase()}`, label: char, group: 0 }))
  const codeOf = Object.fromEntries(layouts.zh.flat().map(([code, label]) => [label, code]))
  return text.split(' ').flatMap((syllable, group) => {
    const keys = [...syllable].map(label => ({ code: codeOf[label], label, group }))
    return /[ˊˇˋ˙]$/.test(syllable) ? keys : [...keys, { code: SPACE, label: '空白', group }]
  })
}

// 出一局的題目：[{ kind, word, note, picture, keys, blanks }]
export function makeRun(lang, difficulty, random = Math.random) {
  const spec = specs[difficulty]
  const kinds = ['copy', 'blank', 'recall'].flatMap(kind => Array(spec[kind]).fill(kind))
  const chosen = shuffle(banks[lang][difficulty], random).slice(0, kinds.length)
  return chosen.map(([word, second, picture], i) => {
    const keys = toKeys(lang, lang === 'en' ? word : second)
    // 一聲的空白鍵不拿來考；至少留一個字當線索
    const open = keys.flatMap((key, at) => (key.code === SPACE ? [] : [at]))
    const count = Math.max(1, Math.min(open.length - 1, randInt(1, spec.blanks, random)))
    return { kind: kinds[i], word, note: lang === 'en' ? second : word, picture, keys, blanks: kinds[i] === 'blank' ? shuffle(open, random).slice(0, count) : [] }
  })
}
