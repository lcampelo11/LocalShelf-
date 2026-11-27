import { useState } from 'react'
import { updateOps, uid, logEvento, update } from '../persistence-sync/store'
import { Btn, Card, Pill, Empty, toast, PrioStar, Search, LogoBox } from '../ui-components/ui'
import { ToolPage } from './ToolPage'
import { stockUnits, giroDia } from './calc'
import { fmtDT, norm } from '../ui-components/format'
import type { Count } from '../../types'

export function Estoque() {
  const [q, setQ] = useState(''); const [onlyP, setOnlyP] = useState(false); const [v, setV] = useState<Record<string, { cx: string; un: string }>>({})
  return <ToolPage title="Controle de Estoque">{({ cl, co, ops, skus }) => {
    const list = skus.filter(k => (!onlyP || k.priority) && (!q || norm(k.nome + k.ean).includes(norm(q))))
    const touched = Object.entries(v).filter(([, x]) => x.cx !== '' || x.un !== '')
    function save() {
      const at = new Date().toISOString(); const add: Count[] = []
      for (const [id, x] of touched) { const k = skus.find(s => s.id === id)!; const cx = +x.cx || 0, un = +x.un || 0; if (cx && !k.qtdCx) { toast(`Defina Qtd/Cx de “${k.nome}” para converter caixas.`, 'warn'); return }
        add.push({ id: uid(), skuId: id, at, caixas: cx, avulsas: un, units: cx * (k.qtdCx || 0) + un, kind: 'contagem' }) }
      updateOps(cl.id, o => { o.counts = [...o.counts, ...add] }); logEvento(cl.id, 'estoque', `Contagem de ${add.length} SKUs`); setV({}); toast(`${add.length} contagens salvas`)
    }
    return <>
      <p className="text-xs text-silver-muted mb-3">Digite caixas fechadas e unidades avulsas. A conversão usa Qtd/Cx. O giro real aparece após 2 contagens do mesmo SKU (cruzando entregas confirmadas).</p>
      <Search value={q} onChange={setQ} /><label className="flex items-center gap-2 mb-3 text-sm"><input type="checkbox" checked={onlyP} onChange={e => setOnlyP(e.target.checked)} />⭐ Somente Prioritários</label>
      {!list.length && <Empty>Sem SKUs ativos no mix desta loja.</Empty>}
      <div className="space-y-2">{list.map(k => { const st = stockUnits(ops, k.id), g = giroDia(ops, k.id); const x = v[k.id] || { cx: '', un: '' }; const cob = g && g > 0 ? st.units / g : null
        return <Card key={k.id} className={k.priority ? '!border-warn' : ''}><div className="flex gap-2 items-start"><LogoBox src={k.thumb} name={k.nome} size={36} /><div className="flex-1 min-w-0"><div className="text-sm font-semibold leading-tight"><PrioStar on={k.priority} /> {k.nome}</div><div className="text-xs text-silver-muted">{k.qtdCx ? k.qtdCx + ' un/cx' : <span className="text-warn">⏳ Qtd/Cx pendente</span>}{st.at && ' · contado ' + fmtDT(st.at)}</div></div><div className="text-right"><div className="mono font-bold">{st.units}</div><div className="text-[10px] text-silver-muted">un</div></div></div>
          <div className="flex gap-1 mt-1 flex-wrap">{g != null && <Pill>giro {g.toFixed(1)}/dia</Pill>}{cob != null && <Pill tone={cob < 3 ? 'crit' : cob < 7 ? 'warn' : 'ok'}>{cob.toFixed(1)} dias</Pill>}{g == null && <Pill tone="warn">sem giro</Pill>}</div>
          <div className="grid grid-cols-[1fr_1fr_auto] gap-2 mt-2 items-center"><input placeholder="caixas" inputMode="numeric" value={x.cx} onChange={e => setV({ ...v, [k.id]: { ...x, cx: e.target.value.replace(/\D/g, '') } })} /><input placeholder="avulsas" inputMode="numeric" value={x.un} onChange={e => setV({ ...v, [k.id]: { ...x, un: e.target.value.replace(/\D/g, '') } })} />
            <span className="mono text-xs text-silver-muted w-16 text-right">= {(+x.cx || 0) * (k.qtdCx || 0) + (+x.un || 0)}</span></div>
          {!k.qtdCx && <div className="flex gap-2 mt-2"><input className="!min-h-[36px]" placeholder="informar Qtd/Cx" inputMode="numeric" onBlur={e => { const n = +e.target.value; if (n > 0) update(s => { s.companies = s.companies.map(c => c.id === co!.id ? { ...c, skus: c.skus.map(z => z.id === k.id ? { ...z, qtdCx: n } : z) } : c) }, 'companies') }} /></div>}</Card> })}</div>
      {touched.length > 0 && <div className="fixed bottom-20 left-3 right-3 max-w-[456px] mx-auto z-40"><Btn className="w-full shadow-xl" onClick={save}>Salvar {touched.length} contagem(ns)</Btn></div>}</>
  }}</ToolPage>
}
