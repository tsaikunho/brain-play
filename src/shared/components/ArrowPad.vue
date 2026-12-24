<script setup>
// 棋盤下方的方向按鈕
import { ArrowLeft, ArrowDown, ArrowUp, ArrowRight } from 'lucide-vue-next'

defineProps({
  disabled: { type: Boolean, default: false },
  hint: { type: String, default: '' },
})
const emit = defineEmits(['move'])

const arrows = [
  { direction: 'left', label: '向左', color: 'red', icon: ArrowLeft },
  { direction: 'down', label: '向下', color: 'yellow', icon: ArrowDown },
  { direction: 'up', label: '向上', color: 'green', icon: ArrowUp },
  { direction: 'right', label: '向右', color: 'blue', icon: ArrowRight },
]
</script>

<template>
  <div class="board-controls">
    <button
      v-for="item in arrows" :key="item.direction" class="arrow-button" :class="`arrow-${item.color}`"
      :disabled="disabled" :aria-label="item.label" @click="emit('move', item.direction)"
    ><component :is="item.icon" :stroke-width="3" /></button>
  </div>
  <p class="keyboard-hint">{{ hint }}</p>
</template>
