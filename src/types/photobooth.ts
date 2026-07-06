export type TierId = 'lite' | 'classic' | 'deluxe'
export type LayoutId = 'strip' | 'grid' | 'duo'
export type ColorwayId = 'sapphire' | 'botanical' | 'ivory' | 'tide'
export type FilterId = 'original' | 'sapphire' | 'emerald' | 'noir' | 'glow'
export type Stage = 'landing' | 'pricing' | 'frame' | 'booth' | 'finish'

export interface Tier {
  id: TierId
  name: string
  price: number
  takes: number
  prints: number
  rawPhotos: boolean
  features: string[]
}

export interface Rect { x: number; y: number; w: number; h: number }

export interface Layout {
  id: LayoutId
  name: string
  paper: '2x6' | '4x6'
  width: number
  height: number
  slots: Rect[]
  caption: { y: number; size: number }
}

export interface Colorway {
  id: ColorwayId
  name: string
  background: [string] | [string, string]
  ink: string
}

export interface Payment {
  id: string
  amount: number
  qrString: string
  expiresAt: number
}
