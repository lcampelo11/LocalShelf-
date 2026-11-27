import type { Client, Company, Sku, MixItem } from '../../types'
export interface MixRow { sku: Sku; item: MixItem }
export function getMix(cl: Client, co?: Company): MixRow[] {
  if (!co) return []
  const saved = cl.mix[co.id] || []
  return co.skus.filter(s => s.active).map(sku => ({ sku, item: saved.find(m => m.skuId === sku.id) || { skuId: sku.id, active: true, plu: '' } }))
}
export const activeSkus = (cl: Client, co?: Company) => getMix(cl, co).filter(r => r.item.active).map(r => r.sku)
