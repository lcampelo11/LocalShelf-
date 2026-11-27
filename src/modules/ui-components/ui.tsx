import { useState, useRef, useEffect, type ReactNode } from 'react'
import { initials } from './format'
import { compressImage, fileToDataUrl } from '../persistence-sync/idb'

export function Btn({ children, onClick, kind = 'primary', small, disabled, type = 'button', className = '' }: { children: ReactNode; onClick?: () => void; kind?: 'primary' | 'ghost' | 'danger' | 'silver'; small?: boolean; disabled?: boolean; type?: 'button' | 'submit'; className?: string }) {
  const k = { primary: 'bg-crimson text-white', ghost: 'bg-transparent text-silver-bright border border-silver/40', danger: 'bg-crit/15 text-crit border border-crit/50', silver: 'bg-silver text-on-silver' }[kind]
  return <button type={type} disabled={disabled} onClick={onClick} className={`${k} rounded-xl font-semibold ${small ? 'px-3 py-1.5 text-sm min-h-[36px]' : 'px-4 py-2.5 min-h-[44px]'} disabled:opacity-40 active:scale-[.98] transition ${className}`}>{children}</button>
}
export function Card({ children, className = '', onClick }: { children: ReactNode; className?: string; onClick?: () => void }) {
  return <div onClick={onClick} className={`metal rounded-2xl p-3 ${onClick ? 'cursor-pointer active:scale-[.99]' : ''} ${className}`}>{children}</div>
}
export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return <label className="block mb-3"><span className="block text-xs text-silver-muted mb-1 font-semibold uppercase tracking-wide">{label}</span>{children}{hint && <span className="block text-xs text-silver-muted mt-1">{hint}</span>}</label>
}
export function Pill({ children, tone = 'silver' }: { children: ReactNode; tone?: 'silver' | 'ok' | 'warn' | 'crit' | 'crimson' }) {
  const c = { silver: '', ok: 'border-ok text-ok', warn: 'border-warn text-warn', crit: 'border-crit text-crit', crimson: 'border-crimson text-crimson' }[tone]
  return <span className={`pill ${c}`}>{children}</span>
}
export function Title({ children, sub }: { children: ReactNode; sub?: string }) {
  return <div className="mb-3"><h2 className="font-display font-extrabold text-xl text-silver-bright">{children}</h2>{sub && <p className="text-sm text-silver-muted">{sub}</p>}</div>
}
export function Empty({ children }: { children: ReactNode }) { return <div className="text-center text-silver-muted text-sm py-6 border border-dashed border-silver/30 rounded-2xl">{children}</div> }
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  if (!open) return null
  return <div className="fixed inset-0 z-50 flex items-end bg-black/60" onClick={onClose}>
    <div className="w-full max-h-[90vh] overflow-y-auto bg-surface metal rounded-t-3xl p-4 pb-8" onClick={e => e.stopPropagation()}>
      <div className="flex justify-between items-center mb-3"><h3 className="font-display font-bold text-lg text-silver-bright">{title}</h3><button onClick={onClose} className="text-silver text-2xl px-2" aria-label="Fechar">×</button></div>{children}</div></div>
}
let toastFn: (m: string, tone?: string) => void = () => {}
export const toast = (m: string, tone = 'ok') => toastFn(m, tone)
export function ToastHost() {
  const [t, setT] = useState<{ m: string; tone: string } | null>(null); const tm = useRef<number>()
  useEffect(() => { toastFn = (m, tone = 'ok') => { setT({ m, tone }); window.clearTimeout(tm.current); tm.current = window.setTimeout(() => setT(null), 3200) } }, [])
  if (!t) return null
  return <div className={`fixed bottom-20 left-3 right-3 z-[60] rounded-xl px-4 py-3 text-sm font-semibold text-white shadow-xl ${t.tone === 'err' ? 'bg-crit' : t.tone === 'warn' ? 'bg-warn text-black' : 'bg-ok'}`}>{t.m}</div>
}
export function Seg<T extends string | number>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { v: T; l: string }[] }) {
  return <div className="flex gap-1 flex-wrap">{options.map(o => <button key={String(o.v)} onClick={() => onChange(o.v)} className={`px-3 py-2 rounded-xl text-sm font-semibold border min-h-[40px] ${value === o.v ? 'bg-crimson border-crimson text-white' : 'border-silver/40 text-silver-bright'}`}>{o.l}</button>)}</div>
}
/** Logo: imagem se houver, senão monograma estilizado (nível 2 da logomarca). */
export function LogoBox({ src, name, size = 40 }: { src?: string; name: string; size?: number }) {
  const hue = Array.from(name || 'x').reduce((a, c) => a + c.charCodeAt(0), 0) % 360
  return src ? <img src={src} alt={name} style={{ width: size, height: size }} className="rounded-xl object-contain bg-white/90 p-0.5 shrink-0" />
    : <div style={{ width: size, height: size, background: `linear-gradient(135deg,hsl(${hue} 55% 38%),hsl(${(hue + 40) % 360} 60% 22%))`, fontSize: size * 0.38 }} className="rounded-xl shrink-0 grid place-items-center font-display font-extrabold text-white border border-silver/40">{initials(name)}</div>
}
/** Logo oficial LocalShelf (arquivo enviado pelo usuário em /public/logo-ls.png). */
export function LocalShelfLogo({ size = 28, text = true, stack = false }: { size?: number; text?: boolean; stack?: boolean }) {
  return <div className={`flex items-center gap-2.5 shrink-0 ${stack ? 'flex-col text-center' : ''}`}>
    <img src="./logo-ls.png" alt="LocalShelf" style={{ width: size, height: size }} className="rounded-full object-cover" />
    {text && <div className="leading-none"><div className="font-display font-extrabold text-silver-bright tracking-wide" style={{ fontSize: stack ? 26 : Math.max(15, size * 0.42) }}>LOCAL SHELF</div><div className="font-bold tracking-[.18em] text-silver-muted" style={{ fontSize: stack ? 11 : 9.5, marginTop: 3 }}>GESTÃO INTELIGENTE</div></div>}
  </div>
}
/** Esfera do Guardião (vetor; flutuação suave via CSS, sem anéis extras). */
export function Sphere({ size = 44 }: { size?: number }) {
  return <img src="./guardiao.png" alt="" width={size} height={size} className="float shrink-0 rounded-full" aria-hidden="true" />
}
export function ImagePick({ label, value, onChange, max = 1200 }: { label: string; value?: string; onChange: (v: string) => void; max?: number }) {
  const ref = useRef<HTMLInputElement>(null)
  return <div className="flex items-center gap-3 mb-3">
    {value ? <img src={value} className="w-14 h-14 rounded-xl object-contain bg-white/90" /> : <div className="w-14 h-14 rounded-xl border border-dashed border-silver/40 grid place-items-center text-silver-muted text-xs">sem</div>}
    <div className="flex-1"><Btn kind="ghost" small onClick={() => ref.current?.click()}>{label}</Btn>{value && <button className="text-xs text-silver-muted underline ml-2" onClick={() => onChange('')}>remover</button>}</div>
    <input ref={ref} type="file" accept="image/*,application/pdf" hidden onChange={async e => { const f = e.target.files?.[0]; if (!f) return; try { onChange(f.type.startsWith('image/') ? await compressImage(f, max) : await fileToDataUrl(f)) } catch { toast('Arquivo inválido', 'err') } e.target.value = '' }} /></div>
}
export function Confirm({ open, onClose, onYes, text, yes = 'Confirmar' }: { open: boolean; onClose: () => void; onYes: () => void; text: string; yes?: string }) {
  return <Sheet open={open} onClose={onClose} title="Confirmar"><p className="mb-4 text-silver-bright">{text}</p><div className="flex gap-2"><Btn kind="ghost" onClick={onClose}>Cancelar</Btn><Btn onClick={() => { onYes(); onClose() }}>{yes}</Btn></div></Sheet>
}
export const PrioStar = ({ on }: { on: boolean }) => on ? <span title="Item prioritário" className="text-warn">⭐</span> : null
export function Search({ value, onChange, ph = 'Buscar…' }: { value: string; onChange: (v: string) => void; ph?: string }) { return <input value={value} onChange={e => onChange(e.target.value)} placeholder={ph} className="mb-3" /> }
