// 計時器：以實際經過時間計算，切換分頁也不會走慢；可暫停（例如開啟說明時）。
import { computed, onUnmounted, ref } from 'vue'

export function useTimer({ limit = 0, onTimeout } = {}) {
  const elapsed = ref(0) // 毫秒
  const running = ref(false)
  const limitMs = ref(limit * 1000)
  let startedAt = 0
  let base = 0
  let handle = null

  function tick() {
    elapsed.value = base + (Date.now() - startedAt)
    if (limitMs.value && elapsed.value >= limitMs.value) {
      elapsed.value = limitMs.value
      stop()
      onTimeout?.()
    }
  }
  function start() {
    if (running.value) return
    startedAt = Date.now()
    running.value = true
    handle = setInterval(tick, 200)
  }
  function stop() {
    if (!running.value) return
    clearInterval(handle)
    base = base + (Date.now() - startedAt)
    running.value = false
  }
  function reset(newLimit) {
    clearInterval(handle)
    running.value = false
    base = 0
    elapsed.value = 0
    if (newLimit !== undefined) limitMs.value = newLimit * 1000
  }
  function add(seconds) { // 正數為扣時間（加罰），負數為加時間
    base += seconds * 1000
    if (running.value) tick()
    else elapsed.value = base
  }

  const seconds = computed(() => Math.floor(elapsed.value / 1000))
  const remaining = computed(() => Math.max(0, Math.ceil((limitMs.value - elapsed.value) / 1000)))
  onUnmounted(() => clearInterval(handle))
  return { elapsed, seconds, remaining, running, start, stop, reset, add }
}

export function formatTime(totalSeconds) {
  const m = Math.floor(totalSeconds / 60)
  const s = totalSeconds % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}
