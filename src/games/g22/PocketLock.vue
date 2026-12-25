<script setup>
// 口袋模式：全黑畫面蓋住所有按鈕，長按才能解開；計步照常進行。
import { onMounted, onUnmounted, ref } from 'vue'
import { LockKeyhole } from 'lucide-vue-next'

defineProps({ steps: { type: Number, required: true }, finds: { type: Number, required: true } })
const emit = defineEmits(['unlock'])

const HOLD = 1500 // 要按住多久（毫秒）
const dialog = ref(null)
const holding = ref(false)
let timer = 0, alive = true

function hold() {
  release()
  holding.value = true
  timer = setTimeout(() => emit('unlock'), HOLD)
}
function release() {
  clearTimeout(timer)
  holding.value = false
}
// 口袋裡常常同時碰到好幾個地方：有第二個觸點就不算
function onTouch(event) {
  if (!event.isPrimary) release()
}
function onKey(event) {
  if (event.key !== 'Enter' && event.key !== ' ') return
  event.preventDefault()
  if (!event.repeat) hold()
}

onMounted(async () => {
  // 全螢幕可避免碰到網址列；iPhone 不支援時照樣可以鎖
  try { await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }) } catch { /* 不支援 */ }
  if (alive) dialog.value.showModal() // 其他按鈕會一起失效
  else leaveFullscreen()
})
function leaveFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
}
onUnmounted(() => {
  alive = false
  release()
  leaveFullscreen()
})
</script>

<template>
  <dialog ref="dialog" class="pocket" aria-label="口袋模式" @cancel.prevent @close="emit('unlock')" @contextmenu.prevent @pointerdown="onTouch">
    <p class="pocket-title">口袋模式</p>
    <p class="pocket-steps"><strong>{{ steps.toLocaleString() }}</strong> 步</p>
    <p>{{ finds ? `有 ${finds} 個發現在等你` : '繼續往前走吧' }}</p>
    <button
      class="pocket-unlock" :class="{ holding }" :style="{ '--hold': `${HOLD}ms` }"
      @pointerdown="$event.isPrimary && hold()" @pointerup="release" @pointercancel="release" @pointerleave="release"
      @keydown="onKey" @keyup="release" @blur="release"
    ><LockKeyhole :size="34" /><span>按住解鎖</span></button>
    <p class="pocket-note">走路時眼睛看前面，不要按手機側邊的電源鍵，螢幕關掉就不能計步。</p>
  </dialog>
</template>
