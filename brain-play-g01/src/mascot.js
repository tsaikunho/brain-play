// 角色一律使用 public/images/mascots 內的圖檔，不以 SVG/CSS 重畫。
// 更換高解析度素材時，用相同檔名覆蓋即可。
const base = `${import.meta.env.BASE_URL}images/mascots/congcong-bear/`

export const bear = {
  wave: { src: `${base}wave.webp`, alt: '聰聰熊揮手打招呼' },
  peek: { src: `${base}peek.webp`, alt: '聰聰熊探頭看看' },
  think: { src: `${base}think.webp`, alt: '聰聰熊思考中' },
  cheer: { src: `${base}cheer.webp`, alt: '聰聰熊加油打氣' },
  jump: { src: `${base}jump.webp`, alt: '聰聰熊開心跳跳' },
  celebrate: { src: `${base}celebrate.webp`, alt: '聰聰熊成功慶祝' },
  comfort: { src: `${base}comfort.webp`, alt: '聰聰熊安慰鼓勵' },
  win: { src: `${base}win.webp`, alt: '聰聰熊開心大笑' },
  lose: { src: `${base}lose.webp`, alt: '聰聰熊有點難過' },
}

// 預先載入，切換動作時才不會閃爍
export function preloadBear() {
  Object.values(bear).forEach(({ src }) => { new Image().src = src })
}
