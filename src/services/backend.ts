import type { Payment } from '../types/photobooth'
import { PAYMENT_WINDOW_MS } from '../config/booth'

export type PaymentStatus = 'pending' | 'paid' | 'expired'

const base = (import.meta.env.VITE_API_BASE ?? '').replace(/\/$/, '')
export const isDemo = !base

async function json<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(base + path, { ...init, signal: AbortSignal.timeout(15_000) })
  if (!res.ok) throw new Error(`Server answered ${res.status}`)
  return res.json() as Promise<T>
}

const demoPaid = new Set<string>()
export const simulatePayment = (id: string) => { if (isDemo) demoPaid.add(id) }

export async function createPayment(amount: number, sessionId: string): Promise<Payment> {
  if (isDemo) {
    const id = crypto.randomUUID()
    return { id, amount, qrString: `CAPTUR-DEMO-NOT-PAYABLE:${id}:${amount}`, expiresAt: Date.now() + PAYMENT_WINDOW_MS }
  }
  const p = await json<Omit<Payment, 'amount'>>('/payments', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ amount, sessionId })
  })
  return { ...p, amount }
}

export async function getPaymentStatus(id: string): Promise<PaymentStatus> {
  if (isDemo) return demoPaid.has(id) ? 'paid' : 'pending'
  return (await json<{ status: PaymentStatus }>(`/payments/${encodeURIComponent(id)}`)).status
}

export async function uploadSoftcopy(sessionId: string, files: { name: string; blob: Blob }[]): Promise<string | null> {
  if (isDemo) return null
  let url = ''
  for (const f of files) {
    url = (await json<{ url: string }>(`/softcopies/${sessionId}/${f.name}`, {
      method: 'POST', headers: { 'Content-Type': f.blob.type }, body: f.blob
    })).url
  }
  return url
}
