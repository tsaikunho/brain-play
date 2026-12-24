<script setup>
// 「今日挑戰」按鈕，放在 GameShell 的 title-actions；done 為今天的成績文字，還沒玩就留空
import { CalendarDays } from 'lucide-vue-next'

defineProps({ done: { type: String, default: '' } })
</script>

<template>
  <button class="pill-button pill-blue daily-button"><CalendarDays :size="18" /> 今日挑戰<template v-if="done">・完成 {{ done }}</template></button>
</template>
