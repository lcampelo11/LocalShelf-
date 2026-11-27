export const norm = (s: string) => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()
export const digits = (s: string) => (s || '').replace(/\D/g, '')
export const fmtCnpj = (s: string) => { const d = digits(s).slice(0, 14); return d.replace(/^(\d{2})(\d)/, '$1.$2').replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d)/, '.$1/$2').replace(/(\d{4})(\d)/, '$1-$2') }
export function validCnpj(c: string) {
  const d = digits(c); if (d.length !== 14 || /^(\d)\1+$/.test(d)) return false
  const calc = (n: number) => { let s = 0, p = n - 7; for (let i = 0; i < n; i++) { s += +d[i] * p--; if (p < 2) p = 9 } const r = s % 11; return r < 2 ? 0 : 11 - r }
  return calc(12) === +d[12] && calc(13) === +d[13]
}
export const todayStr = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') }
export const daysUntil = (iso: string) => { const a = new Date(iso + 'T00:00:00').getTime(), b = new Date(todayStr() + 'T00:00:00').getTime(); return Math.round((a - b) / 864e5) }
export const fmtDate = (iso: string) => { if (!iso) return '—'; const d = iso.slice(0, 10).split('-'); return d.length === 3 ? `${d[2]}/${d[1]}/${d[0]}` : iso }
export const fmtDT = (iso: string) => { const d = new Date(iso); return d.toLocaleDateString('pt-BR') + ' ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) }
export const initials = (s: string) => (s || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase()
export const hash = async (s: string) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('ls2:' + s)))).map(b => b.toString(16).padStart(2, '0')).join('')
export function download(name: string, data: string | Blob, type = 'application/json') {
  const b = data instanceof Blob ? data : new Blob([data], { type }); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}
export const waLink = (tel: string, txt = '') => { let d = digits(tel); if (d.length <= 11) d = '55' + d; return `https://wa.me/${d}${txt ? '?text=' + encodeURIComponent(txt) : ''}` }
export const UFS = ['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO']
export function deviceName() { const u = navigator.userAgent; const m = /\(([^)]+)\)/.exec(u); const b = /(Edg|Chrome|Firefox|Safari)\/[\d.]+/.exec(u); return (m ? m[1].split(';').slice(0, 2).join(',') : 'Aparelho') + ' · ' + (b ? b[1] : 'Browser') }
