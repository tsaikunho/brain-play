// 角色一律使用 public/images/mascots 內的圖檔，不以 SVG/CSS 重畫。
// 更換高解析度素材時，用相同檔名覆蓋即可（合照 group-photo.webp 需另外重做）。
const root = `${import.meta.env.BASE_URL}images/mascots/`
const label = { wave: '揮手打招呼', peek: '探頭看看', think: '思考中', cheer: '加油打氣', jump: '開心跳跳', celebrate: '成功慶祝', comfort: '安慰鼓勵', win: '開心大笑', lose: '有點難過' }

// alias：設計稿缺少的動作，暫用最接近的圖；可用「角色/動作」借用其他角色資料夾的圖。
// 取得新圖後放進資料夾並移除對照即可。
const threePoses = { think: 'peek', cheer: 'wave', jump: 'win', celebrate: 'win', comfort: 'peek', lose: 'peek' } // 只有 wave、peek、win 三張圖的角色
const mascots = {
  'congcong-bear': { name: '聰聰熊', alias: {} },
  'tiantian-rabbit': { name: '甜甜兔', alias: { comfort: 'think', lose: 'think' } },
  'tiantian-rabbit-detective': { name: '甜甜兔', alias: { ...threePoses, comfort: 'tiantian-rabbit/think', lose: 'tiantian-rabbit/think' } },
  'mimi-cat': { name: '咪咪貓', alias: { lose: 'comfort' } },
  'lele-dragon': { name: '樂樂龍', alias: { lose: 'comfort' } },
  'lele-dragon-explorer': { name: '樂樂龍', alias: { ...threePoses, comfort: 'lele-dragon/comfort', lose: 'lele-dragon/comfort' } },
  'huhu-fox': { name: '呼呼狐', alias: threePoses },
  'bobo-owl': { name: '博博貓頭鷹', alias: threePoses },
  'susu-squirrel': { name: '速速松鼠', alias: threePoses },
  'dada-elephant': { name: '達達象', alias: threePoses },
}

export const groupPhoto = `${root}group-photo.webp`
export const mascotImage = (folder, file) => `${root}${folder}/${file}.webp`

// 回傳 { name, images: { wave: { src, alt }, ... } }
export function getMascot(id) {
  const { name, alias } = mascots[id]
  const images = Object.fromEntries(Object.keys(label).map(action => {
    const path = alias[action] || action
    const [file, folder = id] = path.split('/').reverse()
    return [action, { src: mascotImage(folder, file), alt: `${name}${label[file]}` }]
  }))
  return { name, images }
}

// 預先載入，切換動作時才不會閃爍
export function preloadMascot(id) {
  new Set(Object.values(getMascot(id).images).map(image => image.src)).forEach(src => { new Image().src = src })
}
