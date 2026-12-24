<script setup>
// 用簡單的 SVG 圖形組成風景（房子、樹、氣球……），每局隨機產生。
// 這裡只畫場景物件，不畫遊戲角色。
defineProps({ items: { type: Array, required: true } })
const dark = '#7a522f'
</script>

<template>
  <g v-for="item in items" :key="item.id" :transform="`translate(${item.x} ${item.y}) scale(${item.s})`" :opacity="item.hidden ? 0 : 1">
    <template v-if="item.type === 'house'">
      <rect x="-16" y="-4" width="32" height="24" rx="2" :fill="item.color" />
      <polygon points="-21,-3 0,-22 21,-3" :fill="item.color2" />
      <rect x="-4" y="7" width="8" height="13" rx="1.5" :fill="dark" />
      <rect x="6" y="1" width="7" height="7" rx="1" fill="#cfe8fb" />
      <rect x="-13" y="1" width="7" height="7" rx="1" fill="#cfe8fb" />
    </template>
    <template v-else-if="item.type === 'tree'">
      <rect x="-3" y="2" width="6" height="18" rx="2" :fill="dark" />
      <circle cx="0" cy="-8" r="13" :fill="item.color" />
      <circle cx="-9" cy="0" r="8" :fill="item.color" />
      <circle cx="9" cy="0" r="8" :fill="item.color" />
      <circle cx="-4" cy="-10" r="2.4" :fill="item.color2" />
      <circle cx="6" cy="-3" r="2.4" :fill="item.color2" />
    </template>
    <template v-else-if="item.type === 'sun'">
      <g :stroke="item.color" stroke-width="3" stroke-linecap="round">
        <line v-for="a in 8" :key="a" :x1="Math.cos(a * Math.PI / 4) * 15" :y1="Math.sin(a * Math.PI / 4) * 15" :x2="Math.cos(a * Math.PI / 4) * 20" :y2="Math.sin(a * Math.PI / 4) * 20" />
      </g>
      <circle r="11" :fill="item.color" />
    </template>
    <template v-else-if="item.type === 'cloud'">
      <ellipse cx="0" cy="2" rx="20" ry="8" :fill="item.color" />
      <circle cx="-7" cy="-2" r="8" :fill="item.color" />
      <circle cx="6" cy="-4" r="10" :fill="item.color" />
    </template>
    <template v-else-if="item.type === 'flower'">
      <line x1="0" y1="0" x2="0" y2="18" stroke="#5f9a3a" stroke-width="3" />
      <ellipse cx="5" cy="13" rx="5" ry="2.5" fill="#6db34b" />
      <circle v-for="a in 5" :key="a" :cx="Math.cos(a * 1.2566) * 6" :cy="Math.sin(a * 1.2566) * 6" r="5" :fill="item.color" />
      <circle r="4" :fill="item.color2" />
    </template>
    <template v-else-if="item.type === 'balloon'">
      <path d="M0 13 q4 6 -1 11 q-4 5 1 10" fill="none" stroke="#9b8574" stroke-width="1.2" />
      <ellipse cx="0" cy="0" rx="10" ry="13" :fill="item.color" />
      <polygon points="-2,13 2,13 0,16" :fill="item.color" />
      <ellipse cx="-4" cy="-5" rx="2.5" ry="4" fill="#fff8" />
    </template>
    <template v-else-if="item.type === 'mushroom'">
      <rect x="-5" y="0" width="10" height="13" rx="3" fill="#fbecd3" />
      <path d="M-15 2 a15 14 0 0 1 30 0 z" :fill="item.color" />
      <circle cx="-6" cy="-5" r="2.6" fill="#fff" /><circle cx="5" cy="-7" r="2.2" fill="#fff" /><circle cx="9" cy="-1" r="1.8" fill="#fff" />
    </template>
    <template v-else-if="item.type === 'star'">
      <polygon points="0,-12 3.5,-4 12,-3.5 5.5,2.5 7.5,11 0,6.5 -7.5,11 -5.5,2.5 -12,-3.5 -3.5,-4" :fill="item.color" />
    </template>
    <template v-else-if="item.type === 'kite'">
      <path d="M0 16 q-6 6 0 10 q6 4 0 10" fill="none" :stroke="item.color2" stroke-width="1.5" />
      <polygon points="0,-15 11,0 0,16 -11,0" :fill="item.color" />
      <line x1="0" y1="-15" x2="0" y2="16" stroke="#fff9" stroke-width="1.2" /><line x1="-11" y1="0" x2="11" y2="0" stroke="#fff9" stroke-width="1.2" />
    </template>
    <template v-else-if="item.type === 'car'">
      <rect x="-18" y="-4" width="36" height="12" rx="4" :fill="item.color" />
      <path d="M-10 -4 l4 -8 h12 l5 8 z" :fill="item.color" />
      <rect x="-5" y="-10" width="5" height="5" rx="1" fill="#cfe8fb" /><rect x="2" y="-10" width="5" height="5" rx="1" fill="#cfe8fb" />
      <circle cx="-10" cy="9" r="4.5" fill="#5a4a42" /><circle cx="10" cy="9" r="4.5" fill="#5a4a42" />
    </template>
    <template v-else-if="item.type === 'bird'">
      <path d="M-10 0 q5 -7 10 0 q5 -7 10 0" fill="none" :stroke="item.color" stroke-width="2.6" stroke-linecap="round" />
    </template>
  </g>
</template>
