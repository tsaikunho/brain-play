// 星星與貼紙：每款遊戲過關得到星星，再到貼紙簿換吉祥物貼紙。
// 由玩家自己選要換哪一張，不用抽獎；星星不會過期，也沒有連續登入。
// 存在 brain-play-rewards：{ stars: 現有星星, owned: [貼紙 id], date, games: [今天過關過的遊戲] }
import { today } from './daily'
import { mascotImage } from './mascot'

const KEY = 'brain-play-rewards'
const GIFT = 5 // 第一次來就送，剛好可以換一張
export const FIRST_WIN = 2 // 每款遊戲每天第一次過關多送的星星，鼓勵玩不同的遊戲

// 一種動作對應一個價格與名稱
const poses = {
  wave: ['打招呼的', 5],
  peek: ['躲貓貓的', 5],
  win: ['哈哈大笑的', 8],
  think: ['想一想的', 8],
  comfort: ['溫柔的', 8],
  lose: ['有點難過的', 8],
  cheer: ['加油的', 10],
  jump: ['跳跳的', 10],
  celebrate: ['開心慶祝的', 12],
}
const costumePrice = 15 // 特別造型

const basic = ['wave', 'peek', 'win']
const make = (folder, name, files, price) => files.map(file => ({
  id: `${folder}/${file}`,
  name: poses[file][0] + name,
  price: price || poses[file][1],
  src: mascotImage(folder, file),
}))

export const albums = [
  { id: 'congcong', name: '聰聰熊', color: 'yellow', stickers: make('congcong-bear', '聰聰熊', ['wave', 'peek', 'win', 'think', 'comfort', 'lose', 'cheer', 'jump', 'celebrate']) },
  { id: 'tiantian', name: '甜甜兔', color: 'pink', stickers: [...make('tiantian-rabbit', '甜甜兔', ['wave', 'peek', 'win', 'think', 'cheer', 'jump', 'celebrate']), ...make('tiantian-rabbit-detective', '偵探兔', basic, costumePrice)] },
  { id: 'mimi', name: '咪咪貓', color: 'blue', stickers: make('mimi-cat', '咪咪貓', ['wave', 'peek', 'win', 'think', 'comfort', 'cheer', 'jump', 'celebrate']) },
  { id: 'lele', name: '樂樂龍', color: 'green', stickers: [...make('lele-dragon', '樂樂龍', ['wave', 'peek', 'win', 'think', 'comfort', 'cheer', 'jump', 'celebrate']), ...make('lele-dragon-explorer', '探險龍', basic, costumePrice)] },
  { id: 'huhu', name: '呼呼狐', color: 'orange', stickers: make('huhu-fox', '呼呼狐', basic) },
  { id: 'bobo', name: '博博貓頭鷹', color: 'purple', stickers: make('bobo-owl', '博博貓頭鷹', basic) },
  { id: 'susu', name: '速速松鼠', color: 'coral', stickers: make('susu-squirrel', '速速松鼠', basic) },
  { id: 'dada', name: '達達象', color: 'teal', stickers: make('dada-elephant', '達達象', basic) },
]
export const stickers = albums.flatMap(album => album.stickers)

export function readRewards() {
  let saved = {}
  try {
    saved = JSON.parse(localStorage.getItem(KEY)) || {}
  } catch { /* 資料損壞或無法讀取時，當作第一次來 */ }
  return {
    stars: Number.isInteger(saved.stars) && saved.stars >= 0 ? saved.stars : GIFT,
    owned: stickers.map(item => item.id).filter(id => Array.isArray(saved.owned) && saved.owned.includes(id)),
    date: today(),
    games: saved.date === today() && Array.isArray(saved.games) ? saved.games : [],
  }
}
function save(rewards) {
  try {
    localStorage.setItem(KEY, JSON.stringify(rewards))
  } catch { /* 無法儲存時仍可繼續玩 */ }
}

// 過關時呼叫；回傳 { gained, bonus, stars }
export function earnStars(gameId, gained) {
  const rewards = readRewards()
  const bonus = rewards.games.includes(gameId) ? 0 : FIRST_WIN
  if (bonus) rewards.games.push(gameId)
  rewards.stars += gained + bonus
  save(rewards)
  return { gained, bonus, stars: rewards.stars }
}

// 用星星換貼紙；星星不夠或已經有了就回傳 false
export function buySticker(id) {
  const rewards = readRewards()
  const sticker = stickers.find(item => item.id === id)
  if (!sticker || rewards.owned.includes(id) || rewards.stars < sticker.price) return false
  rewards.stars -= sticker.price
  rewards.owned.push(id)
  save(rewards)
  return true
}
