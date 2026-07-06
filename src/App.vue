<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted } from 'vue'
import { useBoothStore } from './stores/booth'
import LandingHero from './components/LandingHero.vue'
import PricingQrisModal from './components/PricingQrisModal.vue'
import FramePicker from './components/FramePicker.vue'
import PhotoBoothStudio from './components/PhotoBoothStudio.vue'
import FinishingStudio from './components/FinishingStudio.vue'

const store = useBoothStore()
const view = computed(() => ({
  landing: LandingHero, pricing: PricingQrisModal, frame: FramePicker,
  booth: PhotoBoothStudio, finish: FinishingStudio
}[store.s.stage]))

let idle: number | undefined
function arm() {
  clearTimeout(idle)
  idle = window.setTimeout(() => {
    const { stage, payment } = store.s
    if (stage === 'finish' || (stage === 'pricing' && (!payment || Date.now() > payment.expiresAt))) void store.reset()
    else arm()
  }, 3 * 60_000)
}
onMounted(() => {
  void store.hydrate()
  addEventListener('pointerdown', arm); addEventListener('keydown', arm); arm()
})
onBeforeUnmount(() => { clearTimeout(idle); removeEventListener('pointerdown', arm); removeEventListener('keydown', arm) })
</script>

<template>
  <component :is="view" v-if="store.hydrated" :key="store.s.sessionId + store.s.stage" />
</template>
