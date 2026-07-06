<script setup lang="ts">
import { useBoothStore } from '../stores/booth'
import { COLORWAYS, LAYOUTS } from '../config/booth'
import type { Layout } from '../types/photobooth'

const store = useBoothStore()
const pct = (v: number, of: number) => `${(v / of) * 100}%`
const paint = (bg: string[]) => (bg.length > 1 ? `linear-gradient(135deg, ${bg[0]}, ${bg[1]})` : bg[0])
const paperLabel = (l: Layout) => (l.paper === '2x6' ? '2×6 in strip' : '4R, 4×6 in')
</script>

<template>
  <main class="mx-auto flex min-h-dvh max-w-5xl flex-col justify-center px-5 py-10">
    <h2 class="text-5xl sm:text-6xl">Pick your frame</h2>
    <p class="mt-3 text-navy/70">{{ store.tier?.name }}. The layout sets how many photos you shoot.</p>

    <div class="mt-10 grid grid-cols-3 items-end gap-3 sm:gap-8" role="radiogroup" aria-label="Frame layout">
      <button v-for="l in LAYOUTS" :key="l.id" role="radio" :aria-checked="store.s.layoutId === l.id"
        class="flex flex-col items-center rounded-2xl border-2 p-3 transition sm:p-5"
        :class="store.s.layoutId === l.id ? 'border-emerald bg-white' : 'border-transparent hover:bg-white/60'"
        @click="store.s.layoutId = l.id">
        <!-- Drawn from the same geometry as the print, so proportions are exact -->
        <span class="relative block h-52 max-w-full shadow-xl sm:h-80" :style="{ aspectRatio: `${l.width}/${l.height}`, background: paint(store.colorway.background) }">
          <span v-for="(s, i) in l.slots" :key="i" class="absolute bg-gradient-to-br from-[#cfe8e6] to-[#7fa9bd]"
            :style="{ left: pct(s.x, l.width), top: pct(s.y, l.height), width: pct(s.w, l.width), height: pct(s.h, l.height) }" />
          <span class="absolute inset-x-0 -translate-y-1/2 font-display text-xs sm:text-lg" :style="{ top: pct(l.caption.y, l.height), color: store.colorway.ink }">Captur</span>
        </span>
        <span class="mt-4 font-display text-xl leading-tight sm:text-2xl">{{ l.name }}</span>
        <span class="text-xs text-navy/60 sm:text-sm">{{ l.slots.length }} photos, {{ paperLabel(l) }}</span>
      </button>
    </div>

    <div class="mt-8 flex flex-wrap justify-center gap-3" role="radiogroup" aria-label="Frame colour">
      <button v-for="c in COLORWAYS" :key="c.id" role="radio" :aria-checked="store.s.colorwayId === c.id"
        class="flex min-h-[48px] items-center gap-3 rounded-full border bg-white py-2 pl-2 pr-5 text-sm font-semibold"
        :class="store.s.colorwayId === c.id ? 'border-emerald ring-2 ring-emerald' : 'border-navy/10'"
        @click="store.s.colorwayId = c.id">
        <span class="h-8 w-8 rounded-full border border-navy/15" :style="{ background: paint(c.background) }" />{{ c.name }}
      </button>
    </div>

    <button class="btn-primary mx-auto mt-10 !px-12" @click="store.s.stage = 'booth'">Open the camera</button>
  </main>
</template>
