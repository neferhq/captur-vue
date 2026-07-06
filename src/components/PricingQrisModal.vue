<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import QrcodeVue from 'qrcode.vue'
import { ArrowLeft, Check, Loader2, Minus, X } from 'lucide-vue-next'
import { useBoothStore } from '../stores/booth'
import { TIERS, formatRupiah } from '../config/booth'
import { createPayment, getPaymentStatus, isDemo, simulatePayment } from '../services/backend'
import type { Tier } from '../types/photobooth'

const store = useBoothStore()
const merchant = {
  name: import.meta.env.VITE_MERCHANT_NAME || 'Captur Studio',
  id: import.meta.env.VITE_MERCHANT_ID || 'ID-DEMO-0000'
}

const pendingTier = ref<Tier | null>(null)
const phase = ref<'creating' | 'waiting' | 'paid' | 'expired' | 'error'>('creating')
const notice = ref('')
const checking = ref(false)
const now = ref(Date.now())
const dialog = ref<HTMLDialogElement | null>(null)
let tick: number | undefined
let poll: number | undefined
let unlock: number | undefined
let attempt = 0

const remaining = computed(() => Math.max(0, (store.s.payment?.expiresAt ?? 0) - now.value))
const clock = computed(() => {
  const s = Math.ceil(remaining.value / 1000)
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
})

function choose(tier: Tier) {
  if (tier.price === 0) return store.selectTier(tier.id)
  pendingTier.value = tier
  dialog.value?.showModal()
  void newCharge()
}

async function newCharge() {
  const mine = ++attempt
  stopPolling()
  phase.value = 'creating'
  notice.value = ''
  store.s.payment = null
  try {
    const payment = await createPayment(pendingTier.value!.price, store.s.sessionId)
    if (mine !== attempt) return
    store.s.tierId = pendingTier.value!.id
    store.s.payment = payment
    watchPayment()
  } catch {
    if (mine === attempt) phase.value = 'error'
  }
}

function watchPayment() {
  phase.value = 'waiting'
  now.value = Date.now()
  tick = window.setInterval(() => (now.value = Date.now()), 250)
  const loop = async () => {
    await check()
    if (phase.value === 'waiting') poll = window.setTimeout(loop, 2500)
  }
  void loop()
}

async function check(manual = false) {
  const payment = store.s.payment
  if (!payment || phase.value !== 'waiting' || (checking.value && !manual)) return
  const mine = attempt
  checking.value = true
  try {
    const status = await getPaymentStatus(payment.id)
    if (mine !== attempt || phase.value !== 'waiting') return
    if (status === 'paid') return paid()
    if (status === 'expired' || Date.now() >= payment.expiresAt) { phase.value = 'expired'; stopPolling() }
    else if (manual) notice.value = 'Payment not received yet. It can take a few seconds.'
  } catch {
    if (mine === attempt) notice.value = 'Connection lost. Still trying. If you have paid, please call staff.'
  } finally {
    checking.value = false
  }
}

function paid() {
  phase.value = 'paid'
  stopPolling()
  unlock = window.setTimeout(() => store.selectTier(pendingTier.value!.id), 1200)
}

function verify() {
  if (isDemo) simulatePayment(store.s.payment!.id)
  void check(true)
}

function stopPolling() { clearInterval(tick); clearTimeout(poll) }

function cancel() {
  if (phase.value === 'paid') return
  attempt++
  stopPolling()
  dialog.value?.close()
  pendingTier.value = null
  store.s.payment = null
  store.s.tierId = null
}

onMounted(() => {
  if (store.s.payment && store.tier) {
    pendingTier.value = store.tier
    dialog.value?.showModal()
    watchPayment()
  }
})
onBeforeUnmount(() => { attempt++; stopPolling(); clearTimeout(unlock) })
</script>

<template>
  <main class="mx-auto flex min-h-dvh max-w-6xl flex-col justify-center px-5 py-10">
    <button class="mb-8 inline-flex min-h-[44px] items-center gap-2 self-start text-sm font-semibold" @click="store.reset()">
      <ArrowLeft :size="18" /> Back
    </button>
    <h2 class="text-5xl sm:text-6xl">Choose your session</h2>
    <p class="mt-3 text-navy/70">Your package sets how many takes and prints you get.</p>

    <ul class="mt-10 grid items-stretch gap-5 md:grid-cols-3">
      <li v-for="tier in TIERS" :key="tier.id" class="flex flex-col rounded-2xl p-7"
        :class="tier.id === 'deluxe' ? 'bg-navy text-mist' : 'border border-ocean/15 bg-white'">
        <!-- One sheet of paper per included print -->
        <div class="mb-6 flex h-16 items-end gap-2" aria-hidden="true">
          <span v-if="!tier.prints" class="h-16 w-9 rounded-sm border border-dashed border-current opacity-40" />
          <span v-for="n in tier.prints" :key="n" class="grid h-16 w-9 gap-0.5 rounded-sm p-1 shadow-md"
            :class="tier.id === 'deluxe' ? 'bg-emerald-bright' : 'bg-navy'">
            <i v-for="k in 4" :key="k" class="bg-mist/80" />
          </span>
        </div>
        <h3 class="text-4xl">{{ tier.name }}</h3>
        <p class="mt-1 text-2xl font-bold tabular-nums">{{ formatRupiah(tier.price) }}</p>
        <ul class="my-6 space-y-3 text-sm">
          <li v-for="(f, i) in tier.features" :key="f" class="flex gap-3">
            <Minus v-if="tier.id === 'lite' && i > 0" :size="18" class="shrink-0 opacity-50" />
            <Check v-else :size="18" class="shrink-0 text-emerald-bright" />
            {{ f }}
          </li>
        </ul>
        <button class="mt-auto" :class="tier.price ? 'btn-primary' : 'btn-quiet'" @click="choose(tier)">
          {{ tier.price ? `Pay ${formatRupiah(tier.price)}` : 'Start free' }}
        </button>
      </li>
    </ul>

    <dialog ref="dialog" aria-labelledby="pay-title" @cancel.prevent="cancel"
      class="w-[min(92vw,400px)] rounded-3xl bg-white p-0 text-navy shadow-2xl backdrop:bg-navy/70 backdrop:backdrop-blur-sm">
      <div v-if="pendingTier" class="p-7 text-center">
        <div class="flex items-start justify-between text-left">
          <div>
            <h3 id="pay-title" class="text-3xl">Pay with QRIS</h3>
            <p class="text-sm text-navy/60">{{ merchant.name }}, {{ merchant.id }}</p>
          </div>
          <button v-if="phase !== 'paid'" class="grid h-11 w-11 place-items-center rounded-full hover:bg-mist" aria-label="Cancel payment" @click="cancel"><X :size="20" /></button>
        </div>
        <p class="mt-5 text-4xl font-bold tabular-nums">{{ formatRupiah(pendingTier.price) }}</p>
        <p class="text-sm text-navy/60">{{ pendingTier.name }}</p>

        <div class="mx-auto mt-5 grid h-60 w-60 place-items-center rounded-2xl border border-ocean/20 bg-mist" aria-live="polite">
          <Loader2 v-if="phase === 'creating'" class="animate-spin" :size="32" />
          <QrcodeVue v-else-if="phase === 'waiting' && store.s.payment" :value="store.s.payment.qrString" :size="210" level="M" foreground="#0B1F3A" background="#F2F8F7" />
          <div v-else-if="phase === 'paid'" class="text-emerald"><Check :size="56" class="mx-auto" /><p class="mt-2 font-semibold">Payment received</p></div>
          <p v-else class="px-6 text-sm">{{ phase === 'expired' ? 'This code has expired.' : 'Could not create a payment code. Check the connection.' }}</p>
        </div>

        <template v-if="phase === 'waiting'">
          <p class="mt-4 text-sm">Scan within <strong class="tabular-nums">{{ clock }}</strong></p>
          <div class="mt-2 h-1 overflow-hidden rounded bg-mist"><div class="h-full bg-emerald" :style="{ width: `${(remaining / 300000) * 100}%` }" /></div>
          <p v-if="isDemo" class="mt-4 text-xs text-navy/60">Demo mode. This code cannot take money.</p>
          <p v-if="notice" class="mt-3 text-sm text-ocean" role="status">{{ notice }}</p>
          <button class="btn-primary mt-4 w-full" :disabled="checking && !isDemo" @click="verify">Verify payment</button>
        </template>
        <button v-else-if="phase === 'expired' || phase === 'error'" class="btn-primary mt-5 w-full" @click="newCharge">Get a new code</button>
      </div>
    </dialog>
  </main>
</template>
