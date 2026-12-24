// 簡單的合成音效（Web Audio），不需要音效檔。預設關閉，設定會記在瀏覽器。
import { ref } from 'vue'

const KEY = 'brain-play-sound'
export const soundOn = ref(localStorage.getItem(KEY) === 'on')
let ctx = null

export function toggleSound() {
  soundOn.value = !soundOn.value
  localStorage.setItem(KEY, soundOn.value ? 'on' : 'off')
  if (soundOn.value) play('tap')
}

const notes = {
  tap: [[660, 0.06]],
  good: [[660, 0.08], [880, 0.12]],
  bad: [[260, 0.16]],
  combo: [[660, 0.07], [880, 0.07], [1100, 0.12]],
  win: [[523, 0.12], [659, 0.12], [784, 0.12], [1047, 0.28]],
  lose: [[440, 0.16], [370, 0.16], [294, 0.3]],
}

// name 可為上方的音效名稱，或直接給頻率（Hz）
export function play(name, duration = 0.18) {
  if (!soundOn.value) return
  try {
    ctx ||= new (window.AudioContext || window.webkitAudioContext)()
    const seq = typeof name === 'number' ? [[name, duration]] : notes[name] || notes.tap
    let t = ctx.currentTime
    for (const [freq, len] of seq) {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'triangle'
      osc.frequency.value = freq
      gain.gain.setValueAtTime(0.0001, t)
      gain.gain.exponentialRampToValueAtTime(0.18, t + 0.015)
      gain.gain.exponentialRampToValueAtTime(0.0001, t + len)
      osc.connect(gain).connect(ctx.destination)
      osc.start(t)
      osc.stop(t + len + 0.02)
      t += len * 0.9
    }
  } catch { /* 瀏覽器不支援時安靜略過 */ }
}
