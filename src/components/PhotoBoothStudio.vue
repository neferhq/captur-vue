<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Camera, FlipHorizontal2, Grid3x3, Lock, RefreshCw } from 'lucide-vue-next'
import { useBoothStore } from '../stores/booth'
import { usePhotobooth } from '../composables/usePhotobooth'
import { RETAKE_WINDOW_MS } from '../config/booth'

const store = useBoothStore()
const { bindVideo, devices, deviceId, mirrored, ready, error, flashing,
  startCamera, toggleMirror, captureFrame, unlockAudio, beep, triggerFlash } = usePhotobooth()

const showGrid = ref(true)
const busy = ref(false)
const count = ref(0)
const activeSlot = ref(0)
const pending = ref<(Blob | undefined)[] | null>(null)
const message = ref('')
const now = ref(Date.now())
let alive = true
let ticker: number | undefined
let advance: number | undefined

const slots = computed(() => store.layout.slots)
const shot = computed(() => store.s.takesUsed > 0)
const msLeft = computed(() => (store.s.retakeDeadline === null ? RETAKE_WINDOW_MS : Math.max(0, store.s.retakeDeadline - now.value)))
const clock = computed(() => {
  const s = Math.ceil(msLeft.value / 1000)
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
})
const canRetake = computed(() => shot.value && !busy.value && ready.value && store.canRetake(now.value))
const aspect = computed(() => slots.value[0].w / slots.value[0].h)

const thumbs = ref<(string | undefined)[]>([])
const revoke = () => thumbs.value.forEach((u) => u && URL.revokeObjectURL(u))
watch(() => pending.value ?? store.s.photos, (list) => {
  revoke()
  thumbs.value = slots.value.map((_, i) => (list[i] ? URL.createObjectURL(list[i]!) : undefined))
}, { immediate: true, deep: true })

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

async function runSequence(targets: number[]) {
  if (busy.value || !ready.value) return
  if (shot.value && !store.canRetake()) return 
  busy.value = true
  message.value = ''
  unlockAudio()
  const next: (Blob | undefined)[] = [...store.s.photos]
  if (targets.length > 1) targets.forEach((i) => (next[i] = undefined))
  pending.value = next
  try {
    for (const i of targets) {
      activeSlot.value = i
      for (let n = 3; n > 0; n--) {
        count.value = n
        beep()
        await wait(1000)
        if (!alive) return
      }
      count.value = 0
      triggerFlash()
      next[i] = await captureFrame()
      pending.value = [...next]
      await wait(700)
      if (!alive) return
    }
    store.commitTake(next as Blob[])
    now.value = Date.now()
  } catch {
    message.value = 'That take failed and was not counted. Check the camera and try again.'
  } finally {
    count.value = 0
    pending.value = null
    busy.value = false
    settle()
  }
}

const takeAll = () => runSequence(slots.value.map((_, i) => i))

function settle() {
  if (busy.value || !shot.value || advance !== undefined) return
  const timedOut = store.s.retakeDeadline !== null && now.value >= store.s.retakeDeadline
  if (!store.s.locked && !timedOut && store.takesLeft > 0) return
  store.lock()
  if (store.tier!.takes === 1) { store.s.stage = 'finish'; return }
  message.value = timedOut ? 'Waktu retake habis — foto terkunci' : 'Jatah retake habis — foto terkunci'
  advance = window.setTimeout(() => (store.s.stage = 'finish'), 2600)
}

function usePhotos() {
  store.lock()
  store.s.stage = 'finish'
}

onMounted(() => {
  void startCamera()
  ticker = window.setInterval(() => { now.value = Date.now(); settle() }, 200)
  settle()
})
onBeforeUnmount(() => {
  alive = false
  clearInterval(ticker)
  clearTimeout(advance)
  revoke()
})
</script>

<template>
  <main class="flex min-h-dvh flex-col gap-4 bg-navy p-3 text-mist sm:p-6 lg:h-dvh lg:flex-row">
    <section class="relative flex flex-col gap-3 lg:min-h-0 lg:flex-1">
      <!-- Camera HUD -->
      <div class="flex flex-wrap items-center gap-2">
        <label class="sr-only" for="camera">Camera</label>
        <select id="camera" :value="deviceId" :disabled="busy"
          class="min-h-[48px] min-w-0 flex-1 rounded-full border border-ocean-light/30 bg-white/10 px-4 text-sm backdrop-blur-md [&>option]:text-navy"
          @change="startCamera(($event.target as HTMLSelectElement).value)">
          <option v-for="(d, i) in devices" :key="d.deviceId" :value="d.deviceId">{{ d.label || `Camera ${i + 1}` }}</option>
        </select>
        <button class="btn-glass !px-4" :aria-pressed="mirrored" :disabled="busy" @click="toggleMirror"><FlipHorizontal2 :size="18" /> Mirror</button>
        <button class="btn-glass !px-4" :aria-pressed="showGrid" @click="showGrid = !showGrid"><Grid3x3 :size="18" /> Grid</button>
      </div>

      <!-- Viewfinder: same aspect as the print slot, so nothing is cropped by surprise -->
      <div class="viewfinder-wrap grid min-h-0 flex-1 place-items-center">
        <div class="viewfinder relative overflow-hidden rounded-2xl border border-ocean-light/25 bg-black/40" :style="{ '--ar': aspect }">
          <video :ref="bindVideo" autoplay playsinline muted class="h-full w-full object-cover" :class="{ '-scale-x-100': mirrored }" />
          <div v-if="showGrid && ready" class="pointer-events-none absolute inset-0" aria-hidden="true">
            <i class="absolute inset-y-0 left-1/3 w-px bg-white/25" /><i class="absolute inset-y-0 left-2/3 w-px bg-white/25" />
            <i class="absolute inset-x-0 top-1/3 h-px bg-white/25" /><i class="absolute inset-x-0 top-2/3 h-px bg-white/25" />
          </div>
          <div v-if="count" :key="count" class="count absolute inset-0 grid place-items-center text-[clamp(7rem,24vw,16rem)] font-bold tabular-nums drop-shadow-2xl" aria-live="assertive">{{ count }}</div>
          <p v-if="busy" class="absolute bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-navy/60 px-4 py-1.5 text-sm backdrop-blur">Photo {{ activeSlot + 1 }} of {{ slots.length }}</p>
          <div v-if="error" class="absolute inset-0 grid place-content-center gap-4 bg-navy/90 p-6 text-center" role="alert">
            <p>{{ error }}</p><button class="btn-primary mx-auto" @click="startCamera()">Retry camera</button>
          </div>
          <p v-else-if="!ready" class="absolute inset-0 grid place-items-center text-mist/70">Starting camera…</p>
        </div>
      </div>
    </section>

    <aside class="flex shrink-0 flex-col gap-4 rounded-3xl border border-ocean-light/20 bg-white/[0.06] p-5 lg:w-[340px] lg:overflow-y-auto">
      <div v-if="store.tier!.takes > 1">
        <p class="text-sm text-mist/70">{{ shot ? 'Time left to retake' : 'Retake time, starts after your first take' }}</p>
        <p class="text-7xl font-bold tabular-nums" :class="shot && msLeft <= 10000 ? 'text-ocean-light' : ''" role="timer">{{ clock }}</p>
        <div class="mt-2 h-1 rounded bg-white/15"><div class="h-full rounded bg-emerald-bright" :style="{ width: `${(msLeft / RETAKE_WINDOW_MS) * 100}%` }" /></div>
        <p class="mt-3 text-sm">{{ store.takesLeft }} of {{ store.tier!.takes }} takes left</p>
      </div>
      <p v-else class="text-sm text-mist/80">One take, so make it count. There are no retakes on {{ store.tier!.name }}.</p>

      <ol class="grid gap-2" :class="slots.length > 2 ? 'grid-cols-4 lg:grid-cols-2' : 'grid-cols-2 lg:grid-cols-1'">
        <li v-for="(_, i) in slots" :key="i" class="relative overflow-hidden rounded-lg border bg-white/5"
          :class="busy && activeSlot === i ? 'border-emerald-bright' : 'border-white/15'" :style="{ aspectRatio: aspect }">
          <img v-if="thumbs[i]" :src="thumbs[i]" :alt="`Photo ${i + 1}`" class="h-full w-full object-cover" />
          <span v-else class="grid h-full place-items-center font-display text-3xl text-mist/40">{{ i + 1 }}</span>
          <button v-if="canRetake" class="absolute inset-x-1 bottom-1 flex min-h-[36px] items-center justify-center gap-1.5 rounded-md bg-navy/70 text-xs font-semibold backdrop-blur hover:bg-navy"
            :aria-label="`Retake photo ${i + 1}`" @click="runSequence([i])"><RefreshCw :size="13" /> Retake</button>
        </li>
      </ol>

      <div class="mt-auto grid gap-2">
        <p v-if="message" class="flex items-center gap-3 rounded-2xl bg-ocean/30 p-4 text-sm font-semibold" role="status"><Lock :size="18" class="shrink-0" /> {{ message }}</p>
        <button v-if="!shot" class="btn-primary !min-h-[60px] !text-base" :disabled="!ready || busy" @click="takeAll"><Camera :size="20" /> {{ busy ? 'Hold your pose' : 'Take photos' }}</button>
        <template v-else-if="!store.s.locked">
          <button class="btn-glass" :disabled="!canRetake" @click="takeAll"><RefreshCw :size="18" /> Retake all</button>
          <button class="btn-primary" :disabled="busy" @click="usePhotos">Use these photos</button>
          <p class="text-center text-xs text-mist/60">Each retake, one photo or all, uses one take.</p>
        </template>
      </div>
    </aside>

    <div class="pointer-events-none fixed inset-0 z-50 bg-white transition-opacity" :class="flashing ? 'opacity-100 duration-0' : 'opacity-0 duration-500'" aria-hidden="true" />
  </main>
</template>

<style scoped>
.viewfinder { width: 100%; aspect-ratio: var(--ar); }
@media (min-width: 1024px) {
  .viewfinder-wrap { container-type: size; }
  .viewfinder { width: min(100cqw, 100cqh * var(--ar)); }
}
.count { animation: pop 0.9s ease-out both; }
@keyframes pop { from { transform: scale(1.35); opacity: 0; } 25% { opacity: 1; } to { transform: scale(1); opacity: 0.85; } }
</style>
