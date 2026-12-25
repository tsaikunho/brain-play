<script setup>
// G22 散步探險隊：真的走路會前進，沿路遇見躲躲獸和寶物。
// 不是一局一局的遊戲，所以沒有用 GameShell；旅程的計算在 journey.js。
import { computed, onUnmounted, reactive, ref } from 'vue'
import { Anchor, ArrowLeft, Bell, Cherry, Clover, Coins, Compass, Crown, Feather, Footprints, Gem, HelpCircle, KeyRound, Leaf, Lock, LockKeyhole, Map as MapIcon, NotebookPen, Pause, Shell, Sparkles, Telescope, Volume2, VolumeX, X } from 'lucide-vue-next'
import { homeUrl, stickersUrl } from '../../shared/games'
import { useKeydown } from '../../shared/input'
import { getMascot } from '../../shared/mascot'
import { earnStars } from '../../shared/rewards'
import { play, soundOn, toggleSound } from '../../shared/sound'
import { readText, saveText } from '../../shared/storage'
import PocketLock from './PocketLock.vue'
import { art } from './art'
import { BEST_FRIEND, befriend, critters, findCritter, findTreasure, isOpen, loadJourney, MAX_DAY, MAX_QUEUE, regions, saveJourney, takeTreasure, treasures, walk } from './journey'
import { startSensor } from './pedometer'
import { makePuzzle } from './puzzles'

const WALKER_NAMES = { adult: '大人', child: '小朋友' }
const LEVELS = ['簡單', '普通', '困難']
const MISSES = 3 // 答錯幾次，躲躲獸就會躲起來
const HELP_KEY = 'brain-play-g22-help'
const icons = { clover: Clover, bell: Bell, feather: Feather, key: KeyRound, map: MapIcon, compass: Compass, shell: Shell, coins: Coins, anchor: Anchor, gem: Gem, telescope: Telescope, crown: Crown }
const guide = getMascot('lele-dragon-explorer').images

const journey = reactive(loadJourney())
const message = ref(journey.total ? '歡迎回來！今天想去哪裡散步呢？' : '按「開始走路」，帶著手機一起出發吧！')
const walking = ref(false)
const pocket = ref(false) // 口袋模式
const tab = ref('friends')
const dialog = ref('') // '' | 'help' | 'steps' | 'meet' | 'treasure' | 'card'
const typed = ref('')
const typedError = ref('')
const card = ref(null) // 圖鑑中打開的躲躲獸
const chest = ref(null) // 剛打開的寶物 { item, fresh }
const meet = reactive({ index: 0, critter: null, puzzle: null, hearts: 0, misses: 0, chosen: -1, removed: [], state: 'ask', reward: null, first: false })

const region = computed(() => regions.find(item => item.id === journey.region))
const nextRegion = computed(() => regions.find(item => !isOpen(journey, item)))
const friendCount = computed(() => Object.keys(journey.friends).length)
const treasureCount = computed(() => Object.keys(journey.treasures).length)
const allFound = computed(() => friendCount.value === critters.length && treasureCount.value === treasures.length)
const best = id => (journey.friends[id] || 0) >= BEST_FRIEND

const save = () => saveJourney(journey)

// ---- 走路 ----
let sensor = null, lock = null, unsaved = 0
async function keepAwake() {
  try { lock = await navigator.wakeLock?.request('screen') } catch { lock = null /* 不支援時，提醒玩家保持畫面開著 */ }
}
function report({ walked, found, berries, opened }) {
  if (opened.length) {
    play('win')
    navigator.vibrate?.([200, 100, 200])
    message.value = `走到新的地方了：${opened.map(item => item.name).join('、')}！可以在下面切換。`
  } else if (found.length) {
    play('combo')
    navigator.vibrate?.([200, 100, 200])
    message.value = walking.value ? '前面有動靜！先停在安全的地方，再點開來看。' : `沿路有 ${found.length} 個發現，點開來看看吧！`
  }
  if (berries) message.value += ` 還撿到 ${berries} 顆樹果。`
  if (!walked && journey.steps >= MAX_DAY) message.value = '今天走了好多路，好好休息，明天再出發吧！'
}
function onSteps(n) {
  const result = walk(journey, n)
  if (result.found.length || result.opened.length || result.berries || !result.walked) report(result)
  unsaved += n
  if (unsaved >= 10 || result.found.length) { unsaved = 0; save() }
}
async function startWalking() {
  const result = await startSensor(onSteps, () => {
    stopWalking()
    message.value = '這台裝置感覺不到腳步。用手機打開，或按「補登步數」輸入今天走的步數吧！'
  }, journey.walker)
  if (!result.ok) {
    message.value = result.reason === 'denied'
      ? '沒有取得動作感測的權限。重新整理網頁後再按一次並選「允許」，或用「補登步數」。'
      : '這台裝置沒有計步功能，可以按「補登步數」輸入今天走的步數！'
    return
  }
  sensor = result
  walking.value = true
  message.value = '出發！眼睛看前面，有發現會通知你，不用一直看手機。'
  keepAwake()
}
function stopWalking() {
  sensor?.stop()
  sensor = null
  lock?.release().catch(() => {})
  lock = null
  walking.value = false
  pocket.value = false
  save()
}
// 換人走：正在走路時，用新的靈敏度重新接上感測器
async function setWalker(id) {
  if (id === journey.walker) return
  journey.walker = id
  save()
  if (walking.value) {
    stopWalking()
    await startWalking()
  }
  message.value = id === 'child' ? '換成小朋友計步，比較輕、比較快的腳步也算得到！' : '換成大人計步了。'
}
function toggleWalking() {
  if (!walking.value) return startWalking()
  stopWalking()
  message.value = `休息一下！今天走了 ${journey.steps} 步，真棒！`
}
function unlock() {
  if (!pocket.value) return
  pocket.value = false
  message.value = journey.queue.length ? `解鎖了！有 ${journey.queue.length} 個發現，停下來看看吧！` : `解鎖了！今天走了 ${journey.steps} 步。`
}
let hidden = false
function onVisibility() {
  if (document.hidden) { hidden = walking.value; return save() }
  if (!hidden || !walking.value) return
  hidden = false
  keepAwake()
  message.value = '畫面關掉時算不到腳步，可以用「補登步數」把剛剛走的補回來！'
}
document.addEventListener('visibilitychange', onVisibility)
window.addEventListener('pagehide', save)
onUnmounted(() => {
  stopWalking()
  document.removeEventListener('visibilitychange', onVisibility)
  window.removeEventListener('pagehide', save)
})

// ---- 補登 ----
function openSteps() {
  typed.value = ''
  typedError.value = ''
  dialog.value = 'steps'
}
function addSteps() {
  const n = Number(typed.value)
  if (!Number.isInteger(n) || n <= 0) typedError.value = '請輸入今天的總步數，例如 3200。'
  else if (n > MAX_DAY) typedError.value = `一天最多算 ${MAX_DAY} 步喔！`
  else if (n <= journey.steps) typedError.value = `今天已經記錄 ${journey.steps} 步了，要輸入更大的數字才會增加。`
  else {
    const result = walk(journey, n - journey.steps)
    dialog.value = ''
    message.value = `補上 ${result.walked} 步！`
    report(result)
    save()
  }
}

// ---- 發現 ----
function openFinding(index) {
  const item = journey.queue[index]
  if (item.kind === 'treasure') {
    journey.queue.splice(index, 1)
    chest.value = { item: findTreasure(item.id), fresh: takeTreasure(journey, item.id) }
    play('good')
    dialog.value = 'treasure'
    return save()
  }
  Object.assign(meet, { index, critter: findCritter(item.id), puzzle: null, hearts: 0, misses: 0, reward: null, first: !journey.friends[item.id] })
  ask()
  dialog.value = 'meet'
}
function ask() {
  Object.assign(meet, { puzzle: makePuzzle(journey.level, meet.puzzle?.type), chosen: -1, removed: [], state: 'ask' })
}
function answer(i) {
  if (meet.state !== 'ask') return
  meet.chosen = i
  if (i === meet.puzzle.answer) {
    meet.hearts += 1
    play('good')
  } else {
    meet.misses += 1
    play('bad')
  }
  meet.state = 'told'
  if (meet.hearts >= meet.critter.rarity) return makeFriend()
  if (meet.misses >= MISSES) {
    journey.queue.splice(meet.index, 1)
    meet.state = 'gone'
    save()
  }
}
function makeFriend() {
  journey.queue.splice(meet.index, 1)
  befriend(journey, meet.critter.id)
  save()
  if (meet.first) meet.reward = earnStars('g22', meet.critter.rarity)
  meet.state = 'friend'
  play('win')
}
// 樹果：拿掉兩個錯的答案
function useBerry() {
  if (meet.state !== 'ask' || !journey.berries || meet.removed.length) return
  journey.berries -= 1
  meet.removed = meet.puzzle.options.map((_, i) => i).filter(i => i !== meet.puzzle.answer).slice(0, meet.puzzle.options.length - 2)
  save()
}
function optionClass(i) {
  if (meet.state === 'ask') return ''
  return i === meet.puzzle.answer ? 'right' : i === meet.chosen ? 'wrong' : ''
}

function chooseRegion(item) {
  if (!isOpen(journey, item)) {
    message.value = `再走 ${item.from - journey.total} 步，就能到${item.name}！`
    return
  }
  journey.region = item.id
  message.value = `我們到${item.name}散步吧！`
  save()
}
function setLevel(i) {
  journey.level = i
  save()
}
function openCard(critter) {
  card.value = critter
  dialog.value = 'card'
}
function close() {
  if (dialog.value === 'help') saveText(HELP_KEY, 'done')
  dialog.value = ''
}
useKeydown(event => { if (event.key === 'Escape') close() })
if (!readText(HELP_KEY)) dialog.value = 'help' // 第一次先看安全提醒
save()
</script>

<template>
  <main class="walk-page theme-teal" :class="`at-${region.id}`">
    <header class="walk-header">
      <a class="round-button" :href="homeUrl" aria-label="返回首頁"><ArrowLeft :size="22" /></a>
      <h1>散步探險隊</h1>
      <div class="header-actions">
        <button class="round-button" aria-label="遊戲說明" @click="dialog = 'help'"><HelpCircle :size="20" /></button>
        <button class="round-button" :aria-label="soundOn ? '關閉音效' : '開啟音效'" @click="toggleSound"><Volume2 v-if="soundOn" :size="20" /><VolumeX v-else :size="20" /></button>
      </div>
    </header>

    <section class="scene" :class="{ walking }" :style="{ '--step': journey.total }" aria-label="散步路上">
      <div class="layer hills"></div>
      <div class="layer bushes"></div>
      <div class="layer road"></div>
      <div class="step-count"><small>今天</small><strong>{{ journey.steps.toLocaleString() }}</strong><small>步</small></div>
      <img class="walker" :src="guide.wave.src" alt="樂樂龍揮著手散步" />
      <p class="walk-message" aria-live="polite">{{ message }}</p>
    </section>

    <div class="walk-actions">
      <button class="pill-button pill-large" :class="walking ? 'pill-blue' : 'pill-yellow'" @click="toggleWalking">
        <component :is="walking ? Pause : Footprints" :size="22" /> {{ walking ? '休息一下' : '開始走路' }}
      </button>
      <button v-if="walking" class="pill-button pocket-button" @click="pocket = true"><LockKeyhole :size="18" /> 口袋模式</button>
      <button class="pill-button pill-green" @click="openSteps"><NotebookPen :size="18" /> 補登步數</button>
    </div>

    <div class="walker-choice" role="group" aria-label="誰在走路">
      <span>誰在走路？</span>
      <button v-for="(name, id) in WALKER_NAMES" :key="id" :aria-pressed="journey.walker === id" @click="setWalker(id)">{{ name }}</button>
    </div>

    <section class="walk-card" aria-labelledby="finds-title">
      <h2 id="finds-title">沿路的發現 <small>{{ journey.queue.length }} / {{ MAX_QUEUE }}</small> <span class="berry"><Cherry :size="18" /> 樹果 {{ journey.berries }}</span></h2>
      <div v-if="journey.queue.length" class="finds">
        <button v-for="(item, i) in journey.queue" :key="`${i}-${item.id}`" class="find" :class="`find-${item.kind}`" @click="openFinding(i)">
          <component :is="item.kind === 'treasure' ? Sparkles : Leaf" :size="26" />
          <span>{{ item.kind === 'treasure' ? '亮晶晶' : '沙沙沙' }}</span>
        </button>
      </div>
      <p v-else>還沒有發現，再往前走走看！</p>
    </section>

    <section class="walk-card" aria-labelledby="region-title">
      <h2 id="region-title">散步地點 <small>一共走了 {{ journey.total.toLocaleString() }} 步</small></h2>
      <div class="regions">
        <button v-for="item in regions" :key="item.id" class="region" :class="[`at-${item.id}`, { active: item.id === journey.region, locked: !isOpen(journey, item) }]" :aria-pressed="item.id === journey.region" @click="chooseRegion(item)">
          <Lock v-if="!isOpen(journey, item)" :size="15" /> {{ item.name }}
          <small v-if="!isOpen(journey, item)">{{ item.from.toLocaleString() }} 步</small>
        </button>
      </div>
      <div v-if="nextRegion" class="progress-track" role="progressbar" :aria-label="`往${nextRegion.name}的進度`" aria-valuemin="0" :aria-valuemax="nextRegion.from" :aria-valuenow="journey.total"><span :style="{ width: `${journey.total / nextRegion.from * 100}%` }"></span></div>
    </section>

    <section class="walk-card">
      <div class="walk-tabs" role="tablist">
        <button role="tab" :aria-selected="tab === 'friends'" @click="tab = 'friends'">躲躲獸 {{ friendCount }} / {{ critters.length }}</button>
        <button role="tab" :aria-selected="tab === 'treasures'" @click="tab = 'treasures'">寶物 {{ treasureCount }} / {{ treasures.length }}</button>
      </div>
      <p v-if="allFound" class="all-found">全部收集到了！你是最棒的散步探險家！</p>
      <template v-for="place in regions" :key="place.id">
        <h3>{{ place.name }}</h3>
        <ul class="collection">
          <template v-if="tab === 'friends'">
            <li v-for="item in critters.filter(c => c.region === place.id)" :key="item.id">
              <button v-if="journey.friends[item.id]" class="friend" :class="{ best: best(item.id) }" @click="openCard(item)">
                <svg viewBox="0 0 100 100" aria-hidden="true" v-html="art[item.id]"></svg><span>{{ item.name }}</span>
              </button>
              <div v-else class="friend unknown"><svg viewBox="0 0 100 100" aria-hidden="true" v-html="art[item.id]"></svg><span>？？？</span></div>
            </li>
          </template>
          <template v-else>
            <li v-for="item in treasures.filter(t => t.region === place.id)" :key="item.id">
              <div class="friend" :class="{ unknown: !journey.treasures[item.id] }"><component :is="icons[item.id]" class="treasure-icon" /><span>{{ journey.treasures[item.id] ? item.name : '？？？' }}</span></div>
            </li>
          </template>
        </ul>
      </template>
    </section>

    <section class="walk-card level-card">
      <h2>動腦小題的難度</h2>
      <div class="walk-tabs">
        <button v-for="(name, i) in LEVELS" :key="name" :aria-pressed="journey.level === i" @click="setLevel(i)">{{ name }}</button>
      </div>
    </section>

    <PocketLock v-if="pocket" :steps="journey.steps" :finds="journey.queue.length" @unlock="unlock" />

    <div v-if="dialog" class="modal-backdrop" @click.self="dialog !== 'meet' && close()">
      <section class="help-modal walk-modal" role="dialog" aria-modal="true" :aria-label="{ help: '遊戲說明', steps: '補登步數', meet: '遇見躲躲獸', treasure: '發現寶物', card: '躲躲獸介紹' }[dialog]">
        <button class="round-button modal-close" aria-label="關閉" @click="close"><X :size="20" /></button>

        <template v-if="dialog === 'help'">
          <h2>一起去散步！</h2>
          <p class="safety">走路時眼睛看前面！要看手機，先停在安全的地方。過馬路和騎車時不要玩，小朋友請和大人一起出門。</p>
          <ol>
            <li>按「開始走路」，拿著手機走，畫面要保持開著。要放進口袋時，先按「口袋模式」鎖住按鈕，按住鎖頭就能解開。</li>
            <li>小朋友走的時候，把「誰在走路」換成「小朋友」，會算得比較準。坐車時請先按「休息一下」。</li>
            <li>走一段路就會有發現，手機會發出聲音或震動（聲音要先打開，有些手機不會震動）。發現不會跑掉，回家再看也可以。</li>
            <li>「沙沙沙」是躲躲獸，答對動腦小題就能交朋友，越稀有要答對越多題。</li>
            <li>「亮晶晶」是寶物。重複的寶物會變成樹果，可以幫你刪掉錯的答案。</li>
            <li>畫面關掉時算不到腳步，可以把手機健康 App 的今日步數用「補登步數」加進來。</li>
          </ol>
          <button class="pill-button pill-yellow" @click="close">知道了！</button>
        </template>

        <form v-else-if="dialog === 'steps'" @submit.prevent="addSteps">
          <h2>補登步數</h2>
          <label for="steps-input">手機或手環上，今天一共走了幾步？</label>
          <input id="steps-input" v-model.trim="typed" inputmode="numeric" autocomplete="off" placeholder="例如 3200" />
          <p>目前記錄 {{ journey.steps.toLocaleString() }} 步，只會加上多出來的部分。</p>
          <p v-if="typedError" class="error" role="alert">{{ typedError }}</p>
          <button class="pill-button pill-yellow">加進來</button>
        </form>

        <template v-else-if="dialog === 'treasure'">
          <h2>{{ chest.fresh ? '發現新寶物！' : '又找到一個！' }}</h2>
          <div class="portrait"><component :is="icons[chest.item.id]" class="treasure-icon" /></div>
          <h3>{{ chest.item.name }}</h3>
          <p>{{ chest.fresh ? '已經放進寶物收藏了。' : '這個已經有了，換成 2 顆樹果！' }}</p>
          <button class="pill-button pill-yellow" @click="close">收下</button>
        </template>

        <template v-else-if="dialog === 'card'">
          <h2>{{ card.name }}</h2>
          <div class="portrait" :class="{ best: best(card.id) }"><svg viewBox="0 0 100 100" aria-hidden="true" v-html="art[card.id]"></svg></div>
          <p class="rarity" :aria-label="`稀有度 ${card.rarity}`">{{ '★'.repeat(card.rarity) }}</p>
          <p>{{ card.about }}</p>
          <p>{{ best(card.id) ? `見面 ${journey.friends[card.id]} 次，是最好的朋友！` : `見面 ${journey.friends[card.id]} 次，${BEST_FRIEND} 次就會變成最好的朋友。` }}</p>
        </template>

        <template v-else>
          <h2>{{ meet.state === 'friend' ? (meet.first ? `和${meet.critter.name}變成朋友了！` : `又見到${meet.critter.name}了！`) : meet.state === 'gone' ? '牠害羞躲起來了' : meet.first ? '遇見新的躲躲獸！' : `是${meet.critter.name}！` }}</h2>
          <div class="portrait" :class="{ joined: meet.state === 'friend', hiding: meet.state === 'gone' }"><svg viewBox="0 0 100 100" aria-hidden="true" v-html="art[meet.critter.id]"></svg></div>
          <p class="hearts" :aria-label="`友情 ${meet.hearts}，需要 ${meet.critter.rarity}`"><span v-for="n in meet.critter.rarity" :key="n" :class="{ off: n > meet.hearts }">♥</span></p>

          <template v-if="meet.state === 'friend'">
            <p>{{ meet.puzzle.why }}</p>
            <p>{{ meet.critter.about }}</p>
            <a v-if="meet.reward" class="reward-link" :href="stickersUrl">得到 {{ meet.reward.gained + meet.reward.bonus }} 顆星星{{ meet.reward.bonus ? `（今天第一次 +${meet.reward.bonus}）` : '' }}<br />共 {{ meet.reward.stars }} 顆，去換貼紙 →</a>
            <button class="pill-button pill-yellow" @click="close">太好了！</button>
          </template>
          <template v-else-if="meet.state === 'gone'">
            <p>{{ meet.puzzle.why }}</p>
            <p>沒關係，繼續散步，下次還會遇到牠！</p>
            <button class="pill-button pill-yellow" @click="close">繼續走</button>
          </template>
          <template v-else>
            <p class="prompt">{{ meet.puzzle.prompt }}</p>
            <div v-if="meet.puzzle.show.length" class="show" :class="{ words: meet.puzzle.words }"><span v-for="(text, i) in meet.puzzle.show" :key="i">{{ text }}</span></div>
            <div class="options">
              <button v-for="(option, i) in meet.puzzle.options" :key="option" :class="optionClass(i)" :disabled="meet.state !== 'ask' || meet.removed.includes(i)" @click="answer(i)">{{ option }}</button>
            </div>
            <template v-if="meet.state === 'told'">
              <p aria-live="polite">{{ meet.chosen === meet.puzzle.answer ? '答對了！' : '差一點！' }}{{ meet.puzzle.why }}</p>
              <button class="pill-button pill-yellow" @click="ask">下一題</button>
            </template>
            <template v-else>
              <p>還可以答錯 {{ MISSES - meet.misses - 1 }} 次</p>
              <button class="chip-button berry-button" :disabled="!journey.berries || meet.removed.length > 0" @click="useBerry"><Cherry :size="18" /> 用樹果刪掉錯的答案 <b>{{ journey.berries }}</b></button>
            </template>
          </template>
        </template>
      </section>
    </div>
  </main>
</template>

<style lang="scss" src="./style.scss"></style>
