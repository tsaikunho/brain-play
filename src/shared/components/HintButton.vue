<script setup>
// 「提示」按鈕，count 為剩餘次數
import { Lightbulb } from 'lucide-vue-next'

defineProps({
  count: { type: Number, required: true },
  disabled: { type: Boolean, default: false },
})
</script>

<template>
  <button class="chip-button" :disabled="disabled || count <= 0"><Lightbulb :size="18" /> 提示 <b>{{ count }}</b></button>
</template>
