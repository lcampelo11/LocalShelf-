import { useState } from 'react'
import { updateOps, uid, logEvento } from '../persistence-sync/store'
import { Btn, Card, Field, Pill, Sheet, Empty, toast, PrioStar, Search, Seg } from '../ui-components/ui'
import { ToolPage } from './ToolPage'
import { validadeNivel } from './calc'
import { fmtDate, norm, daysUntil } from '../ui-components/format'
import { fireWebhook } from '../admin/webhooks'
import { alertaValidade } from '../ui-components/sound'
import type { Lot } from '../../types'

const DESFECHOS = ['Vendido normal', 'Vendido com rebaixa', 'Enviado para troca', 'Quebra / perda', 'Ação especial'] as const
function MiniCal({ iso }: { iso: string }) {
  const d = new Date(iso + 'T00:00:00'); const n = validadeNivel(iso); const col = n.tone === 'crit' ? '#EF4444' : n.tone === 'warn' ? '#B91C1C' : '#10B981'
  return <div className={`w-12 shrink-0 rounded-lg overflow-hidden text-center border ${n.pulse ? 'pulse-alert' : ''}`} style={{ borderColor: col }}><div style={{ background: col }} className="text-[9px] font-bold text-black uppercase leading-4">{d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')}</div><div className="font-display font-extrabold text-lg leading-6">{d.getDate()}</div><div className="text-[9px] text-silver-muted leading-3 pb-0.5">{d.getFullYear()}</div></div>
}
export function Validade() {
  const [q, setQ] = useState(''); const [onlyP, setOnlyP] = useState(false); const [add, setAdd] = useState<{ skuId: string; lote: string; venc: string; qtd: string } | null>(null); const [close, setClose] = useState<Lot | null>(null); const [dQtd, setDQtd] = useState(''); const [showClosed, setShowClosed] = useState(false)
  return <ToolPage title="Controle de Validade">{({ cl, co, ops, skus, skuName }) => {
    const open = ops.lots.filter(l => !l.closed && skus.concat(co?.skus || []).some(s => s.id === l.skuId))
    const bySku = new Map<string, Lot[]>(); for (const l of open) bySku.set(l.skuId, [...(bySku.get(l.skuId) || []), l])
    const ids = [...bySku.keys()].filter(id => { const k = co?.skus.find(x => x.id === id); return k && (!onlyP || k.priority) && (!q || norm(k.nome).includes(norm(q))) }).sort((a, b) => [...bySku.get(a)!].sort((x, y) => x.venc.localeCompare(y.venc))[0].venc.localeCompare([...bySku.get(b)!].sort((x, y) => x.venc.localeCompare(y.venc))[0].venc))
    const cnt = { crit: open.filter(l => validadeNivel(l.venc).tone === 'crit').length, warn: open.filter(l => validadeNivel(l.venc).tone === 'warn').length }
    return <>
      <div className="flex gap-2 mb-3"><Pill tone="crit">{cnt.crit} críticos</Pill><Pill tone="warn">{cnt.warn} atenção</Pill><Pill>{open.length} lotes</Pill></div>
      <div className="flex gap-2 mb-3"><Btn className="flex-1" onClick={() => setAdd({ skuId: '', lote: '', venc: '', qtd: '' })}>+ Lançar lote</Btn><Btn kind="ghost" onClick={() => { cnt.crit ? alertaValidade('crit') : alertaValidade('warn') }}>🔔 Testar alerta</Btn></div>
      <Search value={q} onChange={setQ} ph="Filtrar SKU…" /><label className="flex items-center gap-2 mb-3 text-sm"><input type="checkbox" checked={onlyP} onChange={e => setOnlyP(e.target.checked)} />⭐ Somente Prioritários</label>
      {!ids.length && <Empty>Nenhum lote em controle. Lance os lotes vistos no depósito/gôndola. Ordem FEFO: o que vence primeiro aparece primeiro.</Empty>}
      <div className="space-y-2">{ids.map(id => { const sku = co!.skus.find(x => x.id === id)!; return <Card key={id} className={sku.priority ? '!border-warn' : ''}><div className="font-semibold text-sm mb-2"><PrioStar on={sku.priority} /> {sku.nome}</div>
        {bySku.get(id)!.sort((a, b) => a.venc.localeCompare(b.venc)).map((l, i) => { const n = validadeNivel(l.venc); return <div key={l.id} className="flex items-center gap-3 py-2 border-t border-silver/15"><div className="flex-1 min-w-0"><div className="text-sm">{i === 0 && <span className="text-[10px] mr-1 bg-crimson text-white rounded px-1">FEFO</span>}Lote <span className="mono">{l.lote || '—'}</span> · <b>{l.qtd}</b> un</div><div className="text-xs"><Pill tone={n.tone}>{n.label}</Pill></div></div><Btn small kind="ghost" onClick={() => { setClose(l); setDQtd(String(l.qtd)) }}>Encerrar</Btn><MiniCal iso={l.venc} /></div> })}</Card> })}</div>
      <button className="text-xs text-silver-muted underline mt-4" onClick={() => setShowClosed(!showClosed)}>{showClosed ? 'ocultar' : 'ver'} lotes encerrados ({ops.lots.filter(l => l.closed).length})</button>
      {showClosed && ops.lots.filter(l => l.closed).slice(0, 40).map(l => <div key={l.id} className="text-xs text-silver-muted border-t border-silver/10 py-1">{skuName(l.skuId)} · {fmtDate(l.venc)} · {l.closed!.desfecho}</div>)}
      <Sheet open={!!add} onClose={() => setAdd(null)} title="Lançar lote">{add && <>
        <Field label="Produto"><select value={add.skuId} onChange={e => setAdd({ ...add, skuId: e.target.value })}><option value="">Selecione…</option>{skus.map(k => <option key={k.id} value={k.id}>{k.priority ? '⭐ ' : ''}{k.nome}</option>)}</select></Field>
        <div className="grid grid-cols-2 gap-2"><Field label="Vencimento"><input type="date" value={add.venc} onChange={e => setAdd({ ...add, venc: e.target.value })} /></Field><Field label="Quantidade (un)"><input inputMode="numeric" value={add.qtd} onChange={e => setAdd({ ...add, qtd: e.target.value.replace(/\D/g, '') })} /></Field></div>
        <Field label="Lote (opcional)"><input className="mono" value={add.lote} onChange={e => setAdd({ ...add, lote: e.target.value })} /></Field>
        <Btn disabled={!add.skuId || !add.venc || !(+add.qtd > 0)} onClick={() => { const l: Lot = { id: uid(), skuId: add.skuId, lote: add.lote, venc: add.venc, qtd: +add.qtd }; updateOps(cl.id, o => { o.lots = [...o.lots, l] }); logEvento(cl.id, 'validade', `Lote ${skuName(l.skuId)} vence ${fmtDate(l.venc)} (${l.qtd} un)`); const n = validadeNivel(l.venc); if (n.tone !== 'ok') alertaValidade(n.tone); if (daysUntil(l.venc) < 7) fireWebhook('vencimento_7d', { loja: cl.nome, sku: skuName(l.skuId), venc: l.venc, qtd: l.qtd }); setAdd(null); toast('Lote lançado') }}>Salvar</Btn></>}</Sheet>
      <Sheet open={!!close} onClose={() => setClose(null)} title="Desfecho do lote">{close && <>
        <p className="text-sm mb-2">{skuName(close.skuId)} · vence {fmtDate(close.venc)}</p>
        <Field label="Quantidade no desfecho (un)"><input inputMode="numeric" value={dQtd} onChange={e => setDQtd(e.target.value.replace(/\D/g, ''))} /></Field>
        <div className="space-y-2">{DESFECHOS.map(d => <Btn key={d} kind={d.startsWith('Enviado') || d.startsWith('Quebra') ? 'danger' : 'silver'} className="w-full" onClick={() => {
          const q = +dQtd || close.qtd; updateOps(cl.id, o => { o.lots = o.lots.map(x => x.id === close.id ? { ...x, closed: { at: new Date().toISOString(), desfecho: d } } : x); if (d.startsWith('Enviado') || d.startsWith('Quebra')) o.trocas = [{ id: uid(), skuId: close.skuId, qtd: q, motivo: d.startsWith('Enviado') ? 'Vencido/validade' : 'Quebra / perda', at: new Date().toISOString(), origem: 'validade' }, ...o.trocas] })
          logEvento(cl.id, 'validade', `Lote encerrado: ${skuName(close.skuId)} — ${d}`); setClose(null); toast('Lote encerrado' + (d.startsWith('Enviado') || d.startsWith('Quebra') ? ' e enviado ao Histórico de Trocas' : '')) }}>{d}</Btn>)}</div></>}</Sheet></>
  }}</ToolPage>
}
