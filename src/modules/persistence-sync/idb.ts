// Camada 2: mídias pesadas (fotos, logos HD, PDFs) em IndexedDB
const DB = 'localshelf-media', STORE = 'blobs'
function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1)
    r.onupgradeneeded = () => r.result.createObjectStore(STORE)
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error)
  })
}
async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open()
  return new Promise((res, rej) => { const q = fn(db.transaction(STORE, mode).objectStore(STORE)); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error) })
}
export const idbPut = (key: string, val: string) => tx('readwrite', s => s.put(val, key))
export const idbGet = (key: string) => tx<string | undefined>('readonly', s => s.get(key) as IDBRequest<string | undefined>)
export const idbDel = (key: string) => tx('readwrite', s => s.delete(key))
export const idbKeys = () => tx<IDBValidKey[]>('readonly', s => s.getAllKeys())
export const idbClear = () => tx('readwrite', s => s.clear())
export async function idbSize(): Promise<number> {
  const db = await open()
  return new Promise(res => { let n = 0; const c = db.transaction(STORE).objectStore(STORE).openCursor(); c.onsuccess = () => { const cur = c.result; if (cur) { n += String(cur.value).length; cur.continue() } else res(n) }; c.onerror = () => res(n) })
}
/** Comprime imagem (canvas) mantendo boa definição. Retorna dataURL jpeg. */
export function compressImage(file: File, max = 1600, q = 0.82): Promise<string> {
  return new Promise((res, rej) => {
    const img = new Image(), url = URL.createObjectURL(file)
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement('canvas')
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k)
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', q))
    }
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('Imagem inválida')) }; img.src = url
  })
}
export const fileToDataUrl = (f: File) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(r.error); r.readAsDataURL(f) })
