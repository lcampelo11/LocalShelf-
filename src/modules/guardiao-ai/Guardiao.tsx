import { useState, useRef, useEffect } from 'react'
import { useStore, update, uid, nowIso, opsOf } from '../persistence-sync/store'
import { Btn, Sheet } from '../ui-components/ui'
import { askAI, hasAI } from './ai'
import { validadeNivel, sugestaoPedido, stockUnits } from '../store-operations/calc'
import { getMix } from '../clients-mix/mix'
import { falar } from '../ui-components/sound'
import { norm } from '../ui-components/format'

interface Msg { id: string; role: 'u' | 'g'; txt: string; q?: string; fb?: 'ok' | 'no' }
/** Respostas locais, sem IA, a partir dos dados reais da loja (nunca inventa). */
function local(q: string, s: ReturnType<typeof useStore>): string | null {
  const cl = s.clients.find(c => c.id === s.activeClientId); const co = s.companies.find(c => c.id === s.activeCompanyId); if (!cl || !co) return 'Abra uma loja para eu consultar os dados dela.'
  const o = opsOf(cl.id); const n = norm(q); const nm = (id: string) => co.skus.find(k => k.id === id)?.nome || id
  if (/venc|valid|fefo/.test(n)) { const l = o.lots.filter(x => !x.closed).sort((a, b) => a.venc.localeCompare(b.venc)).slice(0, 5); return l.length ? 'Próximos a vencer:\n' + l.map(x => `• ${nm(x.skuId)} — ${validadeNivel(x.venc).label} (${x.qtd} un)`).join('\n') : 'Nenhum lote em controle nesta loja.' }
  if (/ruptur|falta/.test(n)) { const r = o.rupturas.filter(x => !x.resolvedAt); return r.length ? 'Rupturas abertas:\n' + r.map(x => `• ${nm(x.skuId)} (${x.tipo})`).join('\n') : 'Sem rupturas abertas.' }
  if (/pedid|comprar|repor/.test(n)) { const skus = getMix(cl, co).filter(r => r.item.active).map(r => r.sku); const p = sugestaoPedido(cl, o, skus, s.settings.cobertura).filter(r => r.faltaUn > 0).slice(0, 6); return p.length ? 'Sugestão de pedido:\n' + p.map(r => `• ${r.sku.nome}: ${r.caixas != null ? r.caixas + ' cx' : r.faltaUn + ' un'}`).join('\n') : 'Sem sugestão agora (faltam contagens para calcular giro, ou o estoque cobre o período).' }
  if (/estoque/.test(n)) { const skus = getMix(cl, co).filter(r => r.item.active).map(r => r.sku); const low = skus.map(k => ({ k, u: stockUnits(o, k.id).units })).sort((a, b) => a.u - b.u).slice(0, 5); return 'Menores estoques:\n' + low.map(x => `• ${x.k.nome}: ${x.u} un`).join('\n') }
  if (/auditor|aderenc|perfeita/.test(n)) { const a = o.audits[0]; return a ? `Última auditoria: ${a.score}% de aderência, ${a.ausentes.length} ausentes.` : 'Ainda não há auditoria.' }
  return null
}
export function Guardiao({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = useStore(); const [msgs, setMsgs] = useState<Msg[]>([{ id: 'h', role: 'g', txt: 'Sou o Guardião. Pergunte sobre validade, ruptura, estoque, pedido ou auditoria desta loja. Respondo com os dados reais; se não souber, digo que não sei.' }]); const [q, setQ] = useState(''); const [busy, setBusy] = useState(false); const end = useRef<HTMLDivElement>(null)
  useEffect(() => { end.current?.scrollIntoView() }, [msgs])
  async function send() {
    const text = q.trim(); if (!text) return; setQ(''); const um: Msg = { id: uid(), role: 'u', txt: text }; setMsgs(m => [...m, um]); setBusy(true)
    let ans = local(text, s)
    if (!ans) {
      if (hasAI('guardiao')) { try {
        const cl = s.clients.find(c => c.id === s.activeClientId), co = s.companies.find(c => c.id === s.activeCompanyId); const o = cl ? opsOf(cl.id) : null
        const ctx = JSON.stringify({ loja: cl?.nome, empresa: co?.fantasia, uf: s.uf, lotesAbertos: o?.lots.filter(l => !l.closed).length, rupturasAbertas: o?.rupturas.filter(r => !r.resolvedAt).length, ultimaAuditoria: o?.audits[0]?.score, regrasPublicadas: s.rules.filter(r => r.status === 'publicada').map(r => r.txt) })
        ans = (await askAI('guardiao', 'Você é o Guardião, assistente de promotor de vendas em lojas. Responda em PT-BR, curto, prático. Use SÓ os dados do contexto; se não souber, diga que não sabe. Nunca invente números.', `Contexto: ${ctx}\n\nPergunta: ${text}`)).text } catch (e) { ans = 'Não consegui consultar a IA: ' + (e as Error).message } }
      else ans = 'Não tenho dado local para isso e não há IA configurada (Admin → Cofre Multi-API). Tente: “o que vence?”, “rupturas”, “pedido”, “estoque”, “auditoria”.' }
    const gm: Msg = { id: uid(), role: 'g', txt: ans, q: text }; setMsgs(m => [...m, gm]); setBusy(false); falar(ans.split('\n')[0])
  }
  const fb = (m: Msg, ok: boolean) => { setMsgs(x => x.map(y => y.id === m.id ? { ...y, fb: ok ? 'ok' : 'no' } : y)); update(st => { st.feedback = [{ id: uid(), at: nowIso(), q: m.q || '', a: m.txt, ok }, ...st.feedback].slice(0, 300) }, 'feedback') }
  return <Sheet open={open} onClose={onClose} title="Guardião">
    <div className="max-h-[55vh] overflow-y-auto space-y-2 mb-3">{msgs.map(m => <div key={m.id} className={m.role === 'u' ? 'text-right' : ''}><div className={`inline-block max-w-[90%] rounded-2xl px-3 py-2 text-sm whitespace-pre-wrap text-left ${m.role === 'u' ? 'bg-crimson text-white' : 'bg-surface-high border border-silver/30'}`}>{m.txt}</div>
      {m.role === 'g' && m.q && <div className="mt-1 text-xs">{m.fb ? <span className="text-silver-muted">{m.fb === 'ok' ? 'obrigado 👍' : 'anotado 👎 — vai para a fila de treino'}</span> : <><button className="px-2" onClick={() => fb(m, true)}>👍</button><button className="px-2" onClick={() => fb(m, false)}>👎</button></>}</div>}</div>)}{busy && <div className="text-sm text-silver-muted">Pensando…</div>}<div ref={end} /></div>
    <div className="flex gap-2"><input value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => e.key === 'Enter' && send()} placeholder="Pergunte ao Guardião…" /><Btn onClick={send} disabled={busy}>Enviar</Btn></div></Sheet>
}
