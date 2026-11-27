import { useState } from 'react'
import { updateOps, uid, logEvento, go } from '../persistence-sync/store'
import { Btn, Card, Field, Pill, Sheet, Empty, toast, Seg, Title } from '../ui-components/ui'
import { ToolPage } from './ToolPage'
import { acaoStatus } from './calc'
import { waLink, fmtDate, todayStr } from '../ui-components/format'
import type { Acao } from '../../types'

export function Dados() {
  const [ed, setEd] = useState<Acao | null>(null)
  return <ToolPage title="Dados da Loja">{({ cl, ops, skus }) => <>
    <Card className="mb-3"><div className="flex flex-wrap gap-1 mb-2"><Pill>{cl.perfil}</Pill>{cl.checkouts && <Pill>{cl.checkouts} checkouts</Pill>}{cl.freq.length > 0 && <Pill>{['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((d, i) => cl.freq.includes(i) ? d : '·').join(' ')}</Pill>}</div>
      <div className="text-sm"><b>Frente:</b> {cl.endComercial || '—'}</div><div className="text-sm"><b>Docas:</b> {cl.endDocas || '—'}</div><div className="text-xs text-silver-muted mono mt-1">{cl.cnpj}</div>
      <div className="text-sm mt-2">Mix: <b>{skus.length}</b> SKUs ativos · PLUs: <b>{skus.filter(k => (cl.mix[Object.keys(cl.mix)[0]] || []).find(m => m.skuId === k.id)?.plu).length}</b></div></Card>
    <Title>Contatos</Title>
    {!cl.contatos.length && <Empty>Sem contatos (opcional).</Empty>}
    {cl.contatos.map(k => <Card key={k.id} className="mb-2"><div className="flex items-center gap-2"><div className="flex-1"><div className="font-semibold text-sm">{k.nome || '—'}</div><div className="text-xs text-silver-muted">{k.cargo} · <span className="mono">{k.tel}</span></div></div>{k.whats && k.tel && <a href={waLink(k.tel)} target="_blank" rel="noreferrer" className="pill !border-ok !text-ok">WhatsApp</a>}</div></Card>)}
    <div className="flex items-center justify-between mt-4 mb-2"><Title>Agenda de Ações</Title><Btn small onClick={() => setEd({ id: uid(), tipo: 'Encarte', nome: '', ini: todayStr(), fim: todayStr(), boost: 30, skuIds: [] })}>+ ação</Btn></div>
    {!ops.acoes.length && <Empty>Sem ações (encartes, sazonais, rebaixas, pontos extras). Ações ativas aumentam a Sugestão de Pedido.</Empty>}
    {ops.acoes.map(a => { const st = acaoStatus(a); return <Card key={a.id} className="mb-2" onClick={() => setEd(a)}><div className="flex items-center gap-2"><div className="flex-1"><div className="font-semibold text-sm">{a.tipo}: {a.nome || '(sem nome)'}</div><div className="text-xs text-silver-muted">{fmtDate(a.ini)} → {fmtDate(a.fim)} · +{a.boost}% · {a.skuIds.length ? a.skuIds.length + ' SKUs' : 'todos os SKUs'}</div></div><Pill tone={st === 'Ativa Hoje' ? 'ok' : st === 'Programada' ? 'warn' : 'silver'}>{st}</Pill></div></Card> })}
    <Sheet open={!!ed} onClose={() => setEd(null)} title="Ação da loja">{ed && <>
      <Field label="Tipo"><Seg value={ed.tipo} onChange={v => setEd({ ...ed, tipo: v })} options={(['Encarte', 'Sazonal', 'Rebaixa', 'Ponto Extra'] as const).map(v => ({ v, l: v }))} /></Field>
      <Field label="Nome"><input value={ed.nome} onChange={e => setEd({ ...ed, nome: e.target.value })} /></Field>
      <div className="grid grid-cols-2 gap-2"><Field label="Início"><input type="date" value={ed.ini} onChange={e => setEd({ ...ed, ini: e.target.value })} /></Field><Field label="Fim"><input type="date" value={ed.fim} onChange={e => setEd({ ...ed, fim: e.target.value })} /></Field></div>
      <Field label="Aumento esperado de volume (%)" hint="Entra no cálculo da Sugestão de Pedido enquanto a ação estiver ativa."><input inputMode="numeric" value={ed.boost} onChange={e => setEd({ ...ed, boost: Math.max(0, +e.target.value.replace(/\D/g, '')) })} /></Field>
      <Field label="SKUs afetados (vazio = todos)"><div className="max-h-40 overflow-y-auto space-y-1">{skus.map(k => <label key={k.id} className="flex gap-2 items-center text-sm"><input type="checkbox" checked={ed.skuIds.includes(k.id)} onChange={e => setEd({ ...ed, skuIds: e.target.checked ? [...ed.skuIds, k.id] : ed.skuIds.filter(x => x !== k.id) })} />{k.nome}</label>)}</div></Field>
      <div className="flex gap-2"><Btn disabled={ed.fim < ed.ini} onClick={() => { updateOps(cl.id, o => { o.acoes = o.acoes.some(x => x.id === ed.id) ? o.acoes.map(x => x.id === ed.id ? ed : x) : [...o.acoes, ed] }); logEvento(cl.id, 'acao', `${ed.tipo}: ${ed.nome}`); setEd(null); toast('Ação salva') }}>Salvar</Btn>
        {ops.acoes.some(x => x.id === ed.id) && <Btn kind="danger" onClick={() => { updateOps(cl.id, o => { o.acoes = o.acoes.filter(x => x.id !== ed.id) }); setEd(null) }}>Excluir</Btn>}</div></>}</Sheet>
    <div className="mt-4"><Btn kind="ghost" onClick={() => go('client-edit', cl.id)}>Editar cadastro da loja</Btn></div></>}</ToolPage>
}
