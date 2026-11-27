import { useState } from 'react'
import { updateOps, uid, logEvento } from '../persistence-sync/store'
import { Btn, Card, Pill, Empty, toast, PrioStar, Search } from '../ui-components/ui'
import { ToolPage } from './ToolPage'
import { stockUnits } from './calc'
import { fmtDT, norm } from '../ui-components/format'
import { fireWebhook } from '../admin/webhooks'

export function Rupturas() {
  const [q, setQ] = useState('')
  return <ToolPage title="Controle de Rupturas">{({ cl, ops, skus, skuName }) => {
    const abertas = ops.rupturas.filter(r => !r.resolvedAt); const has = (id: string) => abertas.some(r => r.skuId === id)
    const mark = (skuId: string, tipo: 'total' | 'virtual') => { const k = skus.find(s => s.id === skuId); updateOps(cl.id, o => { o.rupturas = [{ id: uid(), skuId, tipo, at: new Date().toISOString() }, ...o.rupturas] }); logEvento(cl.id, 'ruptura', `Ruptura ${tipo}: ${skuName(skuId)}`); if (k?.priority) fireWebhook('ruptura_critica', { loja: cl.nome, sku: k.nome, tipo }); toast('Ruptura registrada') }
    // retroalimentação: auditoria IA (ausentes) × estoque; contagem zerada
    const ult = ops.audits[0]; const sug: { skuId: string; tipo: 'total' | 'virtual'; why: string }[] = []
    for (const k of skus) { if (has(k.id)) continue; const st = stockUnits(ops, k.id); if (ult?.ausentes.includes(k.id)) sug.push({ skuId: k.id, tipo: st.units > 0 ? 'virtual' : 'total', why: st.units > 0 ? `Auditoria: ausente na gôndola, mas ${st.units} un no depósito` : 'Auditoria: ausente e sem estoque' }); else if (st.at && st.units === 0) sug.push({ skuId: k.id, tipo: 'total', why: 'Contagem de estoque zerada' }) }
    const list = skus.filter(k => !q || norm(k.nome).includes(norm(q)))
    return <>
      <div className="flex gap-2 mb-3"><Pill tone="crit">{abertas.filter(r => r.tipo === 'total').length} totais</Pill><Pill tone="warn">{abertas.filter(r => r.tipo === 'virtual').length} virtuais</Pill></div>
      <p className="text-xs text-silver-muted mb-3"><b>Total:</b> sem estoque na loja. <b>Virtual:</b> tem no depósito, falta abastecer a gôndola.</p>
      {sug.length > 0 && <><div className="text-xs font-semibold uppercase text-warn mb-1">Sugestões (cruzamento estoque × auditoria)</div>{sug.slice(0, 8).map(s => <Card key={s.skuId} className="mb-2 !border-warn"><div className="text-sm font-semibold">{skuName(s.skuId)}</div><div className="text-xs text-silver-muted mb-2">{s.why}</div><Btn small onClick={() => mark(s.skuId, s.tipo)}>Registrar ruptura {s.tipo}</Btn></Card>)}</>}
      <div className="text-xs font-semibold uppercase text-silver-muted mt-3 mb-1">Abertas</div>
      {!abertas.length && <Empty>Sem rupturas abertas 🎉</Empty>}
      {abertas.map(r => <Card key={r.id} className="mb-2"><div className="flex items-center gap-2"><div className="flex-1"><div className="text-sm font-semibold"><PrioStar on={!!skus.find(k => k.id === r.skuId)?.priority} /> {skuName(r.skuId)}</div><div className="text-xs text-silver-muted">desde {fmtDT(r.at)}</div></div><Pill tone={r.tipo === 'total' ? 'crit' : 'warn'}>{r.tipo}</Pill><Btn small kind="silver" onClick={() => { updateOps(cl.id, o => { o.rupturas = o.rupturas.map(x => x.id === r.id ? { ...x, resolvedAt: new Date().toISOString() } : x) }); logEvento(cl.id, 'ruptura', `Resolvida: ${skuName(r.skuId)}`) }}>Resolver</Btn></div></Card>)}
      <div className="text-xs font-semibold uppercase text-silver-muted mt-4 mb-1">Registrar nova</div><Search value={q} onChange={setQ} />
      {list.filter(k => !has(k.id)).slice(0, 30).map(k => <div key={k.id} className="flex items-center gap-2 py-2 border-t border-silver/15"><div className="flex-1 text-sm"><PrioStar on={k.priority} /> {k.nome}</div><Btn small kind="danger" onClick={() => mark(k.id, 'total')}>Total</Btn><Btn small kind="ghost" onClick={() => mark(k.id, 'virtual')}>Virtual</Btn></div>)}</>
  }}</ToolPage>
}
