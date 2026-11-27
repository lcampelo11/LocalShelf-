import { useState } from 'react'
import { updateOps, uid, logEvento } from '../persistence-sync/store'
import { Btn, Card, Field, Sheet, Empty, toast, Pill, Seg } from '../ui-components/ui'
import { ToolPage } from './ToolPage'
import { giroDia } from './calc'
import { fmtDT } from '../ui-components/format'

export function Trocas() {
  const [f, setF] = useState<{ skuId: string; qtd: string; motivo: string } | null>(null)
  return <ToolPage title="Histórico de Trocas">{({ cl, ops, skus, skuName }) => {
    const tot = new Map<string, number>(); for (const t of ops.trocas) tot.set(t.skuId, (tot.get(t.skuId) || 0) + t.qtd)
    return <>
      <Btn className="mb-3 w-full" onClick={() => setF({ skuId: '', qtd: '', motivo: 'Avaria' })}>+ Registrar troca / avaria</Btn>
      {tot.size > 0 && <Card className="mb-3"><div className="text-xs font-semibold uppercase text-silver-muted mb-2">Total por SKU (cruzado com giro)</div>{[...tot.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([id, q]) => { const g = giroDia(ops, id); return <div key={id} className="flex justify-between text-sm py-1 border-t border-silver/15"><span className="truncate pr-2">{skuName(id)}</span><span className="mono">{q} un{g ? ` · ${(q / (g * 30) * 100).toFixed(0)}% do giro/30d` : ''}</span></div> })}</Card>}
      {!ops.trocas.length && <Empty>Nenhuma troca. Lotes encerrados como “enviado para troca” caem aqui automaticamente.</Empty>}
      {ops.trocas.map(t => <Card key={t.id} className="mb-2"><div className="flex items-center gap-2"><div className="flex-1"><div className="text-sm font-semibold">{skuName(t.skuId)}</div><div className="text-xs text-silver-muted">{t.motivo} · {fmtDT(t.at)}</div></div><Pill tone={t.origem === 'validade' ? 'warn' : 'silver'}>{t.origem === 'validade' ? 'via validade' : 'manual'}</Pill><span className="mono font-bold">{t.qtd}</span><button className="text-crit px-1" onClick={() => updateOps(cl.id, o => { o.trocas = o.trocas.filter(x => x.id !== t.id) })}>🗑</button></div></Card>)}
      <Sheet open={!!f} onClose={() => setF(null)} title="Registrar troca">{f && <>
        <Field label="Produto"><select value={f.skuId} onChange={e => setF({ ...f, skuId: e.target.value })}><option value="">Selecione…</option>{skus.map(k => <option key={k.id} value={k.id}>{k.nome}</option>)}</select></Field>
        <Field label="Quantidade (un)"><input inputMode="numeric" value={f.qtd} onChange={e => setF({ ...f, qtd: e.target.value.replace(/\D/g, '') })} /></Field>
        <Field label="Motivo"><Seg value={f.motivo} onChange={v => setF({ ...f, motivo: v })} options={['Avaria', 'Vencido', 'Embalagem violada', 'Outro'].map(v => ({ v, l: v }))} /></Field>
        <Btn disabled={!f.skuId || !(+f.qtd > 0)} onClick={() => { updateOps(cl.id, o => { o.trocas = [{ id: uid(), skuId: f.skuId, qtd: +f.qtd, motivo: f.motivo, at: new Date().toISOString(), origem: 'manual' }, ...o.trocas] }); logEvento(cl.id, 'troca', `Troca: ${skuName(f.skuId)} ×${f.qtd} (${f.motivo})`); setF(null); toast('Troca registrada') }}>Salvar</Btn></>}</Sheet></>
  }}</ToolPage>
}
