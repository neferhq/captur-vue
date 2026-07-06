const DB = 'captur'
const STORE = 'session'

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function run<T>(mode: IDBTransactionMode, op: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open()
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(STORE, mode)
    const req = op(tx.objectStore(STORE))
    tx.oncomplete = () => { db.close(); resolve(req.result) }
    tx.onabort = tx.onerror = () => { db.close(); reject(tx.error) }
  })
}

export const saveSnapshot = (value: unknown) => run('readwrite', (s) => s.put(value, 'active'))
export const loadSnapshot = <T>() => run<T | undefined>('readonly', (s) => s.get('active'))
export const clearSnapshot = () => run('readwrite', (s) => s.delete('active'))
