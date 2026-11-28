import { useState, useRef } from 'react'
import { useStore, update, go, back, replace, uid, useScreen } from '../persistence-sync/store'
import { Shell } from '../ui-components/Shell'
import { Btn, Card, Field, Title, Pill, LogoBox, ImagePick, Empty, Sheet, toast, PrioStar, Search, Confirm } from '../ui-components/ui'
import { fmtCnpj, validCnpj, norm } from '../ui-components/format'
import { libFind, libFindCnpj, libLogo } from './biblioteca'
import { buscarCatalogoWeb, consultarCnpj, logoProvisoria, logoDeUrl, type SearchReport } from './catalogSearch'
import { parseGuia, cruzar, rowToSku, type GuiaRow, type Diverg } from './guia'
import type { Company, Sku } from '../../types'

const blank = (): Company => ({ id: uid(), razao: '', fantasia: '', cnpj: '', endereco: '', segmento: '', url: '', extras: ['', '', '', ''], skus: [] })

export function Companies() {
  const s = useStore()
  return <Shell showBrands={false} title="Empresas">
    {!s.companies.length && <Empty>Nenhuma empresa ainda. Cadastre a primeira (indústria/fabricante) ou peça ao Admin para publicar uma empresa-base.</Empty>}
    <div className="space-y-2 mb-4">{s.companies.map(c => <Card key={c.id} className={c.id === s.activeCompanyId ? 'ring-2 ring-crimson' : ''}>
      <div className="flex items-center gap-3"><LogoBox src={c.logo} name={c.fantasia} size={46} /><div className="flex-1 min-w-0"><div className="font-semibold truncate">{c.fantasia || c.razao}</div><div className="text-xs text-silver-muted mono">{c.cnpj || 'sem CNPJ'} · {c.skus.length} SKUs {c.published && '· 🏭 base'}</div></div></div>
      <div className="flex gap-2 mt-3 flex-wrap"><Btn small onClick={() => { update(x => { x.activeCompanyId = c.id }); go('clients') }}>{c.id === s.activeCompanyId ? 'Ativa — abrir' : 'Tornar ativa'}</Btn><Btn small kind="ghost" onClick={() => go('catalog', c.id)}>Catálogo</Btn><Btn small kind="ghost" onClick={() => go('company-edit', c.id)}>Editar</Btn></div></Card>)}</div>
    <Btn onClick={() => go('company-edit', 'new')}>+ Cadastrar nova empresa</Btn>
  </Shell>
}

export function CompanyForm() {
  const sc = useScreen(); const s = useStore(); const isNew = sc.arg === 'new'
  const [c, setC] = useState<Company>(() => isNew ? blank() : { ...(s.companies.find(x => x.id === sc.arg) || blank()), extras: [...((s.companies.find(x => x.id === sc.arg)?.extras) || ['', '', '', ''])] })
  const [busy, setBusy] = useState(false); const [del, setDel] = useState(false); const [lurl, setLurl] = useState('')
  const set = (k: keyof Company, v: unknown) => setC({ ...c, [k]: v })
  const exists = s.companies.some(x => x.id === c.id)
  return <Shell showBrands={false} title={isNew ? 'Nova empresa' : 'Editar empresa'}>
    <Card><ImagePick label="Logomarca HD" value={c.logo} onChange={v => set('logo', v || undefined)} />
      <Btn small kind="ghost" className="mb-2" disabled={busy || !(c.fantasia || c.razao)} onClick={async () => { setBusy(true); const li = await libFind(c.fantasia, c.razao); const lb = li ? await libLogo(li) : null; if (lb) { setC(p => ({ ...p, logo: lb })); toast('Logo da biblioteca ✓') } else toast('Não está na biblioteca. Use o link ou envie o arquivo.', 'warn'); setBusy(false) }}>📚 Buscar logo na biblioteca</Btn>
      <Field label="Ou cole o link da imagem da logomarca"><div className="flex gap-2"><input value={lurl} onChange={e => setLurl(e.target.value)} inputMode="url" placeholder="https://.../logo.png" /><Btn small kind="silver" disabled={busy || lurl.length < 8} onClick={async () => { setBusy(true); try { const lg = await logoDeUrl(lurl); setC(p => ({ ...p, logo: lg })); setLurl(''); toast('Logo carregada do link') } catch { toast('Não consegui baixar essa imagem. Use o link direto da imagem (termina em .png/.jpg/.svg) ou envie o arquivo.', 'warn') } setBusy(false) }}>{busy ? '…' : 'Buscar'}</Btn></div></Field>
      <Field label="CNPJ" hint={c.cnpj && !validCnpj(c.cnpj) ? '⚠ CNPJ inválido (não bloqueia o salvamento)' : 'Validação automática BrasilAPI / CNPJ.ws'}><div className="flex gap-2"><input className="mono" value={c.cnpj} onChange={e => set('cnpj', fmtCnpj(e.target.value))} inputMode="numeric" />
        <Btn small kind="silver" disabled={busy || !validCnpj(c.cnpj)} onClick={async () => { setBusy(true); try { const r = await consultarCnpj(c.cnpj); setC(p => ({ ...p, razao: p.razao || r.razao, fantasia: p.fantasia || r.fantasia, endereco: p.endereco || r.endereco, segmento: p.segmento || r.segmento })); toast('Dados preenchidos'); if (!c.logo) { const li = (await libFindCnpj(c.cnpj)) || (await libFind(r.fantasia, r.razao)); const lb = li ? await libLogo(li) : null; if (lb) { setC(p => ({ ...p, logo: lb })); toast('Logo da biblioteca ✓'); setBusy(false); return } const lg = await logoProvisoria(r.fantasia || r.razao); if (lg) { setC(p => ({ ...p, logo: p.logo || lg })); toast('Logo provisória (ícone do site). Envie a oficial HD acima.') } else toast('Logo não encontrada online. Envie a logomarca HD acima.', 'warn') } } catch (e) { toast('Não consegui consultar: ' + (e as Error).message, 'warn') } setBusy(false) }}>{busy ? '…' : 'Buscar'}</Btn></div></Field>
      <Field label="Razão social"><input value={c.razao} onChange={e => set('razao', e.target.value)} /></Field>
      <Field label="Nome fantasia"><input value={c.fantasia} onChange={e => set('fantasia', e.target.value)} /></Field>
      <Field label="Endereço"><input value={c.endereco} onChange={e => set('endereco', e.target.value)} /></Field>
      <Field label="Segmento"><input value={c.segmento} onChange={e => set('segmento', e.target.value)} /></Field>
      <Field label="Link / URL de referência (opcional)"><input value={c.url} onChange={e => set('url', e.target.value)} inputMode="url" /></Field>
      {c.extras.map((x, i) => <Field key={i} label={`Campo livre ${i + 1}`}><input value={x} onChange={e => set('extras', c.extras.map((y, j) => j === i ? e.target.value : y))} /></Field>)}
      <Btn disabled={!(c.fantasia || c.razao)} onClick={() => { const ex = s.companies.find(x => x.id === c.id); update(x => { x.companies = ex ? x.companies.map(y => y.id === c.id ? c : y) : [...x.companies, c]; if (!x.activeCompanyId) x.activeCompanyId = c.id }, 'companies'); toast('Empresa salva'); if (!ex) replace('catalog', c.id); else back() }}>Salvar {!exists && 'e montar catálogo'}</Btn>
      {exists && <Btn kind="danger" className="ml-2" onClick={() => setDel(true)}>Excluir</Btn>}</Card>
    <Confirm open={del} onClose={() => setDel(false)} text="Excluir esta empresa e o catálogo dela? (Lojas e dados operacionais ficam, mas perdem o mix dessa empresa.)" onYes={() => { update(x => { x.companies = x.companies.filter(y => y.id !== c.id); if (x.activeCompanyId === c.id) x.activeCompanyId = x.companies[0]?.id }, 'companies'); back() }} />
  </Shell>
}

export function Catalog() {
  const sc = useScreen(); const s = useStore(); const co = s.companies.find(c => c.id === sc.arg)
  const [q, setQ] = useState(''); const [onlyP, setOnlyP] = useState(false); const [edit, setEdit] = useState<Sku | null>(null)
  const [web, setWeb] = useState<{ busy: boolean; msg: string; rep?: SearchReport; sel: Set<string> }>({ busy: false, msg: '', sel: new Set() })
  const [guia, setGuia] = useState<{ novos: GuiaRow[]; diverg: Diverg[]; marcar: { id: string; priority: boolean; qtdCx?: number }[]; ans: Record<number, 'sub' | 'co'> } | null>(null)
  const fref = useRef<HTMLInputElement>(null)
  if (!co) return <Shell><Empty>Empresa não encontrada.</Empty></Shell>
  const setSkus = (fn: (a: Sku[]) => Sku[]) => update(x => { x.companies = x.companies.map(c => c.id === co.id ? { ...c, skus: fn(c.skus) } : c) }, 'companies')
  const list = co.skus.filter(k => (!onlyP || k.priority) && (!q || norm(k.nome + k.ean + k.marca).includes(norm(q))))
  async function buscar() {
    setWeb({ busy: true, msg: 'Buscando…', sel: new Set() })
    try { const rep = await buscarCatalogoWeb(co!, m => setWeb(w => ({ ...w, msg: m }))); const fresh = rep.found.filter(f => !co!.skus.some(k => k.ean === f.ean)); setWeb({ busy: false, msg: '', rep: { ...rep, found: fresh }, sel: new Set(fresh.map(f => f.id)) }) }
    catch (e) { setWeb({ busy: false, msg: '', sel: new Set() }); toast((e as Error).message, 'err') }
  }
  async function onGuia(f: File) {
    try { const rows = await parseGuia(f); if (!rows.length) return toast('Não encontrei itens no arquivo.', 'warn'); const r = cruzar(co!.skus, rows); setGuia({ ...r, ans: {} }) } catch (e) { toast((e as Error).message, 'err') }
  }
  function applyGuia() {
    if (!guia) return
    setSkus(a => {
      let out = a.map(k => { const m = guia.marcar.find(x => x.id === k.id); return m ? { ...k, priority: m.priority || k.priority, qtdCx: k.qtdCx ?? m.qtdCx ?? null } : k })
      guia.diverg.forEach((d, i) => { if (guia.ans[i] === 'sub') out = out.map(k => k.id === d.sku.id ? { ...k, nome: d.row.nome || k.nome, qtdCx: d.row.qtdCx || k.qtdCx, gramatura: d.row.gramatura || k.gramatura, origem: 'guia' } : k); if (guia.ans[i] === 'co') out = [...out, rowToSku(d.row, co!.fantasia)] })
      return [...out, ...guia.novos.map(r => rowToSku(r, co!.fantasia))]
    }); toast('Guia aplicado'); setGuia(null)
  }
  return <Shell showBrands={false} title={'Catálogo · ' + (co.fantasia || co.razao)}>
    <Card className="mb-3"><div className="text-xs text-silver-muted mb-2">3 camadas: web → guia → ajuste manual. Nada aqui bloqueia o salvamento.</div>
      <div className="flex gap-2 flex-wrap"><Btn small disabled={web.busy} onClick={buscar}>🔎 {web.busy ? web.msg : 'Buscar Catálogo Web'}</Btn><Btn small kind="ghost" onClick={() => fref.current?.click()}>📎 Guia de Execução</Btn><Btn small kind="ghost" onClick={() => setEdit({ id: uid(), nome: '', marca: co.fantasia, categoria: '', ean: '', gramatura: '', qtdCx: null, priority: false, active: true, origem: 'manual' })}>+ SKU manual</Btn></div>
      <input ref={fref} type="file" hidden accept=".xlsx,.xls,.csv,.tsv,.pdf,image/*" onChange={e => { const f = e.target.files?.[0]; if (f) onGuia(f); e.target.value = '' }} /></Card>
    <Search value={q} onChange={setQ} ph="Buscar nome, EAN, marca…" />
    <label className="flex items-center gap-2 mb-3 text-sm"><input type="checkbox" checked={onlyP} onChange={e => setOnlyP(e.target.checked)} />⭐ Somente Prioritários</label>
    {!list.length && <Empty>Nenhum SKU. Use a busca web, importe um Guia ou adicione manualmente.</Empty>}
    <div className="space-y-2">{list.map(k => <Card key={k.id} className={`${!k.active ? 'opacity-50' : ''} ${k.priority ? '!border-warn' : ''}`} onClick={() => setEdit(k)}>
      <div className="flex gap-3"><LogoBox src={k.thumb} name={k.nome} size={48} /><div className="min-w-0 flex-1"><div className="font-semibold text-sm leading-tight"><PrioStar on={k.priority} /> {k.nome}</div>
        <div className="text-xs text-silver-muted">{k.marca}{k.categoria && ' · ' + k.categoria}</div>
        <div className="text-xs mono mt-1">{k.ean || 'sem EAN'} · {k.gramatura || '—'} · {k.qtdCx ? k.qtdCx + ' un/cx' : <span className="text-warn">⏳ Pendente</span>}</div></div>
        {!k.active && <Pill tone="warn">inativo</Pill>}</div></Card>)}</div>
    {/* Resultado da busca web */}
    <Sheet open={!!web.rep} onClose={() => setWeb({ busy: false, msg: '', sel: new Set() })} title="Resultado da busca web">{web.rep && <>
      <p className="text-xs text-silver-muted mb-2">Fonte: {web.rep.source}. Analisados {web.rep.scanned}; descartados {web.rep.discardedForeign} sem EAN/venda no Brasil e {web.rep.discardedBrand} de outra marca (trava anti-concorrente). <b>Qtd/Cx nunca é inventado</b> — fica ⏳ Pendente.</p>
      {!web.rep.found.length && <Empty>Nenhum SKU novo encontrado nas fontes abertas. Importe o Guia ou cadastre manualmente.</Empty>}
      <div className="space-y-2 mb-3 max-h-[50vh] overflow-y-auto">{web.rep.found.map(f => <label key={f.id} className="flex gap-2 items-center"><input type="checkbox" checked={web.sel.has(f.id)} onChange={e => { const n = new Set(web.sel); e.target.checked ? n.add(f.id) : n.delete(f.id); setWeb({ ...web, sel: n }) }} /><LogoBox src={f.thumb} name={f.nome} size={36} /><span className="text-sm flex-1">{f.nome}<br /><span className="mono text-xs text-silver-muted">{f.ean} · {f.gramatura || '—'}</span></span></label>)}</div>
      <Btn disabled={!web.sel.size} onClick={() => { const add = web.rep!.found.filter(f => web.sel.has(f.id)); setSkus(a => [...a, ...add]); toast(add.length + ' SKUs adicionados'); setWeb({ busy: false, msg: '', sel: new Set() }) }}>Adicionar selecionados</Btn></>}</Sheet>
    {/* Guia: divergências */}
    <Sheet open={!!guia} onClose={() => setGuia(null)} title="Guia de Execução">{guia && <>
      <p className="text-sm mb-2">{guia.novos.length} itens novos · {guia.marcar.filter(m => m.priority).length} prioritários marcados · {guia.diverg.length} divergências.</p>
      {guia.diverg.map((d, i) => <Card key={i} className="mb-2"><div className="text-sm"><b>{d.sku.nome}</b> <span className="text-silver-muted">difere em: {d.campos.join(', ')}</span></div><div className="text-xs text-silver-muted mb-2">Guia: {d.row.nome} · {d.row.gramatura} · cx {d.row.qtdCx ?? '—'}</div>
        <div className="flex gap-2"><Btn small kind={guia.ans[i] === 'sub' ? 'primary' : 'ghost'} onClick={() => setGuia({ ...guia, ans: { ...guia.ans, [i]: 'sub' } })}>Substituir</Btn><Btn small kind={guia.ans[i] === 'co' ? 'primary' : 'ghost'} onClick={() => setGuia({ ...guia, ans: { ...guia.ans, [i]: 'co' } })}>Coexistir</Btn><Btn small kind={!guia.ans[i] ? 'primary' : 'ghost'} onClick={() => { const a = { ...guia.ans }; delete a[i]; setGuia({ ...guia, ans: a }) }}>Manter atual</Btn></div></Card>)}
      <Btn onClick={applyGuia}>Aplicar</Btn></>}</Sheet>
    <SkuEditor sku={edit} onClose={() => setEdit(null)} onSave={k => { setSkus(a => a.some(x => x.id === k.id) ? a.map(x => x.id === k.id ? k : x) : [...a, k]); setEdit(null) }} onDelete={id => { setSkus(a => a.filter(x => x.id !== id)); setEdit(null) }} />
  </Shell>
}

function SkuEditor({ sku, onClose, onSave, onDelete }: { sku: Sku | null; onClose: () => void; onSave: (k: Sku) => void; onDelete: (id: string) => void }) {
  const [k, setK] = useState<Sku | null>(null); const cur = k?.id === sku?.id ? k : sku
  if (!sku || !cur) return null
  const set = (p: Partial<Sku>) => setK({ ...cur, ...p })
  return <Sheet open onClose={onClose} title={sku.nome ? 'Editar SKU' : 'Novo SKU'}>
    <ImagePick label="Miniatura (120px)" value={cur.thumb} max={160} onChange={v => set({ thumb: v || undefined })} />
    <Field label="Nome"><input value={cur.nome} onChange={e => set({ nome: e.target.value })} /></Field>
    <div className="grid grid-cols-2 gap-2"><Field label="Marca"><input value={cur.marca} onChange={e => set({ marca: e.target.value })} /></Field><Field label="Categoria"><input value={cur.categoria} onChange={e => set({ categoria: e.target.value })} /></Field>
      <Field label="EAN"><input className="mono" inputMode="numeric" value={cur.ean} onChange={e => set({ ean: e.target.value.replace(/\D/g, '') })} /></Field><Field label="Gramatura"><input value={cur.gramatura} onChange={e => set({ gramatura: e.target.value })} /></Field>
      <Field label="Qtd/Cx (un.)" hint="Vazio = ⏳ Pendente"><input className="mono" inputMode="numeric" value={cur.qtdCx ?? ''} onChange={e => set({ qtdCx: e.target.value ? Math.max(1, +e.target.value.replace(/\D/g, '')) : null })} /></Field></div>
    <label className="flex items-center gap-2 mb-2"><input type="checkbox" checked={cur.priority} onChange={e => set({ priority: e.target.checked })} />⭐ Item Prioritário (Core SKU)</label>
    <label className="flex items-center gap-2 mb-4"><input type="checkbox" checked={cur.active} onChange={e => set({ active: e.target.checked })} />Ativo na carteira</label>
    <div className="flex gap-2"><Btn disabled={!cur.nome.trim()} onClick={() => onSave(cur)}>Salvar</Btn><Btn kind="danger" onClick={() => onDelete(cur.id)}>Excluir</Btn></div></Sheet>
}
