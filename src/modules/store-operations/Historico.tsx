import { ToolPage } from './ToolPage'
import { Card, Empty, Title } from '../ui-components/ui'
import { fmtDT, fmtDate } from '../ui-components/format'

const IC: Record<string, string> = { validade: '📅', estoque: '📦', ruptura: '🚨', pedido: '🧮', auditoria: '📸', acao: '🏷️', troca: '🔁', entrega: '🚚', modelo: '🧭' }
export function Historico() {
  return <ToolPage title="Auditoria / Histórico">{({ ops }) => {
    const pts = [...ops.audits].reverse().map(a => ({ x: a.at, y: a.score }))
    const W = 320, H = 120, P = 18; const xs = (i: number) => pts.length < 2 ? W / 2 : P + i * (W - 2 * P) / (pts.length - 1); const ys = (v: number) => H - P - v / 100 * (H - 2 * P)
    return <>
      <Title sub="Aderência (Loja Perfeita) ao longo do tempo">Evolução</Title>
      {pts.length === 0 ? <Empty>Sem auditorias para o gráfico.</Empty> : <Card className="mb-4"><svg viewBox={`0 0 ${W} ${H}`} className="w-full"><line x1={P} y1={ys(80)} x2={W - P} y2={ys(80)} stroke="#10B981" strokeDasharray="4 4" opacity=".5" /><text x={W - P} y={ys(80) - 3} fill="#10B981" fontSize="9" textAnchor="end">meta 80%</text>
        <polyline fill="none" stroke="#DC2626" strokeWidth="2.5" points={pts.map((p, i) => `${xs(i)},${ys(p.y)}`).join(' ')} />
        {pts.map((p, i) => <g key={i}><circle cx={xs(i)} cy={ys(p.y)} r="4" fill="#E6ECF5" /><text x={xs(i)} y={ys(p.y) - 8} fill="#E6ECF5" fontSize="9" textAnchor="middle">{p.y}%</text><text x={xs(i)} y={H - 3} fill="#94A3B8" fontSize="8" textAnchor="middle">{fmtDate(p.x).slice(0, 5)}</text></g>)}</svg></Card>}
      <Title>Linha do tempo</Title>
      {!ops.eventos.length && <Empty>Nenhum evento registrado ainda.</Empty>}
      <div className="border-l-2 border-silver/30 ml-3 space-y-3">{ops.eventos.slice(0, 120).map(e => <div key={e.id} className="pl-4 relative"><span className="absolute -left-[13px] top-0 bg-navy-deep">{IC[e.tipo] || '•'}</span><div className="text-sm">{e.txt}</div><div className="text-[11px] text-silver-muted">{fmtDT(e.at)}</div></div>)}</div></>
  }}</ToolPage>
}
