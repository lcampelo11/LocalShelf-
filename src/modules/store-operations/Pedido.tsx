import { useState } from 'react'
import * as XLSX from 'xlsx'
import { update, updateOps, logEvento, useStore } from '../persistence-sync/store'
import { Btn, Card, Empty, toast, PrioStar, Field } from '../ui-components/ui'
import { ToolPage } from './ToolPage'
import { sugestaoPedido } from './calc'
import { todayStr, download, norm } from '../ui-components/format'

export function Pedido() {
  const s = useStore(); const [onlyP, setOnlyP] = useState(false); const [q, setQ] = useState('')
  return <ToolPage title="Sugestão de Pedido">{({ cl, ops, skus }) => {
    const lista = skus.filter(k => (!onlyP || k.priority) && (!q || norm(k.nome + k.ean + k.marca).includes(norm(q))))
    const auto = new Map(sugestaoPedido(cl, ops, skus, s.settings.cobertura).map(r => [r.sku.id, r]))
    const man = ops.pedido || {}
    const setQtd = (id: string, v: number) => updateOps(cl.id, o => { o.pedido = { ...(o.pedido || {}), [id]: Math.max(0, Math.round(v)) } })
    const linhas = skus.filter(k => (man[k.id] || 0) > 0).map(k => { const n = man[k.id]; return { sku: k, n, un: k.qtdCx ? n * k.qtdCx : n } })
    const totCx = linhas.reduce((a, r) => a + (r.sku.qtdCx ? r.n : 0), 0), totUn = linhas.reduce((a, r) => a + r.un, 0)
    const txt = `*Pedido sugerido — ${cl.nome}* (${todayStr().split('-').reverse().join('/')})\n` + linhas.map(r => `${r.sku.priority ? '⭐ ' : ''}${r.sku.nome}: ${r.sku.qtdCx ? r.n + ' cx (' + r.un + ' un)' : r.n + ' un'}`).join('\n') + `\nTotal: ${totCx} cx · ${totUn} un`
    const xl = () => { const ws = XLSX.utils.json_to_sheet(linhas.map(r => ({ SKU: r.sku.nome, Prioritário: r.sku.priority ? 'sim' : '', 'Un/cx': r.sku.qtdCx ?? 'pendente', Caixas: r.sku.qtdCx ? r.n : '', Unidades: r.un }))); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Pedido'); download(`pedido-${cl.nome.replace(/[^\w]+/g, '-')}-${todayStr()}.xlsx`, new Blob([XLSX.write(wb, { type: 'array', bookType: 'xlsx' })], { type: 'application/octet-stream' })) }
    const comAuto = [...auto.values()].filter(r => !r.semGiro && r.faltaUn > 0)
    return <>
      <Card className="mb-3"><div className="text-xs font-extrabold uppercase tracking-wider text-silver mb-1">Pedido — {cl.nome}</div><div className="text-sm text-silver-muted mb-3">Mix completo da loja. Digite a quantidade a pedir em cada produto. Com 2 ou mais contagens de estoque, o app passa a sugerir sozinho.</div>
        <div className="flex items-end gap-3"><div className="w-28"><Field label="Cobertura (dias)"><input inputMode="numeric" value={s.settings.cobertura} onChange={e => update(x => { x.settings.cobertura = Math.max(1, +e.target.value.replace(/\D/g, '') || 1) })} /></Field></div>
          <label className="flex items-center gap-2 mb-3 text-sm"><input type="checkbox" checked={onlyP} onChange={e => setOnlyP(e.target.checked)} />⭐ Só prioritários</label></div>
        <input className="mb-2" value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar produto, EAN, marca…" />
        <div className="flex gap-2 flex-wrap"><Btn small kind="silver" disabled={!comAuto.length} onClick={() => { updateOps(cl.id, o => { const p = { ...(o.pedido || {}) }; for (const r of comAuto) p[r.sku.id] = r.caixas ?? r.faltaUn; o.pedido = p }); toast(comAuto.length + ' sugestões automáticas aplicadas') }}>⚡ Aplicar sugestão automática ({comAuto.length})</Btn><Btn small kind="ghost" disabled={!linhas.length} onClick={() => updateOps(cl.id, o => { o.pedido = {} })}>Limpar pedido</Btn></div></Card>
      {!skus.length && <Empty>Esta loja ainda não tem mix. Monte em Mix / PLU.</Empty>}
      <div className="space-y-2">{lista.map(k => { const a = auto.get(k.id); const v = man[k.id] || 0; const un = k.qtdCx ? 'cx' : 'un'
        return <Card key={k.id} className={k.priority ? '!border-warn' : ''}>
          <div className="font-bold leading-tight"><PrioStar on={k.priority} /> {k.nome}</div>
          <div className="text-xs text-silver-muted mt-1">{k.marca}{k.gramatura ? ' · ' + k.gramatura : ''} · {k.qtdCx ? k.qtdCx + ' un/cx' : '⏳ Qtd/Cx pendente'}{a && !a.semGiro ? ` · Est ${a.estoque} · Giro ${Math.round((a.giro || 0) * 7)}/sem` : ' · sem histórico de giro'}</div>
          {a && !a.semGiro && a.faltaUn > 0 && <div className="text-xs text-warn mt-1">Sugestão automática: {a.caixas != null ? a.caixas + ' cx' : a.faltaUn + ' un'}</div>}
          <div className="flex items-center gap-2 mt-2"><span className="text-xs text-silver-muted flex-1">Pedir ({un})</span>
            <button className="w-10 h-10 rounded-xl border border-silver/40 text-xl" onClick={() => setQtd(k.id, v - 1)}>−</button>
            <input className="!w-16 text-center mono" inputMode="numeric" value={v || ''} placeholder="0" onChange={e => setQtd(k.id, +e.target.value.replace(/\D/g, '') || 0)} />
            <button className="w-10 h-10 rounded-xl border border-silver/40 text-xl" onClick={() => setQtd(k.id, v + 1)}>+</button></div></Card> })}</div>
      {linhas.length > 0 && <>
        <div className="text-center text-sm text-silver-muted mt-3">{linhas.length} itens · Total: <b className="text-silver-bright mono">{totCx} cx · {totUn} un</b></div>
        <div className="mt-3 space-y-2">
          <Btn className="w-full" onClick={() => { navigator.clipboard?.writeText(txt).catch(() => {}); logEvento(cl.id, 'pedido', `Pedido fechado: ${linhas.length} itens (${totCx} cx)`); window.open('https://wa.me/?text=' + encodeURIComponent(txt), '_blank'); toast('Pedido copiado e enviado ao WhatsApp') }}>Fechar Pedido & Enviar WhatsApp</Btn>
          <div className="grid grid-cols-2 gap-2"><Btn kind="ghost" onClick={() => window.print()}>Exportar PDF</Btn><Btn kind="ghost" onClick={xl}>Planilha (.xlsx)</Btn></div></div></>}</>
  }}</ToolPage>
}
