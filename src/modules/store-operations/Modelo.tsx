import { useState } from 'react'
import { updateOps, uid, logEvento } from '../persistence-sync/store'
import { Btn, Card, Field, ImagePick, Pill, Empty, toast } from '../ui-components/ui'
import { ToolPage } from './ToolPage'
import { fmtDT } from '../ui-components/format'

const faixa = (p: number) => p >= 80 ? { l: 'Próximo do ideal', t: 'ok' as const } : p >= 50 ? { l: 'Aceitável', t: 'warn' as const } : { l: 'Longe do ideal', t: 'crit' as const }
export function Modelo() {
  const [photo, setPhoto] = useState(''); const [cabem, setCabem] = useState('')
  return <ToolPage title="Modelo Operacional">{({ cl, ops, skus }) => {
    const total = skus.length; const pct = total ? Math.min(100, Math.round(+cabem / total * 100)) : 0
    return <>
      <p className="text-xs text-silver-muted mb-3">Para lojas que não comportam o planograma completo: registre a realidade e informe quantos SKUs do Guia Ideal cabem de fato. O % de aderência realista passa a ser a meta daquela loja.</p>
      <Card className="mb-4"><ImagePick label="📷 Foto da realidade da loja" value={photo} onChange={setPhoto} max={1400} />
        <Field label={`SKUs do Guia Ideal que cabem (de ${total})`}><input inputMode="numeric" value={cabem} onChange={e => setCabem(e.target.value.replace(/\D/g, ''))} /></Field>
        {cabem && <div className="mb-3 flex items-center gap-2"><span className="font-display font-extrabold text-3xl">{pct}%</span><Pill tone={faixa(pct).t}>{faixa(pct).l}</Pill></div>}
        <Btn disabled={!cabem || !total} onClick={() => { updateOps(cl.id, o => { o.modelos = [{ id: uid(), at: new Date().toISOString(), photo: photo || undefined, cabem: +cabem, total, pct }, ...o.modelos] }); logEvento(cl.id, 'modelo', `Modelo operacional: ${pct}% (${cabem}/${total})`); setPhoto(''); setCabem(''); toast('Modelo salvo') }}>Salvar modelo</Btn></Card>
      {!ops.modelos.length && <Empty>Nenhum modelo registrado.</Empty>}
      {ops.modelos.map(m => <Card key={m.id} className="mb-2"><div className="flex gap-3 items-center">{m.photo && <img src={m.photo} className="w-16 h-16 rounded-lg object-cover" />}<div className="flex-1"><div className="font-bold">{m.pct}% · {m.cabem}/{m.total} SKUs</div><div className="text-xs text-silver-muted">{fmtDT(m.at)}</div></div><Pill tone={faixa(m.pct).t}>{faixa(m.pct).l}</Pill></div></Card>)}</>
  }}</ToolPage>
}
