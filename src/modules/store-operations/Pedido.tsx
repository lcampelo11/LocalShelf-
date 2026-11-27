import { useState } from 'react'
import * as XLSX from 'xlsx'
import { update, logEvento, useStore } from '../persistence-sync/store'
import { Btn, Card, Empty, toast, PrioStar, Field } from '../ui-components/ui'
import { ToolPage } from './ToolPage'
import { sugestaoPedido } from './calc'
import { todayStr, download } from '../ui-components/format'

export function Pedido() {
  const s = useStore(); const [onlyP, setOnlyP] = useState(false)
  return <ToolPage title="Sugestão de Pedido">{({ cl, ops, skus }) => {
    const rows = sugestaoPedido(cl, ops, skus.filter(k => !onlyP || k.priority), s.settings.cobertura)
    const pedir = rows.filter(r => r.faltaUn > 0); const semGiro = rows.filter(r => r.semGiro)
    const totCx = pedir.reduce((a, r) => a + (r.caixas || 0), 0), totUn = pedir.reduce((a, r) => a + r.totalUn, 0)
    const txt = `*Pedido sugerido — ${cl.nome}* (${todayStr().split('-').reverse().join('/')})\n` + pedir.map(r => `${r.sku.priority ? '⭐ ' : ''}${r.sku.nome}: ${r.caixas != null ? r.caixas + ' cx (' + r.totalUn + ' un)' : r.faltaUn + ' un (Qtd/Cx pendente)'}`).join('\n') + `\nTotal: ${totCx} cx · ${totUn} un`
    const xl = () => { const ws = XLSX.utils.json_to_sheet(pedir.map(r => ({ SKU: r.sku.nome, Prioritário: r.sku.priority ? 'sim' : '', Estoque: r.estoque, 'Giro/sem': r.giro != null ? Math.round(r.giro * 7) : '', 'Un/cx': r.sku.qtdCx ?? 'pendente', Caixas: r.caixas ?? '', Unidades: r.totalUn }))); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Pedido'); download(`pedido-${cl.nome.replace(/\W+/g, '-')}-${todayStr()}.xlsx`, new Blob([XLSX.write(wb, { type: 'array', bookType: 'xlsx' })], { type: 'application/octet-stream' })) }
    return <>
      <Card className="mb-3"><div className="text-xs font-extrabold uppercase tracking-wider text-silver mb-1">Sugestão de pedido — {cl.nome}</div><div className="text-sm text-silver-muted mb-3">Cálculo: giro real × caixa fechada (Qtd/Cx)</div>
        <div className="flex items-end gap-3"><div className="w-28"><Field label="Cobertura (dias)"><input inputMode="numeric" value={s.settings.cobertura} onChange={e => update(x => { x.settings.cobertura = Math.max(1, +e.target.value.replace(/\D/g, '') || 1) })} /></Field></div>
          <label className="flex items-center gap-2 mb-3 text-sm"><input type="checkbox" checked={onlyP} onChange={e => setOnlyP(e.target.checked)} />⭐ Só prioritários</label></div>
        <p className="text-[11px] text-silver-muted">giro × cobertura × (1 + ação ativa) × 1,2 se prioritário − estoque − em trânsito. Sem 2 contagens não há giro e o app <b>não chuta</b> pedido.</p></Card>
      {semGiro.length > 0 && <Card className="mb-3 !border-warn text-sm">⏳ {semGiro.length} SKU(s) sem histórico de giro — faça ao menos 2 contagens em dias diferentes (Controle de Estoque).</Card>}
      {!pedir.length && <Empty>Nenhum item a pedir com os dados atuais.</Empty>}
      <div className="space-y-2.5">{pedir.map(r => { const strong = r.ruptura || r.sku.priority; return <Card key={r.sku.id} className={r.sku.priority ? '!border-warn' : ''}>
        <div className="font-bold leading-tight text-lg"><PrioStar on={r.sku.priority} /> {r.sku.nome}</div>
        <div className="text-xs text-silver-muted mt-1">Est: {r.estoque} un{r.ruptura ? ' (Ruptura)' : ''}{r.giro != null ? ` | Giro: ${Math.round(r.giro * 7)}/sem` : ''} | {r.sku.qtdCx ? r.sku.qtdCx + ' un/cx' : '⏳ Qtd/Cx pendente'}{r.transito ? ` | Trânsito: ${r.transito}` : ''}{r.boost ? ` | Ação +${r.boost}%` : ''}</div>
        <div className={`inline-block mt-2.5 rounded-xl px-4 py-2 font-extrabold text-sm border-2 ${strong ? 'bg-crimson border-crimson text-white' : 'bg-surface-high border-silver/60 text-silver-bright'}`}>PEDIR: {r.caixas != null ? `${r.caixas} CX (${r.totalUn} un)` : `${r.faltaUn} UN`}</div></Card> })}</div>
      {pedir.length > 0 && <>
        <div className="text-center text-sm text-silver-muted mt-3">Total sugerido: <b className="text-silver-bright mono">{totCx} cx · {totUn} un</b></div>
        <div className="mt-3 space-y-2">
          <Btn className="w-full" onClick={() => { navigator.clipboard?.writeText(txt).catch(() => {}); logEvento(cl.id, 'pedido', `Pedido fechado: ${pedir.length} itens (${totCx} cx)`); window.open('https://wa.me/?text=' + encodeURIComponent(txt), '_blank'); toast('Pedido copiado e enviado ao WhatsApp') }}>Fechar Pedido & Enviar WhatsApp</Btn>
          <div className="grid grid-cols-2 gap-2"><Btn kind="ghost" onClick={() => window.print()}>Exportar PDF</Btn><Btn kind="ghost" onClick={xl}>Planilha (.xlsx)</Btn></div></div></>}</>
  }}</ToolPage>
}
