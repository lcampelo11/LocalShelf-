import { useState, useRef } from 'react'
import * as XLSX from 'xlsx'
import { useStore, update, uid, updateOps, logEvento, go } from '../persistence-sync/store'
import { Shell } from '../ui-components/Shell'
import { Btn, Card, Pill, Sheet, Empty, toast, Field, Title, Seg } from '../ui-components/ui'
import { todayStr, norm, digits, download, fmtDate } from '../ui-components/format'
import { readTable } from '../companies-catalog/guia'
import { matchRoute } from './routeMatch'
import { getMix } from '../clients-mix/mix'
import { askAI, hasAI, parseJSON } from '../guardiao-ai/ai'
import { compressImage, fileToDataUrl } from '../persistence-sync/idb'
import { fireWebhook } from '../admin/webhooks'
import type { RouteItem, DelStatus, Client } from '../../types'

const ST: { v: DelStatus; l: string }[] = [{ v: 'rota', l: '🚚 Em Rota' }, { v: 'total', l: '✅ Entrega Total' }, { v: 'parcial', l: '⚠️ Parcial / Divergência' }, { v: 'nao', l: '❌ Não Entregue' }]
const col = (r: Record<string, unknown>, ks: string[]) => { for (const k of Object.keys(r)) if (ks.some(x => norm(k).includes(x))) return String(r[k] ?? '').trim(); return '' }

export function Roteiro() {
  const s = useStore(); const [date, setDate] = useState(todayStr()); const [paste, setPaste] = useState(''); const [open, setOpen] = useState<RouteItem | null>(null); const [link, setLink] = useState<RouteItem | null>(null); const [qtds, setQtds] = useState<Record<string, string>>({})
  const ref = useRef<HTMLInputElement>(null); const rom = useRef<HTMLInputElement>(null)
  const items = s.route.days[date] || []; const co = s.companies.find(c => c.id === s.activeCompanyId)
  const setItems = (fn: (a: RouteItem[]) => RouteItem[]) => update(x => { x.route = { ...x.route, days: { ...x.route.days, [date]: fn(x.route.days[date] || []) } } }, 'route')
  function ingest(rows: { nomeOrig: string; cnpj?: string; endereco?: string; lat?: number; lng?: number }[]) {
    const out: RouteItem[] = rows.filter(r => r.nomeOrig).map(r => { const m = matchRoute(r, s.clients, s.route.aliases); return { id: uid(), ...r, clientId: m?.clientId, via: m?.via, status: 'rota' as DelStatus, items: [] } })
    setItems(a => [...a, ...out]); toast(`${out.length} lojas · ${out.filter(o => o.clientId).length} reconhecidas`)
  }
  async function file(f: File) {
    try {
      if (/\.(xlsx|xls|csv|tsv|txt)$/i.test(f.name)) { const t = await readTable(f); ingest(t.map(r => ({ nomeOrig: col(r, ['loja', 'cliente', 'nome', 'fantasia', 'razao']), cnpj: col(r, ['cnpj']) || undefined, endereco: col(r, ['endere', 'logradouro', 'rua']) || undefined, lat: parseFloat(col(r, ['lat'])) || undefined, lng: parseFloat(col(r, ['lng', 'lon'])) || undefined }))); return }
      if (!hasAI('ocr')) return toast('PDF/foto precisam de IA configurada (Admin). Use planilha ou cole o texto.', 'warn')
      const d = f.type.startsWith('image/') ? await compressImage(f, 2000, .85) : await fileToDataUrl(f)
      const r = await askAI('ocr', 'Extraia roteiros de entrega. Só JSON.', 'Retorne {"lojas":[{"nome":"","cnpj":"","endereco":""}]} com todas as lojas do roteiro. Não invente campos ausentes.', [d], true)
      ingest(parseJSON<{ lojas: { nome: string; cnpj?: string; endereco?: string }[] }>(r.text).lojas.map(l => ({ nomeOrig: l.nome, cnpj: l.cnpj, endereco: l.endereco })))
    } catch (e) { toast('Falha: ' + (e as Error).message, 'err') }
  }
  function pasted() { ingest(paste.split(/\n+/).map(l => l.trim()).filter(Boolean).map(l => { const p = l.split(/\s*[;|\t]\s*|\s+-\s+/); const cn = /\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}/.exec(l)?.[0]; return { nomeOrig: p[0].replace(cn || '§', '').trim(), cnpj: cn, endereco: p.slice(1).filter(x => x !== cn).join(', ') || undefined } })); setPaste('') }
  const client = (id?: string) => s.clients.find(c => c.id === id)
  function applyStatus(it: RouteItem, st: DelStatus, lines: { skuId: string; caixas: number }[]) {
    const cl = client(it.clientId)
    if (cl) updateOps(cl.id, o => {
      o.counts = o.counts.filter(c => c.ref !== it.id)
      if (st === 'total' || st === 'parcial') { const at = new Date().toISOString(); const sk = co?.skus || []; o.counts = [...o.counts, ...lines.filter(l => l.caixas > 0).map(l => ({ id: uid(), skuId: l.skuId, at, caixas: l.caixas, avulsas: 0, units: l.caixas * (sk.find(k => k.id === l.skuId)?.qtdCx || 1), kind: 'entrega' as const, ref: it.id }))] }
    })
    setItems(a => a.map(x => x.id === it.id ? { ...x, status: st, items: lines.filter(l => l.caixas > 0) } : x))
    if (cl) logEvento(cl.id, 'entrega', `Entrega ${ST.find(z => z.v === st)!.l}${lines.length ? ` (${lines.reduce((a, l) => a + l.caixas, 0)} cx)` : ''}`)
    if (st === 'total' || st === 'parcial') fireWebhook('entrega_confirmada', { loja: it.nomeOrig, status: st })
    setOpen(null); setQtds({})
  }
  async function romaneio(f: File, it: RouteItem) {
    const cl = client(it.clientId); if (!cl) return; if (!hasAI('ocr')) return toast('Foto de romaneio precisa de IA configurada. Digite as caixas manualmente.', 'warn')
    try { const rows = getMix(cl, co).filter(r => r.item.active); const d = await compressImage(f, 2000, .85)
      const r = await askAI('ocr', 'Leia romaneio/NF e extraia itens entregues. Só JSON. Não invente.', `Produtos possíveis (índice|nome|ean):\n${rows.map((x, i) => `${i}|${x.sku.nome}|${x.sku.ean}`).join('\n')}\nRetorne {"itens":[{"i":índice,"caixas":número}]} só com itens que você enxerga no documento.`, [d], true)
      const j = parseJSON<{ itens: { i: number; caixas: number }[] }>(r.text); const n: Record<string, string> = {}; for (const x of j.itens || []) if (rows[x.i]) n[rows[x.i].sku.id] = String(x.caixas); setQtds(n); toast('Itens lidos — confira antes de confirmar') } catch (e) { toast((e as Error).message, 'err') }
  }
  const wa = `*Roteiro ${fmtDate(date)}*\n` + items.map((i, n) => `${n + 1}. ${i.nomeOrig}${i.endereco ? ' — ' + i.endereco : ''} [${ST.find(z => z.v === i.status)!.l}]`).join('\n')
  const xl = () => { const ws = XLSX.utils.json_to_sheet(items.map((i, n) => ({ '#': n + 1, Loja: i.nomeOrig, CNPJ: i.cnpj || '', Endereço: i.endereco || '', 'Cadastro': client(i.clientId)?.nome || '', 'Reconhecida por': i.via || '', Status: ST.find(z => z.v === i.status)!.l }))); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Roteiro'); download(`roteiro-${date}.xlsx`, new Blob([XLSX.write(wb, { type: 'array', bookType: 'xlsx' })], { type: 'application/octet-stream' })) }
  const linkable = s.clients
  const loc = (d: Date) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')
  const wk = ['SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SAB', 'DOM'].map((l, i) => { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + i); return { l, v: loc(d) } })
  return <Shell showBrands={false}>
    <div className="flex justify-center mb-2"><img src="./logo-meu-roteiro.png" alt="Meu Roteiro" className="h-28 w-auto" /></div>
    <div className="flex gap-1.5 mb-3 overflow-x-auto no-print">{wk.map(w => <button key={w.v} onClick={() => setDate(w.v)} className={`px-3.5 py-2 rounded-xl font-bold text-sm border shrink-0 ${date === w.v ? 'bg-crimson border-crimson text-white' : 'border-silver/40 text-silver-bright bg-surface'}`}>{w.l}</button>)}</div>
    <Card className="mb-3 no-print"><Field label="Data"><input type="date" value={date} onChange={e => setDate(e.target.value)} /></Field>
      <div className="flex gap-2 flex-wrap mb-2"><Btn small onClick={() => ref.current?.click()}>📎 Importar (Excel/CSV/PDF/Foto)</Btn></div><input ref={ref} type="file" hidden accept=".xlsx,.xls,.csv,.tsv,.txt,.pdf,image/*" onChange={e => { const f = e.target.files?.[0]; if (f) file(f); e.target.value = '' }} />
      <textarea rows={3} value={paste} onChange={e => setPaste(e.target.value)} placeholder="Ou cole o texto: uma loja por linha (nome; CNPJ; endereço)" /><Btn small kind="ghost" className="mt-2" disabled={!paste.trim()} onClick={pasted}>Cruzar texto colado</Btn></Card>
    <p className="text-xs text-silver-muted mb-2">Cruzamento por 4 pistas: CNPJ/nome · logradouro (rua+nº) · frente/docas + raio 500 m · apelidos aprendidos. Funciona sem cadastro (modo autônomo).</p>
    {!items.length && <Empty>Nenhuma loja no roteiro de {fmtDate(date)}.</Empty>}
    <div className="space-y-2">{items.map((it, n) => { const cl = client(it.clientId); return <Card key={it.id}>
      <div className="flex items-start gap-2"><span className="mono text-silver-muted">{n + 1}</span><div className="flex-1 min-w-0"><div className="font-semibold text-sm">{it.nomeOrig}</div>{it.endereco && <div className="text-xs text-silver-muted">{it.endereco}</div>}
        <div className="mt-1 flex gap-1 flex-wrap">{cl ? <Pill tone="ok">✓ {cl.nome} · {it.via}</Pill> : <button onClick={() => setLink(it)}><Pill tone="warn">não reconhecida — vincular</Pill></button>}<Pill>{ST.find(z => z.v === it.status)!.l}</Pill></div></div>
        <button className="text-crit px-1" onClick={() => setItems(a => a.filter(x => x.id !== it.id))}>🗑</button></div>
      <div className="flex gap-1 flex-wrap mt-2">{ST.map(z => <Btn key={z.v} small kind={it.status === z.v ? 'primary' : 'ghost'} onClick={() => (z.v === 'total' || z.v === 'parcial') && cl ? (setQtds(Object.fromEntries(it.items.map(x => [x.skuId, String(x.caixas)]))), setOpen({ ...it, status: z.v })) : applyStatus(it, z.v, [])}>{z.l}</Btn>)}</div></Card> })}</div>
    {items.length > 0 && <div className="flex gap-2 flex-wrap mt-4 no-print"><Btn onClick={() => navigator.clipboard?.writeText(wa).then(() => toast('Copiado para WhatsApp'))}>WhatsApp (copiar)</Btn><a className="pill !px-4 !py-2" target="_blank" rel="noreferrer" href={'https://wa.me/?text=' + encodeURIComponent(wa)}>Abrir WhatsApp</a><Btn kind="ghost" onClick={() => window.print()}>PDF</Btn><Btn kind="silver" onClick={xl}>Excel</Btn></div>}
    <Sheet open={!!link} onClose={() => setLink(null)} title="Vincular loja">{link && <><p className="text-sm mb-2">“{link.nomeOrig}” é qual loja cadastrada? O apelido fica aprendido para sempre.</p>
      <div className="space-y-1 max-h-[50vh] overflow-y-auto">{linkable.map(c => <Btn key={c.id} kind="ghost" className="w-full !text-left" onClick={() => { update(x => { x.route = { ...x.route, aliases: { ...x.route.aliases, [norm(link.nomeOrig)]: c.id } } }, 'route'); setItems(a => a.map(x => x.id === link.id ? { ...x, clientId: c.id, via: 'Apelido (confirmado)' } : x)); setLink(null) }}>{c.nome}</Btn>)}{!linkable.length && <Empty>Sem lojas cadastradas — siga em modo autônomo.</Empty>}</div></>}</Sheet>
    <Sheet open={!!open} onClose={() => setOpen(null)} title="Itens entregues (caixas)">{open && (() => { const cl = client(open.clientId)!; const rows = getMix(cl, co).filter(r => r.item.active); return <>
      <p className="text-xs text-silver-muted mb-2">Só o volume confirmado soma ao estoque de {cl.nome}.</p>
      <div className="flex gap-2 mb-2"><Btn small kind="ghost" onClick={() => rom.current?.click()}>📷 Ler romaneio/NF</Btn></div><input ref={rom} type="file" hidden accept="image/*" capture="environment" onChange={e => { const f = e.target.files?.[0]; if (f) romaneio(f, open); e.target.value = '' }} />
      <div className="max-h-[45vh] overflow-y-auto">{rows.map(r => <div key={r.sku.id} className="flex items-center gap-2 py-1.5 border-t border-silver/15"><span className="flex-1 text-sm">{r.sku.nome}{!r.sku.qtdCx && <span className="text-warn text-xs"> ⏳cx</span>}</span><input className="!w-20 mono text-center" inputMode="numeric" placeholder="cx" value={qtds[r.sku.id] || ''} onChange={e => setQtds({ ...qtds, [r.sku.id]: e.target.value.replace(/\D/g, '') })} /></div>)}{!rows.length && <Empty>Mix vazio para esta loja.</Empty>}</div>
      <div className="mt-3"><Btn onClick={() => applyStatus(open, open.status, Object.entries(qtds).map(([skuId, c]) => ({ skuId, caixas: +c || 0 })))}>Confirmar {open.status === 'total' ? 'entrega total' : 'entrega parcial'}</Btn></div></> })()}</Sheet>
  </Shell>
}
