import { useState } from 'react'
import * as XLSX from 'xlsx'
import { useStore, opsOf } from '../persistence-sync/store'
import { Shell } from '../ui-components/Shell'
import { Btn, Card, Seg, Pill, Empty, Title, Field } from '../ui-components/ui'
import { todayStr, fmtDT, fmtDate, download } from '../ui-components/format'
import { sugestaoPedido, validadeNivel } from '../store-operations/calc'
import { getMix } from '../clients-mix/mix'
import type { Client } from '../../types'

type P = 'dia' | 'sem' | 'quin' | 'mes' | 'custom'
const span = (p: P, a: string, b: string) => { const end = new Date(); end.setHours(23, 59, 59, 999); const n = { dia: 0, sem: 6, quin: 14, mes: 29, custom: 0 }[p]; const st = new Date(); st.setHours(0, 0, 0, 0); st.setDate(st.getDate() - n); return p === 'custom' ? { from: new Date(a + 'T00:00:00'), to: new Date(b + 'T23:59:59') } : { from: st, to: end } }

export function buildReport(clients: Client[], p: P, a: string, b: string, names: (id: string) => string) {
  const { from, to } = span(p, a, b); const inR = (iso: string) => { const d = new Date(iso); return d >= from && d <= to }
  const rows = clients.map(cl => { const o = opsOf(cl.id)
    const audits = o.audits.filter(x => inR(x.at)); const trocas = o.trocas.filter(x => inR(x.at)); const lots = o.lots.filter(x => x.closed && inR(x.closed.at)); const rup = o.rupturas.filter(x => inR(x.at)); const ev = o.eventos.filter(x => inR(x.at))
    return { cl, audits, trocas, lots, rup, ev, media: audits.length ? Math.round(audits.reduce((s, x) => s + x.score, 0) / audits.length) : null, trocasUn: trocas.reduce((s, x) => s + x.qtd, 0), rupAbertas: rup.filter(x => !x.resolvedAt).length, critLots: o.lots.filter(l => !l.closed && l.venc <= todayStr()).length } })
  return { from, to, rows, names }
}
export function Reports() {
  const s = useStore(); const [p, setP] = useState<P>('sem'); const [a, setA] = useState(todayStr()); const [b, setB] = useState(todayStr()); const [scope, setScope] = useState<'loja' | 'todas'>(s.activeClientId ? 'loja' : 'todas')
  const cls = scope === 'loja' ? s.clients.filter(c => c.id === s.activeClientId) : s.clients
  const names = (id: string) => s.companies.flatMap(c => c.skus).find(k => k.id === id)?.nome || id
  const R = buildReport(cls, p, a, b, names); const co = s.companies.find(c => c.id === s.activeCompanyId)
  const cl = s.clients.find(c => c.id === s.activeClientId)
  const res = (() => { if (scope !== 'loja' || !cl) return null; const o = opsOf(cl.id); const row = R.rows[0]; const skus = getMix(cl, co).filter(r => r.item.active).map(r => r.sku); const ped = sugestaoPedido(cl, o, skus, s.settings.cobertura).filter(r => r.faltaUn > 0)
    return { cx: ped.reduce((a, r) => a + (r.caixas || 0), 0), un: ped.reduce((a, r) => a + r.totalUn, 0), resolv: o.rupturas.filter(r => r.resolvedAt && new Date(r.resolvedAt) >= R.from && new Date(r.resolvedAt) <= R.to).length, abertas: o.rupturas.filter(r => !r.resolvedAt).length, crit: o.lots.filter(l => !l.closed && validadeNivel(l.venc).tone === 'crit').length, trocas: row?.trocasUn ?? 0, media: row?.media } })()
  function xlsx() {
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(R.rows.map(r => ({ Loja: r.cl.nome, 'Aderência média %': r.media ?? '', Auditorias: r.audits.length, 'Rupturas no período': r.rup.length, 'Rupturas abertas': r.rupAbertas, 'Lotes encerrados': r.lots.length, 'Trocas (un)': r.trocasUn, 'Eventos': r.ev.length }))), 'Resumo')
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(R.rows.flatMap(r => r.ev.map(e => ({ Loja: r.cl.nome, Data: fmtDT(e.at), Tipo: e.tipo, Descrição: e.txt })))), 'Extrato')
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(R.rows.flatMap(r => r.trocas.map(t => ({ Loja: r.cl.nome, Data: fmtDT(t.at), Produto: names(t.skuId), Qtd: t.qtd, Motivo: t.motivo })))), 'Trocas')
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(R.rows.flatMap(r => r.lots.map(l => ({ Loja: r.cl.nome, Produto: names(l.skuId), Venc: fmtDate(l.venc), Qtd: l.qtd, Desfecho: l.closed!.desfecho })))), 'Validade')
    download(`relatorio-localshelf-${todayStr()}.xlsx`, new Blob([XLSX.write(wb, { type: 'array', bookType: 'xlsx' })], { type: 'application/octet-stream' }))
  }
  return <Shell title="Relatórios" guardiao>
    <Card className="mb-3 no-print"><Seg value={p} onChange={setP} options={[{ v: 'dia', l: 'Diário' }, { v: 'sem', l: 'Semanal' }, { v: 'quin', l: 'Quinzenal' }, { v: 'mes', l: 'Mensal' }, { v: 'custom', l: 'Personalizado' }]} />
      {p === 'custom' && <div className="grid grid-cols-2 gap-2 mt-2"><Field label="De"><input type="date" value={a} onChange={e => setA(e.target.value)} /></Field><Field label="Até"><input type="date" value={b} onChange={e => setB(e.target.value)} /></Field></div>}
      <div className="mt-3"><Seg value={scope} onChange={setScope} options={[{ v: 'loja', l: 'Esta loja' }, { v: 'todas', l: 'Consolidado' }]} /></div>
      </Card>
    {res && cl && <Card className="mb-3"><div className="text-xs font-extrabold uppercase tracking-wider text-silver mb-2">Resumo executivo da visita</div><div className="font-display font-extrabold text-lg mb-2">Loja: {cl.nome}</div>
      <div className="space-y-1 text-sm"><div className="text-ok font-bold">Pedido sugerido: {res.cx} caixas ({res.un} unidades)</div><div>Rupturas tratadas: {res.resolv} | Abertas: {res.abertas}</div><div className="text-warn font-semibold">Validade crítica em aberto: {res.crit}</div><div>Trocas no período: {res.trocas} un{res.media != null && ` | Aderência média: ${res.media}%`}</div></div></Card>}
    <div className="space-y-2 mb-4 no-print"><Btn className="w-full" onClick={() => window.print()}>Gerar PDF Oficial com Timbre LocalShelf</Btn><Btn kind="ghost" className="w-full" onClick={xlsx}>Exportar Planilha Excel (.xlsx)</Btn></div>
    <div className="print-only mb-2" style={{ display: 'none' }}><img src="./logo-ls.png" style={{ height: 48 }} /><h1>LocalShelf — Relatório {co ? '· ' + co.fantasia : ''}</h1></div>
    <div className="text-xs text-silver-muted mb-2">{fmtDate(R.from.toISOString().slice(0, 10))} → {fmtDate(R.to.toISOString().slice(0, 10))}</div>
    {!R.rows.length && <Empty>Sem lojas.</Empty>}
    {R.rows.map(r => <Card key={r.cl.id} className="mb-3"><div className="font-semibold mb-2">{r.cl.nome}</div>
      <div className="grid grid-cols-3 gap-2 text-center mb-2">{[['Aderência', r.media == null ? '—' : r.media + '%'], ['Rupturas', r.rup.length], ['Trocas un', r.trocasUn], ['Lotes enc.', r.lots.length], ['Auditorias', r.audits.length], ['Vencidos aberto', r.critLots]].map(([l, v]) => <div key={String(l)} className="border border-silver/20 rounded-xl p-2"><div className="mono font-bold text-lg">{v}</div><div className="text-[10px] text-silver-muted uppercase">{l}</div></div>)}</div>
      {r.ev.length ? <div className="text-xs space-y-1">{r.ev.slice(0, 25).map(e => <div key={e.id} className="flex justify-between gap-2 border-t border-silver/10 pt-1"><span>{e.txt}</span><span className="text-silver-muted shrink-0">{fmtDT(e.at)}</span></div>)}{r.ev.length > 25 && <Pill>+{r.ev.length - 25} no Excel</Pill>}</div> : <div className="text-xs text-silver-muted">Sem eventos no período.</div>}</Card>)}
  </Shell>
}
