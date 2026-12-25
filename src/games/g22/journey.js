// 旅程：步數、沿路的發現、朋友與寶物。純計算，畫面在 App.vue。
// 存在 brain-play-g22：見 newJourney()。
import { today } from '../../shared/daily'
import { pick } from '../../shared/random'

const KEY = 'brain-play-g22'
export const MAX_QUEUE = 8 // 還沒看的發現最多幾個，再多就變成樹果
export const MAX_DAY = 30000 // 一天最多算幾步
export const BEST_FRIEND = 3 // 遇見幾次變成好朋友

export const regions = [
  { id: 'meadow', name: '暖暖草地', from: 0 },
  { id: 'forest', name: '沙沙森林', from: 1500 },
  { id: 'stream', name: '亮亮小溪', from: 4000 },
  { id: 'night', name: '星星夜路', from: 8000 },
]

// 躲躲獸：rarity 1～3，也是要答對的題數
export const critters = [
  ['pupu', '蒲蒲', 'meadow', 1, '輕輕一吹就會飄走，最喜歡春天的風。'],
  ['doujia', '豆莢三寶', 'meadow', 1, '三兄弟睡在同一個睡袋裡，最小的老是踢被子。'],
  ['bingshi', '餅乾石', 'meadow', 1, '看起來像餅乾，其實是石頭，不可以咬喔！'],
  ['piaopiao', '點點帽', 'meadow', 2, '每交到一個朋友，帽子上就多一個點。'],
  ['linglan', '鈴鈴花', 'meadow', 2, '走路時會叮鈴叮鈴響。'],
  ['caihong', '彩虹蝸', 'meadow', 3, '雨停之後才出來，走過的地方會留下彩虹。'],
  ['mogu', '菇菇傘', 'forest', 1, '下雨時會借傘給小螞蟻。'],
  ['meimei', '莓莓堆', 'forest', 1, '三顆莓果疊羅漢，輪流當最上面那個。'],
  ['yejuan', '葉捲捲', 'forest', 1, '秋天會換上橘色的衣服。'],
  ['taitai', '苔苔球', 'forest', 2, '軟綿綿的，頭上的小花是昨天剛開的。'],
  ['muzhuang', '木樁伯', 'forest', 2, '年輪有一百圈，知道森林所有的故事。'],
  ['yinghuo', '提燈蟲', 'forest', 3, '迷路的時候，跟著牠的燈走就對了。'],
  ['shuidi', '水滴滴', 'stream', 1, '一開心就會彈來彈去。'],
  ['paopao', '泡泡魚', 'stream', 1, '說話時會吐出一串泡泡。'],
  ['doudian', '逗點蚪', 'stream', 1, '講話講到一半，一定會停下來休息一下。'],
  ['luanshi', '卵石龜', 'stream', 2, '動也不動時，誰都以為牠是石頭。'],
  ['zhichuan', '紙船長', 'stream', 2, '夢想是划到大海去看看。'],
  ['binjing', '冰晶鯨', 'stream', 3, '噴出來的水會變成雪花。'],
  ['zhentou', '瞌睡枕', 'night', 1, '不管走到哪裡，都能馬上睡著。'],
  ['fengzheng', '風箏迷', 'night', 1, '線斷了以後，就一個人到處旅行。'],
  ['yunxue', '雨靴雲', 'night', 1, '自己就會下雨，所以隨時穿著雨靴。'],
  ['ludeng', '路燈鳥', 'night', 2, '天黑就張開眼睛，幫大家照亮回家的路。'],
  ['moying', '墨影貓', 'night', 2, '躲在影子裡，只露出兩隻亮亮的眼睛。'],
  ['yinhe', '銀河鹿', 'night', 3, '鹿角上掛著小小的星星。'],
].map(([id, name, region, rarity, about]) => ({ id, name, region, rarity, about }))

export const treasures = [
  ['clover', '幸運草', 'meadow'], ['bell', '風的鈴鐺', 'meadow'], ['feather', '彩色羽毛', 'meadow'],
  ['key', '樹洞鑰匙', 'forest'], ['map', '舊地圖', 'forest'], ['compass', '指南針', 'forest'],
  ['shell', '會唱歌的貝殼', 'stream'], ['coins', '許願硬幣', 'stream'], ['anchor', '迷你船錨', 'stream'],
  ['gem', '月光寶石', 'night'], ['telescope', '看星望遠鏡', 'night'], ['crown', '夜之皇冠', 'night'],
].map(([id, name, region]) => ({ id, name, region }))

export const findCritter = id => critters.find(item => item.id === id)
export const findTreasure = id => treasures.find(item => item.id === id)
export const isOpen = (journey, region) => journey.total >= region.from

const count = value => (Number.isInteger(value) && value >= 0 ? value : 0)
// 只留下名單裡有的項目
const keep = (saved, list) => Object.fromEntries(list.map(({ id }) => [id, count(saved?.[id])]).filter(([, n]) => n))

export function newJourney(saved = {}) {
  const total = count(saved.total)
  const region = regions.find(item => item.id === saved.region && total >= item.from) || regions[0]
  const known = { friend: findCritter, treasure: findTreasure }
  return {
    total, // 全部步數
    date: today(),
    steps: saved.date === today() ? Math.min(count(saved.steps), MAX_DAY) : 0, // 今天的步數
    next: count(saved.next) || 20, // 再走幾步會有發現；第一次很快就遇到
    region: region.id,
    level: [0, 1, 2].includes(saved.level) ? saved.level : 0,
    walker: saved.walker === 'child' ? 'child' : 'adult', // 計步的靈敏度
    berries: count(saved.berries),
    queue: (Array.isArray(saved.queue) ? saved.queue : []).filter(item => known[item?.kind]?.(item.id)).slice(0, MAX_QUEUE),
    friends: keep(saved.friends, critters), // 躲躲獸 -> 遇見幾次
    treasures: keep(saved.treasures, treasures),
  }
}
export function loadJourney() {
  try {
    return newJourney(JSON.parse(localStorage.getItem(KEY)) || {})
  } catch { return newJourney() }
}
export function saveJourney(journey) {
  try { localStorage.setItem(KEY, JSON.stringify(journey)) } catch { /* 無法儲存時仍可繼續玩 */ }
}

// 今天走得越多，發現之間隔得越遠，不用為了收集走過頭
export function gapFor(steps, random) {
  const base = steps < 1000 ? 90 : steps < 4000 ? 180 : 300
  return Math.round(base * (0.7 + random() * 0.6))
}

// 稀有的比較少出現；還沒收集到的機會加倍
function choose(list, owned, random) {
  const bag = list.flatMap(item => Array([0, 6, 3, 1][item.rarity || 1] * (owned[item.id] ? 1 : 2)).fill(item))
  return pick(bag, random).id
}
function discover(journey, random) {
  const here = item => item.region === journey.region
  // 第一個發現一定是躲躲獸
  const treasure = journey.queue.length + Object.keys(journey.friends).length > 0 && random() < 0.35
  return treasure
    ? { kind: 'treasure', id: choose(treasures.filter(here), journey.treasures, random) }
    : { kind: 'friend', id: choose(critters.filter(here), journey.friends, random) }
}

// 走了 n 步；直接修改 journey，回傳 { walked, found, berries, opened }
export function walk(journey, n, random = Math.random) {
  if (journey.date !== today()) Object.assign(journey, { date: today(), steps: 0 })
  const walked = Math.max(0, Math.min(n, MAX_DAY - journey.steps))
  const before = journey.total
  const result = { walked, found: [], berries: 0, opened: [] }
  let left = walked
  while (left >= journey.next) {
    left -= journey.next
    journey.steps += journey.next
    journey.total += journey.next
    journey.next = gapFor(journey.steps, random)
    if (journey.queue.length < MAX_QUEUE) {
      const item = discover(journey, random)
      journey.queue.push(item)
      result.found.push(item)
    } else result.berries += 1
  }
  journey.next -= left
  journey.steps += left
  journey.total += left
  journey.berries += result.berries
  result.opened = regions.filter(item => before < item.from && journey.total >= item.from)
  return result
}

// 收下寶物：已經有的就換成 2 顆樹果。回傳是不是新的
export function takeTreasure(journey, id) {
  const fresh = !journey.treasures[id]
  journey.treasures[id] = (journey.treasures[id] || 0) + 1
  if (!fresh) journey.berries += 2
  return fresh
}
// 交到朋友；回傳是不是第一次
export function befriend(journey, id) {
  journey.friends[id] = (journey.friends[id] || 0) + 1
  return journey.friends[id] === 1
}
