import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'

const PORT = 8787
const TTL = 30 * 60_000
const payments = new Map()
const sessions = new Map()

const body = async (req, limit = 25e6) => {
  const chunks = []
  let size = 0
  for await (const c of req) {
    if ((size += c.length) > limit) throw new Error('too large')
    chunks.push(c)
  }
  return Buffer.concat(chunks)
}
const send = (res, code, data, type = 'application/json') => {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' })
  res.end(type === 'application/json' ? JSON.stringify(data) : data)
}

createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
  if (req.method === 'OPTIONS') return res.writeHead(204).end()
  const [root, id, name] = new URL(req.url, 'http://x').pathname.split('/').filter(Boolean)
  try {
    if (root === 'payments' && req.method === 'POST' && !id) {
      await body(req, 1e4)
      const p = { id: randomUUID(), expiresAt: Date.now() + 5 * 60_000, paid: false }
      payments.set(p.id, p)
      console.log('Payment waiting:', p.id)
      return send(res, 200, { id: p.id, qrString: `CAPTUR-DEV-NOT-PAYABLE:${p.id}`, expiresAt: p.expiresAt })
    }
    const pay = root === 'payments' && payments.get(id)
    if (pay && name === 'confirm' && req.method === 'POST') { pay.paid = true; return send(res, 200, { ok: true }) }
    if (pay) return send(res, 200, { status: pay.paid ? 'paid' : Date.now() > pay.expiresAt ? 'expired' : 'pending' })

    if (root === 'softcopies' && req.method === 'POST' && /^[\w-]+$/.test(id ?? '') && /^[\w-]+\.(png|jpg)$/.test(name ?? '')) {
      const s = sessions.get(id) ?? { files: new Map(), token: randomUUID() }
      s.files.set(name, await body(req))
      if (!sessions.has(id)) setTimeout(() => sessions.delete(id), TTL)
      sessions.set(id, s)
      return send(res, 200, { url: `http://${req.headers.host}/s/${s.token}` })
    }
    if (root === 's') {
      const s = [...sessions.values()].find((v) => v.token === id)
      if (s && name && s.files.has(name)) return send(res, 200, s.files.get(name), name.endsWith('.png') ? 'image/png' : 'image/jpeg')
      if (s) {
        const items = [...s.files.keys()].map((n) =>
          `<p><a href="/s/${id}/${n}" download="${n}"><img src="/s/${id}/${n}" style="max-width:100%"><br>Save ${n}</a></p>`)
        return send(res, 200, `<meta name="viewport" content="width=device-width"><body style="font-family:system-ui;text-align:center"><h1>Your Captur photos</h1>${items.join('')}`, 'text/html; charset=utf-8')
      }
    }
    send(res, 404, { error: 'not found' })
  } catch {
    send(res, 400, { error: 'bad request' })
  }
}).listen(PORT, () => console.log(`Captur dev API on :${PORT}`))
