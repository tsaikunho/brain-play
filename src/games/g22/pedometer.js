// 計步：用手機的動作感測器判斷腳步。瀏覽器只有在畫面開著時才收得到資料。
// 做法：加速度大小減去緩慢變化的重力，每次明顯往上晃算一步；
// 要連續 WARMUP 步、節奏像走路才開始算，拿起手機或晃一下不會誤算。
const WARMUP = 6
const MIN_GAP = 280 // 兩步最短間隔（毫秒），約每秒 3.5 步
const MAX_GAP = 1500
const THRESHOLD = 0.5 // 最小晃動（m/s²）

export function makeStepCounter(onSteps) {
  let slow = null, fast = 0, last = null, armed = true
  let lastStep = -Infinity, streak = 0, pace = 0, messy = 0, swing = 1, peak = 0

  return function push(x, y, z, time) {
    const size = Math.hypot(x, y, z)
    if (!Number.isFinite(size)) return
    if (slow === null || time - last > 1000) { // 剛開始，或中斷過（例如切到別的程式）
      slow = fast = size
      last = time
      streak = 0
      return
    }
    const dt = Math.max(0, time - last)
    last = time
    slow += (size - slow) * (1 - Math.exp(-dt / 900))
    fast += (size - fast) * (1 - Math.exp(-dt / 55))
    const wave = fast - slow
    const need = Math.max(THRESHOLD, swing * 0.35)
    if (!armed) {
      peak = Math.max(peak, wave)
      if (wave < 0) { // 晃回來了，才能算下一步
        armed = true
        swing += (Math.min(peak, 8) - swing) * 0.25
      }
      return
    }
    if (time - lastStep > MAX_GAP) swing = Math.min(swing, 1)
    if (wave < need) return
    if (time - lastStep < MIN_GAP) { // 比腳步還快的震動
      armed = false
      peak = wave
      messy += 2
      return
    }
    armed = false
    peak = wave
    const gap = time - lastStep
    lastStep = time
    if (gap > MAX_GAP) {
      streak = 1
      pace = messy = 0
      return
    }
    // 走路的節奏很規律；忽快忽慢（手抖、車子震動）就重新開始算
    const regular = !pace || Math.abs(gap - pace) < pace * 0.22
    messy = regular ? Math.max(0, messy - 1) : messy + 2
    pace = pace ? pace + (gap - pace) * 0.3 : gap
    streak += 1
    if (messy >= 5) {
      streak = 1
      messy = 0
    }
    if (streak === WARMUP) onSteps(WARMUP)
    else if (streak > WARMUP) onSteps(1)
  }
}

// 接上感測器；回傳 { ok, reason, stop }。iPhone 需要在按鈕的點擊中呼叫，才能詢問權限。
export async function startSensor(onSteps, onSilent) {
  if (typeof DeviceMotionEvent === 'undefined') return { ok: false, reason: 'none' }
  if (typeof DeviceMotionEvent.requestPermission === 'function') {
    const answer = await DeviceMotionEvent.requestPermission().catch(() => 'denied')
    if (answer !== 'granted') return { ok: false, reason: 'denied' }
  }
  const push = makeStepCounter(onSteps)
  let heard = false
  const listen = event => {
    const a = event.accelerationIncludingGravity
    if (!a || a.x === null) return
    heard = true
    push(a.x, a.y, a.z, event.timeStamp)
  }
  window.addEventListener('devicemotion', listen)
  const timer = setTimeout(() => { if (!heard) onSilent() }, 2500) // 電腦通常沒有感測器
  return { ok: true, stop() { clearTimeout(timer); window.removeEventListener('devicemotion', listen) } }
}
