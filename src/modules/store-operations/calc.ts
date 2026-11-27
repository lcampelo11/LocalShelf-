import type { Ops, Sku, Acao, Client, Company } from '../../types'
import { todayStr, daysUntil } from '../ui-components/format'
import { getState } from '../persistence-sync/store'

export const stockUnits = (o: Ops, skuId: string): { units: number; at?: string } => {
  const cs = o.counts.filter(c => c.skuId === skuId).sort((a, b) => a.at.localeCompare(b.at))
  const lastIdx = cs.map(c => c.kind).lastIndexOf('contagem')
  if (lastIdx < 0) return { units: cs.reduce((a, c) => a + c.units, 0), at: cs[0]?.at }
  const base = cs[lastIdx]; const after = cs.slice(lastIdx + 1).filter(c => c.kind === 'entrega')
  return { units: base.units + after.reduce((a, c) => a + c.units, 0), at: base.at }
}
/** Giro real (un/dia): consumo entre contagens consecutivas = anterior + entregas − atual. */
export function giroDia(o: Ops, skuId: string): number | null {
  const cs = o.counts.filter(c => c.skuId === skuId).sort((a, b) => a.at.localeCompare(b.at)); const cnt = cs.filter(c => c.kind === 'contagem')
  let cons = 0, dias = 0
  for (let i = 1; i < cnt.length; i++) {
    const a = cnt[i - 1], b = cnt[i]; const d = (new Date(b.at).getTime() - new Date(a.at).getTime()) / 864e5; if (d < 0.5) continue
    const ent = cs.filter(c => c.kind === 'entrega' && c.at > a.at && c.at <= b.at).reduce((x, c) => x + c.units, 0)
    const c = a.units + ent - b.units; if (c < 0) continue; cons += c; dias += d
  }
  return dias > 0 ? cons / dias : null
}
export const acaoStatus = (a: Acao): 'Ativa Hoje' | 'Programada' | 'Encerrada' => { const t = todayStr(); return t < a.ini ? 'Programada' : t > a.fim ? 'Encerrada' : 'Ativa Hoje' }
export const boostFor = (o: Ops, skuId: string) => o.acoes.filter(a => acaoStatus(a) === 'Ativa Hoje' && (!a.skuIds.length || a.skuIds.includes(skuId))).reduce((x, a) => Math.max(x, a.boost), 0)
export function emTransito(cl: Client, skuId: string, sku: Sku): number {
  const days = getState().route.days; let u = 0
  for (const items of Object.values(days)) for (const it of items) if (it.clientId === cl.id && it.status === 'rota') for (const x of it.items) if (x.skuId === skuId) u += x.caixas * (sku.qtdCx || 1)
  return u
}
export interface PedidoRow { sku: Sku; estoque: number; giro: number | null; transito: number; boost: number; alvo: number; faltaUn: number; caixas: number | null; totalUn: number; semGiro: boolean; ruptura: boolean }
export function sugestaoPedido(cl: Client, o: Ops, skus: Sku[], cobertura: number): PedidoRow[] {
  return skus.map(sku => {
    const estoque = stockUnits(o, sku.id).units, giro = giroDia(o, sku.id), transito = emTransito(cl, sku.id, sku), boost = boostFor(o, sku.id)
    const margem = sku.priority ? 1.2 : 1; const alvo = giro == null ? 0 : giro * cobertura * (1 + boost / 100) * margem
    const falta = Math.max(0, Math.ceil(alvo - estoque - transito)); const caixas = sku.qtdCx ? Math.ceil(falta / sku.qtdCx) : null
    const ruptura = o.rupturas.some(r => r.skuId === sku.id && !r.resolvedAt)
    return { sku, estoque, giro, transito, boost, alvo, faltaUn: falta, caixas, totalUn: caixas != null && sku.qtdCx ? caixas * sku.qtdCx : falta, semGiro: giro == null, ruptura }
  }).sort((a, b) => Number(b.sku.priority) - Number(a.sku.priority) || Number(b.ruptura) - Number(a.ruptura) || b.faltaUn - a.faltaUn)
}
export type VTone = 'ok' | 'warn' | 'crit'
export function validadeNivel(venc: string): { dias: number; tone: VTone; label: string; pulse: boolean } {
  const [a, b, c, d] = getState().settings.alertDays; const dias = daysUntil(venc)
  if (dias <= 0) return { dias, tone: 'crit', label: dias === 0 ? 'vence hoje' : `vencido há ${-dias}d`, pulse: true }
  if (dias <= d) return { dias, tone: 'crit', label: `${dias}d · crítico`, pulse: true }
  if (dias <= c) return { dias, tone: 'crit', label: `${dias}d`, pulse: false }
  if (dias <= b) return { dias, tone: 'warn', label: `${dias}d`, pulse: false }
  if (dias <= a) return { dias, tone: 'warn', label: `${dias}d`, pulse: false }
  return { dias, tone: 'ok', label: `${dias}d`, pulse: false }
}
export const activeCoSkus = (co?: Company) => (co?.skus || []).filter(s => s.active)
