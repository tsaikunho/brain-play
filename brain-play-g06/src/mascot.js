// 角色一律使用 public/images/mascots 內的圖檔，不以 SVG/CSS 重畫。
// 更換高解析度素材時，用相同檔名覆蓋即可。
const base = `${import.meta.env.BASE_URL}images/mascots/congcong-bear/`
const label = {wave: '揮手打招呼', peek: '探頭看看', think: '思考中', cheer: '加油打氣', jump: '開心跳跳', celebrate: '成功慶祝', comfort: '安慰鼓勵', win: '開心大笑', lose: '有點難過'}

// 遊戲狀態 → 圖檔名稱
const files = {wave: 'wave', peek: 'peek', think: 'think', cheer: 'cheer', jump: 'jump', celebrate: 'celebrate', comfort: 'comfort', win: 'win', lose: 'lose'}

export const mascotName = '聰聰熊'
export const mascot = Object.fromEntries(
  Object.entries(files).map(([action, file]) => [action, { src: `${base}${file}.webp`, alt: `聰聰熊${label[file]}` }]),
)

// 預先載入，切換動作時才不會閃爍
export function preloadMascot() {
  new Set(Object.values(files)).forEach(file => { new Image().src = `${base}${file}.webp` })
}
