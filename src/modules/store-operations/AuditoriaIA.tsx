import { useState, useRef, useEffect } from 'react'
import { updateOps, uid, logEvento } from '../persistence-sync/store'
import { Btn, Card, Pill, Empty, toast, PrioStar } from '../ui-components/ui'
import { ToolPage } from './ToolPage'
import { compressImage, idbPut, idbGet } from '../persistence-sync/idb'
import { askAI, hasAI, parseJSON } from '../guardiao-ai/ai'
import { fireWebhook } from '../admin/webhooks'
import { fmtDT } from '../ui-components/format'
import type { Audit, Sku } from '../../types'

export const scoreOf = (skus: Sku[], presentes: string[]) => { const w = (k: Sku) => (k.priority ? 2 : 1); const tot = skus.reduce((a, k) => a + w(k), 0); return tot ? Math.round(skus.filter(k => presentes.includes(k.id)).reduce((a, k) => a + w(k), 0) / tot * 100) : 0 }
function Thumbs({ keys }: { keys: string[] }) { const [u, setU] = useState<string[]>([]); useEffect(() => { Promise.all(keys.map(k => idbGet(k))).then(r => setU(r.filter(Boolean) as string[])) }, [keys.join()]); return <div className="flex gap-1 overflow-x-auto">{u.map((s, i) => <img key={i} src={s} className="w-16 h-16 object-cover rounded-lg" />)}</div> }

export function AuditoriaIA() {
  const [photos, setPhotos] = useState<string[]>([]); const [busy, setBusy] = useState(false); const [manual, setManual] = useState<string[] | null>(null); const ref = useRef<HTMLInputElement>(null)
  return <ToolPage title="Auditoria por Imagem IA">{({ cl, ops, skus }) => {
    const ia = hasAI('ocr'); const last = ops.audits[0]
    async function save(a: Omit<Audit, 'id' | 'photos'>, ps: string[]) {
      const id = uid(); const keys: string[] = []; for (let i = 0; i < ps.length; i++) { const k = `a:${cl.id}:${id}:${i}`; await idbPut(k, ps[i]); keys.push(k) }
      updateOps(cl.id, o => { o.audits = [{ id, photos: keys, ...a }, ...o.audits] }); logEvento(cl.id, 'auditoria', `Auditoria ${a.modo.toUpperCase()}: aderência ${a.score}%`); fireWebhook('auditoria_finalizada', { loja: cl.nome, score: a.score, modo: a.modo }); setPhotos([]); setManual(null); toast(`Aderência: ${a.score}%`)
    }
    async function analisar() {
      setBusy(true)
      try {
        const lista = skus.map((k, i) => `${i}|${k.nome}|${k.ean}${k.priority ? '|PRIORITÁRIO' : ''}`).join('\n')
        const r = await askAI('ocr', 'Você audita exposição de produtos em gôndolas a partir de fotos. Seja conservador: só marque presente o que você enxerga com clareza. Responda só JSON.', `Fotos da gôndola. Lista de produtos esperados (índice|nome|ean):\n${lista}\n\nRetorne {"presentes":[índices],"ausentes":[índices],"falhas":["texto curto: ex. produto prioritário sem frente, preço faltando, produto em lugar errado"]}. Se não der para avaliar um item, deixe fora das duas listas.`, photos, true)
        const j = parseJSON<{ presentes: number[]; ausentes: number[]; falhas: string[] }>(r.text); const ids = (a: number[]) => (a || []).map(i => skus[i]?.id).filter(Boolean) as string[]
        const pres = ids(j.presentes); const aus = ids(j.ausentes)
        await save({ at: new Date().toISOString(), presentes: pres, ausentes: aus, falhas: j.falhas || [], score: scoreOf(skus, pres), modo: 'ia', modelo: r.model }, photos)
      } catch (e) { toast((e as Error).message, 'err') }
      setBusy(false)
    }
    const nm = (id: string) => skus.find(k => k.id === id)?.nome || '(removido)'; const META = 80
    const principal = () => { if (!photos.length) ref.current?.click(); else if (ia) analisar(); else setManual([]) }
    return <>
      <Card className="mb-3"><div className="text-xs font-extrabold uppercase tracking-wider text-silver mb-3">Auditoria visual de gôndola (IA)</div>
        <div className="rounded-2xl border border-silver/40 bg-navy-deep p-3 mb-3">
          {!last ? <div className="text-sm text-silver-muted text-center py-5">Sem leitura ainda. Capture até 5 fotos da gôndola.</div> :
            <div className="grid grid-cols-2 gap-2">{last.presentes.slice(0, 3).map(id => <div key={id} className="rounded-xl border border-ok bg-ok/10 p-2 min-h-[64px]"><div className="text-ok text-sm font-bold leading-tight">{nm(id)}</div><div className="text-ok text-xs mt-1">[OK]</div></div>)}
              {last.ausentes.slice(0, 3).map(id => <div key={id} className="rounded-xl border border-crit bg-crit/10 p-2 min-h-[64px]"><div className="text-crit text-[11px] font-extrabold">BURACO NA GÔNDOLA</div><div className="text-sm font-bold leading-tight mt-0.5">{nm(id)} (Ruptura)</div></div>)}</div>}</div>
        {photos.length > 0 && <div className="flex gap-2 flex-wrap mb-3">{photos.map((p, i) => <div key={i} className="relative"><img src={p} className="w-16 h-16 object-cover rounded-lg" /><button className="absolute -top-1 -right-1 bg-crit rounded-full w-5 h-5 text-xs" onClick={() => setPhotos(photos.filter((_, j) => j !== i))}>×</button></div>)}</div>}
        <input ref={ref} type="file" accept="image/*" capture="environment" multiple hidden onChange={async e => { const fs = Array.from(e.target.files || []).slice(0, 5 - photos.length); const out: string[] = []; for (const f of fs) { try { out.push(await compressImage(f, 1600, 0.8)) } catch { toast('Foto inválida', 'err') } } setPhotos(p => [...p, ...out].slice(0, 5)); e.target.value = '' }} />
        <Btn className="w-full" disabled={busy || (photos.length > 0 && ia && !skus.length)} onClick={principal}>{busy ? 'Analisando…' : !photos.length ? '📷 Capturar / Analisar Foto Agora' : ia ? `🤖 Analisar ${photos.length} foto(s) com IA` : 'Seguir para checklist manual'}</Btn>
        <div className="flex gap-2 mt-2 items-center">{photos.length > 0 && photos.length < 5 && <Btn small kind="ghost" onClick={() => ref.current?.click()}>+ foto ({photos.length}/5)</Btn>}<Btn small kind="ghost" disabled={!skus.length} onClick={() => setManual([])}>Checklist manual</Btn><span className="text-[11px] text-silver-muted ml-auto">{ia ? 'IA configurada' : 'sem IA: manual'}</span></div></Card>
      {manual && <Card className="mb-3"><div className="font-semibold mb-2">Marque o que está na gôndola</div>{skus.map(k => <label key={k.id} className="flex items-center gap-2 py-1.5 border-t border-silver/15 text-sm"><input type="checkbox" checked={manual.includes(k.id)} onChange={e => setManual(e.target.checked ? [...manual, k.id] : manual.filter(x => x !== k.id))} /><PrioStar on={k.priority} /> {k.nome}</label>)}
        <div className="mt-3 flex items-center gap-3"><Btn onClick={() => save({ at: new Date().toISOString(), presentes: manual, ausentes: skus.filter(k => !manual.includes(k.id)).map(k => k.id), falhas: [], score: scoreOf(skus, manual), modo: 'manual' }, photos)}>Finalizar auditoria</Btn><span className="mono">{scoreOf(skus, manual)}%</span></div></Card>}
      <Card className="mb-2"><div className="text-xs text-silver-muted">Aderência (Loja Perfeita)</div><div className="font-display font-extrabold text-xl mt-1">{last ? `${last.score}% (Meta: ${META}% — ${last.score >= META ? 'Atingida' : 'Abaixo'})` : '—'}</div>{last && <div className="text-[11px] text-silver-muted mt-1">{fmtDT(last.at)} · {last.modo === 'ia' ? last.modelo : 'manual'}</div>}{last && last.photos.length > 0 && <div className="mt-2"><Thumbs keys={last.photos} /></div>}</Card>
      <Card className="mb-2"><div className="text-xs text-silver-muted">Rupturas visuais detectadas</div><div className="font-bold text-lg mt-1">{last ? `${last.ausentes.length} SKU(s)` : '—'}</div>{last && last.ausentes.length > 0 && <div className="text-xs text-silver-muted mt-1">{last.ausentes.slice(0, 4).map(nm).join(' · ')} → alimentam o Controle de Rupturas.</div>}</Card>
      <Card><div className="text-xs text-silver-muted">Falhas de exposição</div>{!last ? <div className="font-bold text-lg mt-1">—</div> : last.falhas.length ? <ul className="text-sm mt-1 list-disc pl-5">{last.falhas.map((f, i) => <li key={i}>{f}</li>)}</ul> : <div className="font-bold text-lg mt-1">Nenhuma apontada</div>}</Card></>
  }}</ToolPage>
}
