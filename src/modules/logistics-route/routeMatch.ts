import { norm, digits } from '../ui-components/format'
import type { Client } from '../../types'

const STOP = new Set(['rua', 'r', 'av', 'avenida', 'estrada', 'est', 'travessa', 'tv', 'praca', 'rodovia', 'rod', 'alameda', 'al', 'largo', 'de', 'da', 'do', 'dos', 'das', 'n', 'no', 'numero', 'loja', 'lj', 'sn'])
export function streetKey(addr: string): { rua: string; num: string } | null {
  const first = addr.split(/[,\-–;|]/)[0]; const m = /(\d+)\s*$/.exec(first.trim()) || /(?:,|n[º°o.]?|numero)\s*(\d+)/i.exec(addr); const num = m ? m[1] : (/,\s*(\d+)/.exec(addr)?.[1] || '')
  const rua = norm(first.replace(/\d+/g, '')).split(' ').filter(w => w && !STOP.has(w)).join(' ')
  return rua && num ? { rua, num } : null
}
const jacc = (a: string, b: string) => { const A = new Set(norm(a).split(' ').filter(w => w.length > 2)), B = new Set(norm(b).split(' ').filter(w => w.length > 2)); if (!A.size || !B.size) return 0; let i = 0; A.forEach(x => B.has(x) && i++); return i / (A.size + B.size - i) }
export function haversine(a: [number, number], b: [number, number]) { const R = 6371000, r = (x: number) => x * Math.PI / 180; const dLat = r(b[0] - a[0]), dLng = r(b[1] - a[1]); const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a[0])) * Math.cos(r(b[0])) * Math.sin(dLng / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)) }
export interface MatchIn { nomeOrig: string; cnpj?: string; endereco?: string; lat?: number; lng?: number }
export function matchRoute(it: MatchIn, clients: Client[], aliases: Record<string, string>): { clientId: string; via: string } | null {
  // Pista 4 — apelido aprendido
  const al = aliases[norm(it.nomeOrig)]; if (al && clients.some(c => c.id === al)) return { clientId: al, via: 'Apelido aprendido' }
  // Pista 1 — DNA cadastral
  const d = digits(it.cnpj || ''); if (d.length === 14) { const c = clients.find(c => digits(c.cnpj) === d); if (c) return { clientId: c.id, via: 'CNPJ' } }
  let best: { c: Client; s: number } | null = null
  for (const c of clients) { const s = Math.max(jacc(it.nomeOrig, c.razao), jacc(it.nomeOrig, c.nome), jacc(it.nomeOrig, c.rede)); if (s >= 0.75 && (!best || s > best.s)) best = { c, s } }
  const key = it.endereco ? streetKey(it.endereco) : null
  // Pista 2 — logradouro (rua+número), ignora bairro; Pista 3 — frente e docas
  if (key) for (const c of clients) { for (const [f, lbl] of [[c.endComercial, 'Logradouro (frente)'], [c.endDocas, 'Docas']] as const) { const k = f ? streetKey(f) : null; if (k && k.num === key.num && jacc(k.rua, key.rua) >= 0.6) { if (!best || lbl === 'Docas' || best.c.id === c.id) return { clientId: c.id, via: lbl } } } }
  // Pista 3 — raio geográfico
  if (it.lat != null && it.lng != null) { let near: { c: Client; d: number } | null = null; for (const c of clients) if (c.lat != null && c.lng != null) { const dist = haversine([it.lat, it.lng], [c.lat, c.lng]); if (dist <= 500 && (!near || dist < near.d)) near = { c, d: dist } } if (near) return { clientId: near.c.id, via: `Raio ${Math.round(near.d)}m` } }
  return best ? { clientId: best.c.id, via: 'Nome/Razão' } : null
}
