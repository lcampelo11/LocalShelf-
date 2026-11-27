import type { ReactNode } from 'react'
import { Shell } from '../ui-components/Shell'
import { useStore, opsOf } from '../persistence-sync/store'
import { Empty } from '../ui-components/ui'
import { getMix } from '../clients-mix/mix'
import type { Client, Company, Ops, Sku } from '../../types'

export function useCtx(): { cl?: Client; co?: Company; ops: Ops; skus: Sku[]; skuName: (id: string) => string } {
  const s = useStore(); const cl = s.clients.find(c => c.id === s.activeClientId); const co = s.companies.find(c => c.id === s.activeCompanyId)
  const skus = cl && co ? getMix(cl, co).filter(r => r.item.active).map(r => r.sku) : []
  const ops = cl ? opsOf(cl.id) : opsOf('x')
  return { cl, co, ops, skus, skuName: (id: string) => co?.skus.find(k => k.id === id)?.nome || '(SKU removido)' }
}
export function ToolPage({ title, children }: { title: string; children: (c: ReturnType<typeof useCtx> & { cl: Client }) => ReactNode }) {
  const c = useCtx()
  return <Shell title={title} guardiao>{!c.cl ? <Empty>Selecione uma loja primeiro.</Empty> : children({ ...c, cl: c.cl })}</Shell>
}
