// 鍵盤與滑動操作。
import { onMounted, onUnmounted } from 'vue'

export function useKeydown(handler) {
  onMounted(() => window.addEventListener('keydown', handler))
  onUnmounted(() => window.removeEventListener('keydown', handler))
}

const keys = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', a: 'left', d: 'right', w: 'up', s: 'down' }

// 方向鍵／WASD 與滑動都會呼叫 move('left' | 'right' | 'up' | 'down')。
// 回傳的 swipeStart、swipeEnd 綁在棋盤上；threshold 為判定滑動的最短距離（px）。
export function useDirections(move, isActive, threshold = 24) {
  let start = null

  useKeydown(event => {
    const direction = keys[event.key]
    if (!direction || !isActive()) return
    event.preventDefault()
    move(direction)
  })

  function swipeStart(event) {
    const { clientX: x, clientY: y } = event.touches?.[0] || event
    start = { x, y }
  }
  function swipeEnd(event) {
    if (!start) return
    const { clientX, clientY } = event.changedTouches?.[0] || event
    const dx = clientX - start.x
    const dy = clientY - start.y
    start = null
    if (Math.max(Math.abs(dx), Math.abs(dy)) < threshold) return
    if (Math.abs(dx) > Math.abs(dy)) move(dx > 0 ? 'right' : 'left')
    else move(dy > 0 ? 'down' : 'up')
  }
  return { swipeStart, swipeEnd }
}
