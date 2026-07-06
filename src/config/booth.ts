import type { Colorway, Layout, Rect, Tier, FilterId } from '../types/photobooth'

export const RETAKE_WINDOW_MS = 60_000
export const PAYMENT_WINDOW_MS = 5 * 60_000

export const TIERS: Tier[] = [
  { id: 'lite', name: 'Digital Lite', price: 0, takes: 1, prints: 0, rawPhotos: false,
    features: ['Digital download', 'One take, no retakes', 'No print'] },
  { id: 'classic', name: 'Classic Print', price: 25_000, takes: 2, prints: 1, rawPhotos: false,
    features: ['1 print, strip or 4R', 'HD digital copy', '2 takes, so 1 retake'] },
  { id: 'deluxe', name: 'Studio Deluxe', price: 40_000, takes: 4, prints: 2, rawPhotos: true,
    features: ['2 prints', 'HD copy and raw photos', '4 takes within 1 minute'] }
]

export const formatRupiah = (n: number) => (n === 0 ? 'Gratis' : `Rp ${n.toLocaleString('id-ID')}`)

const column = (n: number, x: number, y: number, w: number, h: number, gap: number): Rect[] =>
  Array.from({ length: n }, (_, i) => ({ x, y: y + i * (h + gap), w, h }))

export const LAYOUTS: Layout[] = [
  { id: 'strip', name: 'Classic 4-Cut Strip', paper: '2x6', width: 600, height: 1800,
    slots: column(4, 36, 36, 528, 396, 18), caption: { y: 1736, size: 74 } },
  { id: 'grid', name: 'Editorial Grid', paper: '4x6', width: 1200, height: 1800,
    slots: [0, 1, 2, 3].map((i) => ({ x: 56 + (i % 2) * 560, y: 56 + Math.floor(i / 2) * 736, w: 528, h: 704 })),
    caption: { y: 1648, size: 150 } },
  { id: 'duo', name: 'Duo Polaroid', paper: '4x6', width: 1200, height: 1800,
    slots: column(2, 80, 80, 1040, 720, 56), caption: { y: 1686, size: 124 } }
]

export const COLORWAYS: Colorway[] = [
  { id: 'sapphire', name: 'Midnight Sapphire', background: ['#0B1F3A'], ink: '#F2F8F7' },
  { id: 'botanical', name: 'Emerald Botanical', background: ['#0F5F57'], ink: '#F2F8F7' },
  { id: 'ivory', name: 'Minimalist Ivory', background: ['#F8F6EF'], ink: '#0B1F3A' },
  { id: 'tide', name: 'Graduated Blue-Teal', background: ['#0369A1', '#0D9488'], ink: '#FFFFFF' }
]

export const OVERLAYS: Partial<Record<string, string>> = {}

export const FILTERS: { id: FilterId; name: string }[] = [
  { id: 'original', name: 'Original Crisp' },
  { id: 'sapphire', name: 'Sapphire Cool' },
  { id: 'emerald', name: 'Emerald Film' },
  { id: 'noir', name: 'Timeless Noir' },
  { id: 'glow', name: 'Soft Glow' }
]
