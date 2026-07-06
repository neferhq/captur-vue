import { onBeforeUnmount, ref, shallowRef } from 'vue'
import { OVERLAYS } from '../config/booth'
import type { Colorway, FilterId, Layout, Rect } from '../types/photobooth'

type Grade = (r: number, g: number, b: number) => [number, number, number]
const luma = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b
const contrast = (v: number, k: number) => (v - 128) * k + 128

const GRADES: Record<FilterId, Grade | null> = {
  original: null,
  sapphire: (r, g, b) => [contrast(r * 0.92, 1.05), contrast(g * 0.99, 1.05), contrast(b * 1.08 + 6, 1.05)],
  emerald: (r, g, b) => {
    const l = luma(r, g, b)
    return [(r * 0.85 + l * 0.15) * 0.94 + 10, (g * 0.85 + l * 0.15) * 0.98 + 12, (b * 0.85 + l * 0.15) * 0.9 + 14]
  },
  noir: (r, g, b) => { const v = contrast(luma(r, g, b), 1.18); return [v, v, v] },
  glow: (r, g, b) => [r * 1.02 + 6, g * 1.01 + 5, b + 5]
}

export function applyFilter(canvas: HTMLCanvasElement, id: FilterId) {
  const grade = GRADES[id]
  if (!grade) return
  const ctx = canvas.getContext('2d')!
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const d = img.data
  for (let i = 0; i < d.length; i += 4) {
    const [r, g, b] = grade(d[i], d[i + 1], d[i + 2])
    d[i] = r; d[i + 1] = g; d[i + 2] = b
  }
  ctx.putImageData(img, 0, 0)

  if (id === 'glow') {
    const small = createCanvas(canvas.width / 12, canvas.height / 12)
    small.getContext('2d')!.drawImage(canvas, 0, 0, small.width, small.height)
    ctx.save()
    ctx.globalCompositeOperation = 'screen'
    ctx.globalAlpha = 0.28
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(small, 0, 0, canvas.width, canvas.height)
    ctx.restore()
  }
}

export function createCanvas(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(w))
  c.height = Math.max(1, Math.round(h))
  return c
}

function drawCover(ctx: CanvasRenderingContext2D, src: CanvasImageSource, sw: number, sh: number, to: Rect) {
  const scale = Math.max(to.w / sw, to.h / sh)
  const w = to.w / scale, h = to.h / scale
  ctx.drawImage(src, (sw - w) / 2, (sh - h) / 2, w, h, to.x, to.y, to.w, to.h)
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error(`Could not load ${src}`))
    img.src = src
  })
}

export type PhotoSource = Blob | HTMLCanvasElement

export interface ComposeOptions {
  layout: Layout
  colorway: Colorway
  photos: PhotoSource[]
  filter?: FilterId
  scale?: number
}

export async function composeSheet({ layout, colorway, photos, filter = 'original', scale = 1 }: ComposeOptions) {
  await document.fonts?.load(`${layout.caption.size}px "Instrument Serif"`).catch(() => {})
  const canvas = createCanvas(layout.width * scale, layout.height * scale)
  const ctx = canvas.getContext('2d')!
  const { width: W, height: H } = canvas

  const [from, to] = colorway.background
  if (to) {
    const g = ctx.createLinearGradient(0, 0, W, H)
    g.addColorStop(0, from); g.addColorStop(1, to)
    ctx.fillStyle = g
  } else ctx.fillStyle = from
  ctx.fillRect(0, 0, W, H)

  for (let i = 0; i < layout.slots.length; i++) {
    const s = layout.slots[i]
    const slot = createCanvas(s.w * scale, s.h * scale)
    const sctx = slot.getContext('2d', { willReadFrequently: true })!
    const photo = photos[i]
    if (photo) {
      const src = photo instanceof Blob ? await createImageBitmap(photo) : photo
      sctx.imageSmoothingQuality = 'high'
      drawCover(sctx, src, src.width, src.height, { x: 0, y: 0, w: slot.width, h: slot.height })
      if (src instanceof ImageBitmap) src.close()
      applyFilter(slot, filter)
    } else {
      sctx.fillStyle = 'rgba(127,160,180,0.28)'
      sctx.fillRect(0, 0, slot.width, slot.height)
    }
    ctx.drawImage(slot, Math.round(s.x * scale), Math.round(s.y * scale))
  }

  const overlay = OVERLAYS[`${layout.id}:${colorway.id}`]
  if (overlay) ctx.drawImage(await loadImage(overlay), 0, 0, W, H)
  else {
    ctx.fillStyle = colorway.ink
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = `${layout.caption.size * scale}px "Instrument Serif", Georgia, serif`
    ctx.fillText('Captur', W / 2, layout.caption.y * scale)
  }
  return canvas
}

export const canvasToBlob = (canvas: HTMLCanvasElement, type = 'image/png', quality?: number) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not encode image'))), type, quality))

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = Object.assign(document.createElement('a'), { href: url, download: name })
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

export async function printImage(blob: Blob, paper: Layout['paper'], copies: number) {
  const doubled = paper === '2x6' && import.meta.env.VITE_STRIP_PRINT_MODE === 'double'
  const [w, h] = paper === '2x6' && !doubled ? [2, 6] : [4, 6]
  const url = URL.createObjectURL(blob)

  const style = document.createElement('style')
  style.textContent = `@page { size: ${w}in ${h}in; margin: 0 }
    @media print { #print-root .sheet { width: ${w}in; height: ${h}in } }`
  const root = document.createElement('div')
  root.id = 'print-root'
  for (let c = 0; c < copies; c++) {
    const sheet = document.createElement('div')
    sheet.className = 'sheet'
    for (let i = 0; i < (doubled ? 2 : 1); i++) sheet.append(Object.assign(new Image(), { src: url, alt: '' }))
    root.append(sheet)
  }
  document.head.append(style)
  document.body.append(root)
  await Promise.all([...root.querySelectorAll('img')].map((i) => i.decode()))

  const cleanup = () => { root.remove(); style.remove(); URL.revokeObjectURL(url) }
  window.addEventListener('afterprint', cleanup, { once: true })
  window.print()
}

export function usePhotobooth() {
  const videoEl = ref<HTMLVideoElement | null>(null)
  const devices = shallowRef<MediaDeviceInfo[]>([])
  const deviceId = ref(readPref('captur.camera') ?? '')
  const mirrored = ref(readPref('captur.mirror') !== 'off')
  const ready = ref(false)
  const error = ref('')
  const flashing = ref(false)
  let stream: MediaStream | null = null
  let audio: AudioContext | null = null
  let request = 0
  let disposed = false

  function stopCamera() {
    stream?.getTracks().forEach((t) => t.stop())
    stream = null
    ready.value = false
  }

  async function startCamera(id = deviceId.value) {
    const mine = ++request
    stopCamera()
    error.value = ''
    if (!navigator.mediaDevices?.getUserMedia) {
      error.value = 'This browser cannot open a camera. Use HTTPS or localhost.'
      return
    }
    const video: MediaTrackConstraints = { width: { ideal: 1920 }, height: { ideal: 1080 } }
    try {
      let next: MediaStream
      try {
        next = await navigator.mediaDevices.getUserMedia({ audio: false, video: id ? { ...video, deviceId: { exact: id } } : video })
      } catch (e) {
        if (!id || (e as DOMException).name === 'NotAllowedError') throw e
        next = await navigator.mediaDevices.getUserMedia({ audio: false, video })
      }
      if (mine !== request || disposed) return next.getTracks().forEach((t) => t.stop())
      stream = next
      const track = next.getVideoTracks()[0]
      deviceId.value = track.getSettings().deviceId ?? id
      writePref('captur.camera', deviceId.value)
      track.addEventListener('ended', () => { ready.value = false; error.value = 'Camera disconnected. Check the cable, then retry.' })
      videoEl.value!.srcObject = next
      await videoEl.value!.play()
      await refreshDevices()
      ready.value = true
    } catch (e) {
      if (mine !== request) return
      const name = (e as DOMException).name
      error.value = name === 'NotAllowedError' ? 'Camera permission is blocked. Allow it in the browser settings, then retry.'
        : name === 'NotReadableError' ? 'Another app is using the camera. Close it, then retry.'
        : 'No camera found. Plug one in, then retry.'
    }
  }

  async function refreshDevices() {
    devices.value = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput')
  }
  navigator.mediaDevices?.addEventListener('devicechange', refreshDevices)

  function toggleMirror() {
    mirrored.value = !mirrored.value
    writePref('captur.mirror', mirrored.value ? 'on' : 'off')
  }

  async function captureFrame(): Promise<Blob> {
    const v = videoEl.value
    if (!ready.value || !v?.videoWidth) throw new Error('Camera is not ready')
    const c = createCanvas(v.videoWidth, v.videoHeight)
    const ctx = c.getContext('2d')!
    if (mirrored.value) { ctx.translate(c.width, 0); ctx.scale(-1, 1) }
    ctx.drawImage(v, 0, 0)
    return canvasToBlob(c, 'image/jpeg', 0.95)
  }

  function unlockAudio() {
    audio ??= new AudioContext()
    void audio.resume()
  }

  function tone(freq: number, ms: number) {
    if (!audio) return
    const osc = audio.createOscillator(), gain = audio.createGain()
    osc.frequency.value = freq
    gain.gain.setValueAtTime(0.18, audio.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + ms / 1000)
    osc.connect(gain).connect(audio.destination)
    osc.start(); osc.stop(audio.currentTime + ms / 1000)
  }
  const beep = () => tone(880, 120)

  function shutterSound() {
    if (!audio) return
    const len = Math.floor(audio.sampleRate * 0.09)
    const buf = audio.createBuffer(1, len, audio.sampleRate)
    const data = buf.getChannelData(0)
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3
    const src = audio.createBufferSource()
    src.buffer = buf
    src.connect(audio.destination)
    src.start()
  }

  function triggerFlash() {
    flashing.value = true
    shutterSound()
    setTimeout(() => (flashing.value = false), 140)
  }

  onBeforeUnmount(() => {
    disposed = true
    navigator.mediaDevices?.removeEventListener('devicechange', refreshDevices)
    stopCamera()
    void audio?.close()
  })

  const bindVideo = (el: unknown) => { videoEl.value = el as HTMLVideoElement | null }

  return { videoEl, bindVideo, devices, deviceId, mirrored, ready, error, flashing,
    startCamera, stopCamera, toggleMirror, captureFrame, unlockAudio, beep, triggerFlash }
}

function readPref(k: string) { try { return localStorage.getItem(k) } catch { return null } }
function writePref(k: string, v: string) { try { localStorage.setItem(k, v) } catch { /* not essential */ } }
