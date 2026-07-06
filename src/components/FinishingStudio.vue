<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import QrcodeVue from 'qrcode.vue'
import { Download, Images, Lock, Printer, RotateCcw, Smartphone } from 'lucide-vue-next'
import { useBoothStore } from '../stores/booth'
import { COLORWAYS, FILTERS } from '../config/booth'
import { canvasToBlob, composeSheet, downloadBlob, printImage } from '../composables/usePhotobooth'
import { isDemo, uploadSoftcopy } from '../services/backend'

const store = useBoothStore()
const preview = ref('')
const working = ref(false)
const link = ref<string | null>(null)
const linkState = ref<'idle' | 'sending' | 'error'>('idle')
const askPin = ref(false)
const pin = ref('')
const status = ref('')
let version = 0
let master: { key: string; blob: Blob } | null = null

const key = computed(() => `${store.s.filterId}:${store.s.colorwayId}`)
const options = () => ({ layout: store.layout, colorway: store.colorway, photos: store.s.photos, filter: store.s.filterId })
const stamp = () => `captur-${store.s.sessionId.slice(0, 8)}`
const paint = (bg: string[]) => (bg.length > 1 ? `linear-gradient(135deg, ${bg[0]}, ${bg[1]})` : bg[0])

async function render() {
  const mine = ++version
  const canvas = await composeSheet({ ...options(), scale: 0.5 })
  if (mine === version) preview.value = canvas.toDataURL('image/jpeg', 0.9)
}
watch(key, () => { link.value = null; linkState.value = 'idle'; void render() })
onMounted(render)
onBeforeUnmount(() => { version++ })

async function getMaster() {
  if (master?.key === key.value) return master.blob
  const k = key.value
  master = { key: k, blob: await canvasToBlob(await composeSheet(options())) }
  return master.blob
}

async function guard(task: () => Promise<void>) {
  if (working.value) return
  working.value = true
  status.value = ''
  try { await task() }
  catch { status.value = 'That did not work. Please try again or call staff.' }
  finally { working.value = false }
}

const download = () => guard(async () => downloadBlob(await getMaster(), `${stamp()}.png`))
const downloadRaw = () => guard(async () => {
  for (const [i, b] of store.s.photos.entries()) {
    downloadBlob(b, `${stamp()}-photo-${i + 1}.jpg`)
    await new Promise((r) => setTimeout(r, 300))
  }
})

const sendToPhone = () => guard(async () => {
  linkState.value = 'sending'
  const k = key.value
  try {
    const files = [{ name: 'captur.png', blob: await getMaster() }]
    if (store.tier!.rawPhotos) store.s.photos.forEach((blob, i) => files.push({ name: `photo-${i + 1}.jpg`, blob }))
    const url = await uploadSoftcopy(store.s.sessionId, files)
    if (k === key.value) { link.value = url; linkState.value = 'idle' }
  } catch { linkState.value = 'error' }
})

const print = () => guard(async () => {
  await printImage(await getMaster(), store.layout.paper, store.tier!.prints)
  store.s.printed = true
  status.value = 'Sent to the printer. Please wait by the tray.'
})

function staffReprint() {
  if (pin.value === (import.meta.env.VITE_STAFF_PIN || '2468')) {
    store.s.printed = false
    askPin.value = false
  } else status.value = 'Wrong PIN.'
  pin.value = ''
}

function finish() {
  if (confirm('Finish and erase these photos from the booth?')) void store.reset()
}
</script>

<template>
  <main class="grid min-h-dvh lg:h-dvh lg:grid-cols-[1fr_440px]">
    <section class="grid min-h-[60dvh] place-items-center bg-navy p-6 lg:min-h-0">
      <img v-if="preview" :src="preview" alt="Your finished print" class="max-h-[75dvh] max-w-full shadow-2xl lg:max-h-[88dvh]" />
      <p v-else class="text-mist">Developing your photos…</p>
    </section>

    <aside class="flex flex-col gap-6 p-6 lg:overflow-y-auto">
      <h2 class="text-5xl">Finishing studio</h2>
      <div role="radiogroup" aria-label="Filter" class="flex flex-wrap gap-2">
        <button v-for="f in FILTERS" :key="f.id" role="radio" :aria-checked="store.s.filterId === f.id"
          class="min-h-[44px] rounded-full border px-4 text-sm font-semibold"
          :class="store.s.filterId === f.id ? 'border-navy bg-navy text-mist' : 'border-navy/15 bg-white'"
          @click="store.s.filterId = f.id">{{ f.name }}</button>
      </div>
      <div role="radiogroup" aria-label="Frame colour" class="flex gap-3">
        <button v-for="c in COLORWAYS" :key="c.id" role="radio" :aria-checked="store.s.colorwayId === c.id" :aria-label="c.name" :title="c.name"
          class="h-11 w-11 rounded-full border border-navy/15" :class="{ 'ring-2 ring-emerald ring-offset-2': store.s.colorwayId === c.id }"
          :style="{ background: paint(c.background) }" @click="store.s.colorwayId = c.id" />
      </div>

      <div class="grid gap-2">
        <button class="btn-primary" :disabled="working" @click="download"><Download :size="18" /> Download softcopy</button>
        <button v-if="store.tier!.rawPhotos" class="btn-quiet" :disabled="working" @click="downloadRaw"><Images :size="18" /> Download raw photos</button>

        <template v-if="store.tier!.prints">
          <button class="btn-quiet" :disabled="working || store.s.printed" @click="print">
            <Printer :size="18" /> {{ store.s.printed ? 'Printed' : store.tier!.prints > 1 ? `Print ${store.tier!.prints} copies` : 'Print photo' }}
          </button>
          <button v-if="store.s.printed && !askPin" class="text-xs underline" @click="askPin = true">Printer problem? Staff reprint</button>
          <form v-if="askPin" class="flex gap-2" @submit.prevent="staffReprint">
            <input v-model="pin" type="password" inputmode="numeric" aria-label="Staff PIN" placeholder="Staff PIN" class="min-h-[48px] min-w-0 flex-1 rounded-full border border-navy/20 px-4" />
            <button class="btn-quiet">Unlock</button>
          </form>
        </template>
        <div v-else class="flex min-h-[48px] items-center justify-between gap-3 rounded-full border border-dashed border-navy/25 px-5 text-sm text-navy/60">
          <span class="flex items-center gap-2"><Lock :size="16" /> Print photo</span>
          <span class="rounded-full bg-ocean/10 px-3 py-1 text-xs font-semibold text-ocean">Paid sessions only</span>
        </div>
        <p v-if="status" class="text-sm" role="status">{{ status }}</p>
      </div>

      <div class="rounded-2xl border border-ocean/20 bg-white p-5 text-center">
        <template v-if="link">
          <QrcodeVue :value="link" :size="180" level="M" foreground="#0B1F3A" class="mx-auto" />
          <p class="mt-3 text-sm">Scan to save your photos. Join the studio Wi-Fi if the page does not open.</p>
        </template>
        <p v-else-if="isDemo" class="text-sm text-navy/70">Phone download is off in demo mode. Set <code>VITE_API_BASE</code> to turn on the QR link.</p>
        <template v-else>
          <p v-if="linkState === 'error'" class="mb-3 text-sm">Upload failed. The download button still works.</p>
          <button class="btn-quiet" :disabled="working" @click="sendToPhone"><Smartphone :size="18" /> {{ linkState === 'sending' ? 'Uploading…' : 'Get QR for my phone' }}</button>
        </template>
      </div>

      <button class="btn mt-auto bg-navy text-mist" @click="finish"><RotateCcw :size="18" /> Finish and reset booth</button>
    </aside>
  </main>
</template>
