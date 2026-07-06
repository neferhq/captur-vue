import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { COLORWAYS, LAYOUTS, RETAKE_WINDOW_MS, TIERS } from '../config/booth'
import { clearSnapshot, loadSnapshot, saveSnapshot } from '../services/storage'
import type { ColorwayId, FilterId, LayoutId, Payment, Stage, TierId } from '../types/photobooth'

export const useBoothStore = defineStore('booth', () => {
  const fresh = () => ({
    sessionId: crypto.randomUUID() as string,
    stage: 'landing' as Stage,
    tierId: null as TierId | null,
    payment: null as Payment | null,
    layoutId: 'strip' as LayoutId,
    colorwayId: 'sapphire' as ColorwayId,
    filterId: 'original' as FilterId,
    photos: [] as Blob[],
    takesUsed: 0,
    retakeDeadline: null as number | null,
    locked: false,
    printed: false
  })
  const s = ref(fresh())
  const hydrated = ref(false)

  const tier = computed(() => TIERS.find((t) => t.id === s.value.tierId) ?? null)
  const layout = computed(() => LAYOUTS.find((l) => l.id === s.value.layoutId)!)
  const colorway = computed(() => COLORWAYS.find((c) => c.id === s.value.colorwayId)!)
  const takesLeft = computed(() => Math.max(0, (tier.value?.takes ?? 0) - s.value.takesUsed))

  function selectTier(id: TierId) {
    s.value.tierId = id
    s.value.payment = null
    s.value.stage = 'frame'
  }

  function commitTake(photos: Blob[]) {
    const first = s.value.takesUsed === 0
    s.value.photos = photos
    s.value.takesUsed += 1
    if (first && takesLeft.value > 0) s.value.retakeDeadline = Date.now() + RETAKE_WINDOW_MS
  }

  const canRetake = (now = Date.now()) =>
    !s.value.locked && takesLeft.value > 0 && s.value.retakeDeadline !== null && now < s.value.retakeDeadline

  const lock = () => { s.value.locked = true }

  async function reset() {
    s.value = fresh()
    await clearSnapshot().catch(() => {})
  }

  async function hydrate() {
    try {
      const saved = await loadSnapshot<ReturnType<typeof fresh>>()
      if (saved) s.value = { ...fresh(), ...saved }
    } catch { /* private mode or blocked storage: carry on in memory */ }
    hydrated.value = true
  }

  watch(s, (v) => {
    if (!hydrated.value || v.stage === 'landing') return
    saveSnapshot({ ...v, payment: v.payment && { ...v.payment }, photos: [...v.photos] }).catch(() => {})
  }, { deep: true })

  return { s, hydrated, tier, layout, colorway, takesLeft, selectTier, commitTake, canRetake, lock, reset, hydrate }
})
