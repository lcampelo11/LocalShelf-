import { useEffect } from 'react'
import { go, back, useStore, opsOf } from '../persistence-sync/store'
import { Shell } from '../ui-components/Shell'
import { Empty } from '../ui-components/ui'
import { alertaValidade } from '../ui-components/sound'
import { validadeNivel, acaoStatus } from './calc'
import { getMix } from '../clients-mix/mix'
import { t } from '../auth-setup/i18n'

// Ordem e nomes: documentação (11 barras). Cores/tarjas: referência visual dos mockups.
const BARS: { id: string; n: string; sub: string; c: string }[] = [
  { id: 'dados', n: 'Dados da Loja', sub: 'Perfil, contatos, mix e agenda de ações', c: '#C8D2E3' },
  { id: 'validade', n: 'Controle de Validade', sub: 'FEFO · alertas', c: '#EF4444' },
  { id: 'estoque', n: 'Controle de Estoque', sub: 'Contagem do depósito e giro real', c: '#60A5FA' },
  { id: 'rupturas', n: 'Controle de Rupturas', sub: 'Ruptura total × virtual (gôndola)', c: '#DC2626' },
  { id: 'pedido', n: 'Sugestão de Pedido', sub: 'Giro real × caixa fechada (Qtd/Cx)', c: '#10B981' },
  { id: 'auditoria-ia', n: 'Auditoria por Imagem IA', sub: 'Fotos, aderência e ruptura visual', c: '#A78BFA' },
  { id: 'historico', n: 'Auditoria / Histórico', sub: 'Linha do tempo e evolução da aderência', c: '#818CF8' },
  { id: 'modelo', n: 'Modelo Operacional', sub: 'Realidade da loja × guia ideal', c: '#2DD4BF' },
  { id: 'trocas', n: 'Histórico de Trocas', sub: 'Avarias, vencidos e giro', c: '#22D3EE' },
  { id: 'relatorios', n: 'Relatórios', sub: 'Extrato por período · PDF e Excel', c: '#34D399' },
  { id: 'config-cliente', n: 'Configurações do Cliente', sub: 'Cadastro, endereços, mix e PLU', c: '#B91C1C' }]
const alertedFor = new Set<string>()

export function Hub() {
  const s = useStore(); const cl = s.clients.find(c => c.id === s.activeClientId); const co = s.companies.find(c => c.id === s.activeCompanyId)
  const ops = cl ? opsOf(cl.id) : null
  const crit = ops ? ops.lots.filter(l => !l.closed && validadeNivel(l.venc).tone === 'crit').length : 0
  useEffect(() => { if (cl && crit && !alertedFor.has(cl.id)) { alertedFor.add(cl.id); alertaValidade('crit') } }, [cl?.id, crit])
  if (!cl || !ops) return <Shell><Empty>Selecione uma loja na lista de clientes.</Empty></Shell>
  const rupt = ops.rupturas.filter(r => !r.resolvedAt).length; const acoes = ops.acoes.filter(a => acaoStatus(a) === 'Ativa Hoje').length
  const mix = getMix(cl, co).filter(r => r.item.active).length
  const badge: Record<string, string | null> = { dados: acoes ? acoes + ' ação' : null, validade: crit ? String(crit) : null, rupturas: rupt ? String(rupt) : null, estoque: mix + ' SKUs', trocas: ops.trocas.length ? String(ops.trocas.length) : null, 'auditoria-ia': ops.audits[0] ? Math.round(ops.audits[0].score) + '%' : null }
  return <Shell guardiao>
    <div className="space-y-1.5">{BARS.map((b, i) => <div key={b.id} onClick={() => go(b.id)} className="relative flex items-center gap-3 rounded-xl bg-surface metal pl-4 pr-2.5 py-[3px] cursor-pointer active:scale-[.99]">
      <span className="absolute left-0 top-2 bottom-2 w-1.5 rounded-r-full" style={{ background: b.c }} />
      <div className="flex-1 min-w-0"><div className="font-bold text-[15px] text-silver-bright leading-[18px]"><span className="mono text-silver-muted text-xs mr-1.5">{String(i + 1).padStart(2, '0')}.</span>{b.n}{badge[b.id] && <span className={`ml-1.5 mono text-xs ${b.id === 'validade' || b.id === 'rupturas' ? 'text-crit' : 'text-silver'}`}>[{badge[b.id]}]</span>}</div>
        <div className="text-[10px] leading-3 text-silver-muted">{b.id === 'validade' ? 'FEFO · alertas ' + s.settings.alertDays.join(' / ') + ' dias' : b.sub}</div></div>
      <span className="text-silver text-lg">›</span></div>)}</div>
    <button onClick={() => go('roteiro')} aria-label="Meu Roteiro" className="flex items-center gap-3 mt-1 text-left"><img src="./logo-meu-roteiro.png" alt="Meu Roteiro" className="h-16 w-auto shrink-0" /><span className="text-xs text-silver-muted leading-4">Acompanhe as<br />entregas do dia ›</span></button>
    <div className="h-14" />
    <div className="fixed bottom-0 left-0 right-0 z-30 no-print pointer-events-none"><div className="max-w-[480px] mx-auto relative h-16 bg-navy-deep border-t border-silver/20"><button onClick={back} className="pointer-events-auto absolute left-3 bottom-4 text-silver-bright font-semibold px-3 py-2">← {t('back')}</button></div></div>
  </Shell>
}
export { BARS }
