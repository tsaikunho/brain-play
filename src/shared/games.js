// 全部遊戲的清單：首頁卡片、遊戲頁標題與角色都由這裡決定。
// 新增遊戲：在 src/games/ 建立資料夾（App.vue、style.scss），再到這裡加一筆。
export const games = [
  { id: 'g01', title: '數字合併王', subtitle: '合併數字，挑戰最高分！', mascot: 'congcong-bear', color: 'yellow' },
  { id: 'g02', title: '記憶翻牌', subtitle: '翻開卡片，找出相同的圖案！', mascot: 'tiantian-rabbit', color: 'pink' },
  { id: 'g03', title: '數字華容道', subtitle: '移動方塊，將數字排列正確！', mascot: 'huhu-fox', color: 'blue' },
  { id: 'g04', title: '大家來找碴', subtitle: '找出兩張圖片的不同處！', mascot: 'tiantian-rabbit-detective', color: 'yellow' },
  { id: 'g05', title: '連線大挑戰', subtitle: '連接相同顏色的點，填滿所有格子！', mascot: 'lele-dragon', color: 'green' },
  { id: 'g06', title: '數獨小達人', subtitle: '填入數字，完成數獨挑戰！', mascot: 'bobo-owl', color: 'purple' },
  { id: 'g07', title: '反應力大考驗', subtitle: '快速點擊出現的目標！', mascot: 'susu-squirrel', color: 'orange' },
  { id: 'g08', title: '七巧板拼圖', subtitle: '拖曳拼板，拼出指定的圖形！', mascot: 'dada-elephant', color: 'purple' },
  { id: 'g09', title: '文字解謎王', subtitle: '根據提示，猜出正確的答案！', mascot: 'mimi-cat', color: 'blue' },
  { id: 'g10', title: '迷宮尋寶', subtitle: '收集寶石，找到出口的寶藏！', mascot: 'lele-dragon-explorer', color: 'green' },
  { id: 'g11', title: '速算小高手', subtitle: '算得又快又準，挑戰時間！', mascot: 'congcong-bear', color: 'coral' },
  { id: 'g12', title: '彩燈記憶王', subtitle: '記住彩燈亮起的順序！', mascot: 'mimi-cat', color: 'teal' },
  { id: 'g13', title: '一步一鬼', subtitle: '你走一步，鬼才走一步！', mascot: 'dada-elephant', color: 'teal' },
  { id: 'g14', title: '變規則接龍', subtitle: '規則能換，順序要想好！', mascot: 'susu-squirrel', color: 'pink' },
  { id: 'g15', title: '偵探踩地雷', subtitle: '看線索推理，不用靠運氣！', mascot: 'tiantian-rabbit-detective', color: 'blue' },
  { id: 'g16', title: '三球清磚', subtitle: '算準角度，三球清光！', mascot: 'bobo-owl', color: 'coral' },
  { id: 'g17', title: '技能五子棋', subtitle: '連成五顆，還有技能卡！', mascot: 'huhu-fox', color: 'orange' },
  { id: 'g18', title: '火箭聽口令', subtitle: '口令一直變，看清楚再發射！', mascot: 'congcong-bear', color: 'purple' },
  { id: 'g19', title: '程式青蛙', subtitle: '排好指令，幫青蛙過河！', mascot: 'lele-dragon', color: 'green' },
  { id: 'g20', title: '鍵盤探險家', subtitle: '看字、補字、記住字，手指動起來！', mascot: 'mimi-cat', color: 'yellow' },
  { id: 'g21', title: '幾A幾B', subtitle: '看線索推理，破解神祕密碼！', mascot: 'tiantian-rabbit', color: 'coral' },
  { id: 'g22', title: '散步探險隊', subtitle: '真的走路，遇見躲躲獸和寶物！', mascot: 'lele-dragon-explorer', color: 'teal' },
]

export const findGame = id => games.find(game => game.id === String(id).toLowerCase())

export const homeUrl = './index.html'
export const stickersUrl = './stickers.html'
export const gameUrl = id => `./game.html?id=${id}`
