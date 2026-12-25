# Brain Play 益智遊戲樂園

21 款益智遊戲整合成一個 Vue 3 + Vite 專案，`index.html` 為首頁。

**線上遊玩：** <https://tsaikunho.github.io/brain-play/>

## 執行
需要 Node.js 20.19+ 或 22.12+。

```bash
npm install
npm run dev      # 開發，會自動開啟首頁
npm run build    # 建置到 dist/
npm run preview  # 預覽建置結果
```

請用上面的指令開啟，直接雙擊 `index.html` 無法執行。

## 結構
```text
index.html              首頁
game.html               遊戲頁（game.html?id=g01）
stickers.html           貼紙簿
public/images/mascots/  各角色的圖檔與合照 group-photo.webp
src/home/               首頁畫面
src/stickers/           貼紙簿畫面
src/games/g01、g02…/   各遊戲的邏輯（App.vue）與遊戲區樣式（style.scss）
src/shared/             共用檔案
  games.js              遊戲清單：標題、副標、角色、配色
  useGame.js            遊戲流程：難度、狀態、對話、最佳紀錄、計時
  rewards.js            星星與貼紙：價格、過關獎勵、兌換
  input.js              鍵盤、方向鍵與滑動
  mascot.js / sound.js / storage.js / timer.js / random.js
  components/           GameShell 外框、ArrowPad 方向按鈕、HintButton 提示按鈕
  styles/               base.scss 色票與主題（首頁也使用）、main.scss 遊戲頁樣式
```

## 新增遊戲
1. 在 `src/shared/games.js` 加一筆資料。
2. 建立 `src/games/<id>/App.vue` 與 `style.scss`，用 `useGame()` 取得流程，畫面放進 `GameShell` 的 `#board`。

難度建議：`GameShell` 依最近的表現建議換難度（規則在 `src/shared/advice.js`），遊戲不用另外處理。

今日挑戰：`useDaily()` 的回傳值交給 `GameShell` 的 `:daily`，出題都用 `daily.random`（不要用 `Math.random`），過關時呼叫 `saveDaily(成績)`。

過關的星星由 `GameShell` 統一發放：`result.stars` 有值就用它，沒有則過關 2 顆、破紀錄 3 顆。

最佳紀錄、星星與貼紙存在瀏覽器 LocalStorage，不會上傳。
