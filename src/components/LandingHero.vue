<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useBoothStore } from '../stores/booth'
import { COLORWAYS, LAYOUTS } from '../config/booth'
import { composeSheet, createCanvas } from '../composables/usePhotobooth'

const store = useBoothStore()
const strips = ref<string[]>([])
const tilt = ref({ x: 0, y: 0 })

function samplePhoto(seed: number, backdrop: [string, string]) {
  const c = createCanvas(528, 396), x = c.getContext('2d')!
  const bg = x.createLinearGradient(0, 0, 528, 396)
  bg.addColorStop(0, backdrop[0]); bg.addColorStop(1, backdrop[1])
  x.fillStyle = bg; x.fillRect(0, 0, 528, 396)
  const light = x.createRadialGradient(150 + seed * 60, 90, 10, 150 + seed * 60, 90, 330)
  light.addColorStop(0, 'rgba(255,255,255,.55)'); light.addColorStop(1, 'rgba(255,255,255,0)')
  x.fillStyle = light; x.fillRect(0, 0, 528, 396)
  const person = (cx: number, cy: number, s: number, tone: string, lean: number) => {
    x.save(); x.translate(cx, cy); x.rotate(lean); x.scale(s, s); x.fillStyle = tone
    x.beginPath(); x.ellipse(0, -30, 54, 68, 0, 0, Math.PI * 2); x.fill()
    x.beginPath(); x.moveTo(-135, 260); x.bezierCurveTo(-125, 45, 125, 45, 135, 260); x.fill()
    x.restore()
  }
  const poses = [[[264, 210, 1.1, 0]], [[190, 220, 1, -0.12], [350, 240, 0.9, 0.14]], [[300, 190, 1.3, 0.18]], [[170, 250, 0.85, 0.08], [340, 205, 1.05, -0.1]]]
  poses[seed % 4].forEach(([px, py, s, l], i) => person(px, py, s, i ? 'rgba(11,31,58,.6)' : 'rgba(11,31,58,.82)', l))
  return c
}

onMounted(async () => {
  const sets: [number, [string, string]][] = [[2, ['#bfe3df', '#5b9aa8']], [0, ['#e8f1ee', '#9dc3d6']], [1, ['#8fd0c0', '#2f6f86']]]
  for (const [colour, backdrop] of sets) {
    const sheet = await composeSheet({
      layout: LAYOUTS[0], colorway: COLORWAYS[colour], scale: 0.6,
      photos: [0, 1, 2, 3].map((i) => samplePhoto(i + colour, backdrop))
    })
    strips.value.push(sheet.toDataURL('image/jpeg', 0.9))
  }
})

function parallax(e: PointerEvent) {
  tilt.value = { x: e.clientX / innerWidth - 0.5, y: e.clientY / innerHeight - 0.5 }
}
const poses = [{ r: -7, d: 18, t: '6%' }, { r: 2, d: 36, t: '-4%' }, { r: 9, d: 12, t: '10%' }]
</script>

<template>
  <main class="relative grid min-h-dvh overflow-hidden bg-navy text-mist lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]" @pointermove="parallax">
    <div class="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_70%_at_75%_40%,rgba(2,132,199,.32),transparent),radial-gradient(45%_55%_at_95%_90%,rgba(13,148,136,.35),transparent)]" />
    <section class="relative z-10 flex flex-col justify-center px-6 pb-6 pt-14 sm:px-14">
      <h1 class="text-[clamp(6rem,15vw,13rem)] leading-[0.85] tracking-tight">Captur</h1>
      <p class="mt-8 max-w-sm font-display text-3xl leading-tight text-mist/90">A quiet little studio for loud friendships.</p>
      <p class="mt-3 max-w-sm text-mist/70">Choose a frame, step in front of the camera and take your prints home.</p>
      <button class="btn-primary mt-10 self-start !min-h-[56px] !px-10 !text-base" @click="store.s.stage = 'pricing'">Start session</button>
    </section>
    <div class="relative flex min-h-[420px] items-center justify-center gap-4 px-4 sm:gap-8" aria-hidden="true">
      <img v-for="(src, i) in strips" :key="i" :src="src" alt=""
        class="w-[27%] max-w-[200px] shadow-[0_30px_60px_-15px_rgba(0,0,0,.6)] transition-transform duration-700 ease-out"
        :style="{ marginTop: poses[i].t, transform: `translate(${tilt.x * poses[i].d}px, ${tilt.y * poses[i].d}px) rotate(${poses[i].r}deg)` }" />
    </div>
  </main>
</template>
