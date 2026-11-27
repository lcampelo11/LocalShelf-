import { useState, useRef } from 'react'
import { useStore, update, useScreen, back } from '../persistence-sync/store'
import { Shell } from '../ui-components/Shell'
import { Btn, Card, Empty, Sheet, toast, PrioStar, Search, LogoBox } from '../ui-components/ui'
import { norm, digits } from '../ui-components/format'
import { getMix } from './mix'
import { readTable } from '../companies-catalog/guia'
import { askAI, hasAI, parseJSON } from '../guardiao-ai/ai'
import { compressImage } from '../persistence-sync/idb'
import type { MixItem } from '../../types'

const pickCol = (r: Record<string, unknown>, keys: string[]) => { for (const k of Object.keys(r)) if (keys.some(x => norm(k).includes(x))) return String(r[k] ?? '').trim(); return '' }

export function MixPlu({ embedded }: { embedded?: boolean }) {
  const sc = useScreen(); const s = useStore(); const cl = s.clients.find(c => c.id === (sc.arg || s.activeClientId)); const co = s.companies.find(c => c.id === s.activeCompanyId)
  const [q, setQ] = useState(''); const [queue, setQueue] = useState(false); const ref = useRef<HTMLInputElement>(null)
  if (!cl) return <Shell><Empty>Loja não encontrada.</Empty></Shell>
  const rows = getMix(cl, co)
  const save = (items: MixItem[], pluQueue = cl.pluQueue) => update(x => { x.clients = x.clients.map(c => c.id === cl.id ? { ...c, mix: { ...c.mix, [co!.id]: items }, pluQueue } : c) }, 'clients')
  const setItem = (skuId: string, p: Partial<MixItem>) => save(rows.map(r => r.sku.id === skuId ? { ...r.item, ...p } : r.item))
  const importFile = async (f: File) => {
    try {
      let table: { plu: string; ean: string; desc: string }[]
      if (/\.(xlsx|xls|csv|tsv|txt)$/i.test(f.name)) table = (await readTable(f)).map(r => ({ plu: digits(pickCol(r, ['plu', 'codigo interno', 'cod'])) || '', ean: digits(pickCol(r, ['ean', 'barras'])), desc: pickCol(r, ['descri', 'produto', 'nome', 'item']) })).filter(r => r.plu)
      else { if (!hasAI('ocr')) return toast('PDF/foto precisam de chave de IA (Admin). Use planilha ou digite o PLU manualmente.', 'warn')
        const { fileToDataUrl } = await import('../persistence-sync/idb'); const d = f.type.startsWith('image/') ? await compressImage(f, 2000, 0.85) : await fileToDataUrl(f)
        const r = await askAI('ocr', 'Extraia tabelas. Responda só JSON.', 'Retorne {"itens":[{"plu":"","ean":"","desc":""}]} com os códigos PLU da loja. Não invente; deixe "" se ausente.', [d], true); table = parseJSON<{ itens: { plu: string; ean: string; desc: string }[] }>(r.text).itens.filter(i => i.plu) }
      const items = rows.map(r => r.item); const unmatched: { code: string; desc: string }[] = []; let ok = 0
      for (const t of table) {
        const hit = rows.find(r => (t.ean && r.sku.ean === t.ean) || (t.desc && norm(r.sku.nome) === norm(t.desc)))
        if (hit) { const i = items.findIndex(m => m.skuId === hit.sku.id); items[i] = { ...items[i], plu: t.plu, active: true }; ok++ } else unmatched.push({ code: t.plu, desc: t.desc || t.ean })
      }
      save(items, [...cl.pluQueue, ...unmatched]); toast(`${ok} PLUs vinculados · ${unmatched.length} para confirmar`); if (unmatched.length) setQueue(true)
    } catch (e) { toast('Falha ao ler o arquivo: ' + (e as Error).message, 'err') }
  }
  const list = rows.filter(r => !q || norm(r.sku.nome + r.sku.ean + r.item.plu).includes(norm(q)))
  const body = <>
    {!co ? <Empty>Escolha uma empresa ativa para montar o mix.</Empty> : <>
      <Card className="mb-3"><div className="text-xs text-silver-muted mb-2">Mix herdado do catálogo de <b>{co.fantasia}</b> ({rows.length} SKUs). Marque o que a loja trabalha e informe o PLU — manual ou por arquivo.</div>
        <div className="flex gap-2 flex-wrap"><Btn small kind="ghost" onClick={() => ref.current?.click()}>📎 Cruzar PLU por arquivo</Btn><Btn small kind="ghost" onClick={() => save(rows.map(r => ({ ...r.item, active: true })))}>Marcar todos</Btn><Btn small kind="ghost" onClick={() => save(rows.map(r => ({ ...r.item, active: false })))}>Desmarcar</Btn>{cl.pluQueue.length > 0 && <Btn small onClick={() => setQueue(true)}>Fila ({cl.pluQueue.length})</Btn>}</div>
        <input ref={ref} type="file" hidden accept=".xlsx,.xls,.csv,.tsv,.pdf,image/*" onChange={e => { const f = e.target.files?.[0]; if (f) importFile(f); e.target.value = '' }} /></Card>
      <Search value={q} onChange={setQ} />
      {!rows.length && <Empty>O catálogo está vazio. Adicione SKUs na empresa.</Empty>}
      <div className="space-y-2">{list.map(r => <Card key={r.sku.id} className={r.item.active ? '' : 'opacity-60'}><div className="flex items-center gap-2"><input type="checkbox" checked={r.item.active} onChange={e => setItem(r.sku.id, { active: e.target.checked })} /><LogoBox src={r.sku.thumb} name={r.sku.nome} size={34} /><div className="flex-1 min-w-0 text-sm leading-tight"><PrioStar on={r.sku.priority} /> {r.sku.nome}<div className="mono text-[11px] text-silver-muted">{r.sku.ean}</div></div><input className="!w-24 mono text-center" placeholder="PLU" inputMode="numeric" value={r.item.plu} onChange={e => setItem(r.sku.id, { plu: e.target.value.replace(/\D/g, '') })} /></div></Card>)}</div></>}
    <Sheet open={queue} onClose={() => setQueue(false)} title="Fila de confirmação de PLU">
      {!cl.pluQueue.length && <Empty>Fila vazia.</Empty>}
      {cl.pluQueue.map((p, i) => <div key={i} className="border-t border-silver/20 py-2"><div className="text-sm"><span className="mono">{p.code}</span> — {p.desc || 'sem descrição'}</div>
        <div className="flex gap-2 mt-1"><select defaultValue="" onChange={e => { if (!e.target.value) return; save(rows.map(r => r.sku.id === e.target.value ? { ...r.item, plu: p.code, active: true } : r.item), cl.pluQueue.filter((_, j) => j !== i)) }}><option value="">Vincular a…</option>{rows.map(r => <option key={r.sku.id} value={r.sku.id}>{r.sku.nome}</option>)}</select><Btn small kind="ghost" onClick={() => save(rows.map(r => r.item), cl.pluQueue.filter((_, j) => j !== i))}>Descartar</Btn></div></div>)}</Sheet>
  </>
  if (embedded) return body
  return <Shell showBrands={false} title={'Mix e PLU · ' + cl.nome}>{body}<div className="mt-4"><Btn onClick={() => { update(x => { x.activeClientId = cl.id }); import('../persistence-sync/store').then(m => m.replace('hub')) }}>Concluir e abrir loja</Btn></div></Shell>
}
