import { useState } from 'react'
import { go, update, opsOf } from '../persistence-sync/store'
import { Btn, Card, Title, Confirm, toast } from '../ui-components/ui'
import { ToolPage } from './ToolPage'
import { MixPlu } from '../clients-mix/MixPlu'
import { idbKeys, idbDel } from '../persistence-sync/idb'

export function ClientSettings() {
  const [c1, setC1] = useState(false); const [c2, setC2] = useState(false)
  return <ToolPage title="Configurações do Cliente">{({ cl }) => {
    const o = opsOf(cl.id); const n = o.lots.length + o.counts.length + o.rupturas.length + o.trocas.length + o.audits.length + o.eventos.length
    return <>
      <Card className="mb-3"><Title sub="Dados cadastrais, duplo endereço e contatos">Cadastro</Title><Btn onClick={() => go('client-edit', cl.id)}>Editar loja</Btn></Card>
      <Title>Mix e PLUs</Title><MixPlu embedded />
      <Card className="mt-4"><Title sub={`${n} registros operacionais desta loja`}>Armazenamento desta loja</Title>
        <div className="flex gap-2 flex-wrap"><Btn kind="ghost" small onClick={() => setC1(true)}>Apagar fotos de auditoria</Btn><Btn kind="danger" small onClick={() => setC2(true)}>Zerar dados operacionais</Btn></div></Card>
      <Confirm open={c1} onClose={() => setC1(false)} text="Apagar as fotos de auditoria desta loja (as notas e % ficam)?" onYes={async () => { const ks = (await idbKeys()).filter(k => String(k).startsWith('a:' + cl.id + ':')); for (const k of ks) await idbDel(String(k)); toast(ks.length + ' fotos apagadas') }} />
      <Confirm open={c2} onClose={() => setC2(false)} text="Zerar lotes, contagens, rupturas, trocas, auditorias e histórico desta loja? Não dá para desfazer." yes="Zerar" onYes={() => { update(s => { const x = { ...s.ops }; delete x[cl.id]; s.ops = x }, 'ops:' + cl.id); toast('Dados zerados') }} /></>
  }}</ToolPage>
}
