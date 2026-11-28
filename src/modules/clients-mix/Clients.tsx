import { useState } from 'react'
import { useStore, update, go, back, replace, uid, useScreen, opsOf } from '../persistence-sync/store'
import { Shell } from '../ui-components/Shell'
import { Btn, Card, Field, Title, Pill, LogoBox, ImagePick, Empty, Seg, Search, toast, Confirm } from '../ui-components/ui'
import { libFind, libFindCnpj, libLogo } from '../companies-catalog/biblioteca'
import { consultarCnpj, logoProvisoria, logoDeUrl, perfilPorCnae, descobrirLoja } from '../companies-catalog/catalogSearch'
import { norm, fmtCnpj, waLink, daysUntil } from '../ui-components/format'
import { t } from '../auth-setup/i18n'
import type { Client, Contact, Perfil } from '../../types'

const UF_FULL: Record<string, string> = { AC: 'Acre', AL: 'Alagoas', AP: 'Amapá', AM: 'Amazonas', BA: 'Bahia', CE: 'Ceará', DF: 'Distrito Federal', ES: 'Espírito Santo', GO: 'Goiás', MA: 'Maranhão', MT: 'Mato Grosso', MS: 'Mato Grosso do Sul', MG: 'Minas Gerais', PA: 'Pará', PB: 'Paraíba', PR: 'Paraná', PE: 'Pernambuco', PI: 'Piauí', RJ: 'Rio de Janeiro', RN: 'Rio Grande do Norte', RS: 'Rio Grande do Sul', RO: 'Rondônia', RR: 'Roraima', SC: 'Santa Catarina', SP: 'São Paulo', SE: 'Sergipe', TO: 'Tocantins' }
export const blankClient = (): Client => ({ id: uid(), nome: '', rede: '', cnpj: '', razao: '', endComercial: '', endDocas: '', perfil: 'Super', checkouts: '', extras: ['', '', '', ''], contatos: [], mix: {}, freq: [], pluQueue: [] })

export function ClientsHome() {
  const s = useStore(); const [q, setQ] = useState(''); const co = s.companies.find(c => c.id === s.activeCompanyId)
  const list = s.clients.filter(c => !q || norm(c.nome + c.rede + c.endComercial).includes(norm(q)))
  const alerts = (id: string) => opsOf(id).lots.filter(l => !l.closed && daysUntil(l.venc) <= Math.min(...s.settings.alertDays)).length
  return <Shell title={t('clients')}>
    {!co && <Card className="mb-3 !border-warn"><p className="text-sm mb-2">Antes de tudo, escolha ou cadastre a <b>empresa ativa</b> (indústria) — o catálogo e o mix dependem dela.</p><Btn small onClick={() => go('companies')}>Abrir empresas</Btn></Card>}
    <div className="flex gap-2 mb-3"><Btn className="flex-1" onClick={() => go('client-edit', 'new')}>+ Novo cliente</Btn><Btn kind="silver" onClick={() => go('roteiro')}>🚚 {t('route')}</Btn></div>
    {s.clients.length > 4 && <Search value={q} onChange={setQ} />}
    {!s.clients.length && <Empty>Nenhuma loja cadastrada. Toque em “+ Novo cliente”.</Empty>}
    <div className="space-y-2">{list.map(c => { const n = alerts(c.id); return <Card key={c.id} onClick={() => { update(x => { x.activeClientId = c.id }); go('hub') }}>
      <div className="flex items-center gap-3"><LogoBox src={c.logo} name={c.nome} size={46} /><div className="min-w-0 flex-1"><div className="font-semibold truncate">{c.nome}</div><div className="text-xs text-silver-muted truncate">{c.endComercial || 'sem endereço'}</div><div className="mt-1 flex gap-1"><Pill>{c.perfil}</Pill>{n > 0 && <Pill tone="crit">{n} validade</Pill>}</div></div><span className="text-silver text-xl">›</span></div></Card> })}</div>
  </Shell>
}

interface Hit { name: string; addr: string; lat: number; lng: number; site?: string }
async function buscarUnidades(q: string, uf: string, ms: number): Promise<Hit[]> {
  const c = new AbortController(); const tm = setTimeout(() => c.abort(), ms)
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&extratags=1&limit=20&countrycodes=br&q=${encodeURIComponent(q + ', ' + (UF_FULL[uf] || uf))}`, { signal: c.signal, headers: { 'Accept-Language': 'pt-BR' } })
    if (!r.ok) throw new Error('HTTP ' + r.status)
    const j = await r.json() as { display_name: string; lat: string; lon: string; name?: string; address?: { state?: string }; extratags?: Record<string, string> }[]
    return j.filter(x => !x.address?.state || x.address.state === UF_FULL[uf]).map(x => ({ name: x.name || x.display_name.split(',')[0], addr: x.display_name.split(',').slice(0, 5).join(','), lat: +x.lat, lng: +x.lon, site: x.extratags?.website || x.extratags?.['contact:website'] }))
  } finally { clearTimeout(tm) }
}
async function logoOnline(domain: string): Promise<string> {
  const r = await fetch('https://www.google.com/s2/favicons?domain=' + encodeURIComponent(domain.replace(/^https?:\/\//, '')) + '&sz=128'); if (!r.ok) throw new Error('sem logo')
  const b = await r.blob(); return await new Promise<string>((res, rej) => { const f = new FileReader(); f.onload = () => res(String(f.result)); f.onerror = rej; f.readAsDataURL(b) })
}

export function ClientForm() {
  const sc = useScreen(); const s = useStore(); const isNew = sc.arg === 'new'
  const [c, setC] = useState<Client>(() => { const ex = s.clients.find(x => x.id === sc.arg); return isNew || !ex ? blankClient() : { ...ex, extras: [...ex.extras], contatos: [...ex.contatos] } })
  const [q, setQ] = useState(''); const [hits, setHits] = useState<Hit[] | null>(null); const [busy, setBusy] = useState(false); const [del, setDel] = useState(false); const [dom, setDom] = useState('')
  const set = (p: Partial<Client>) => setC({ ...c, ...p })
  const exists = s.clients.some(x => x.id === c.id)
  const days = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']
  async function completar() {
    setBusy(true)
    try {
      let cnpj = c.cnpj; let site = dom
      if (cnpj.replace(/\D/g, '').length !== 14) { toast('Pesquisando CNPJ na web…'); const d = await descobrirLoja(c.nome, c.endComercial); if (!d.cnpj) { toast('Não achei o CNPJ com segurança. Digite manualmente.', 'warn'); setBusy(false); return } cnpj = fmtCnpj(d.cnpj); if (d.site) { site = d.site; setDom(d.site) } }
      const r = await consultarCnpj(cnpj); const pf = perfilPorCnae(r.cnae, r.razao)
      setC(p => ({ ...p, cnpj, razao: p.razao || r.razao, nome: p.nome || r.fantasia, rede: p.rede || r.fantasia, endComercial: p.endComercial || r.endereco, perfil: pf || p.perfil }))
      toast('Dados preenchidos' + (pf ? ' · perfil ' + pf : ''))
      if (!c.logo) { let lg: string | null = null; const li = (await libFindCnpj(cnpj)) || (await libFind(r.fantasia, r.razao, c.rede, c.nome)); if (li) lg = await libLogo(li); if (!lg) { if (site) { try { lg = await logoOnline(site) } catch { /* tenta pelo nome */ } } if (!lg) lg = await logoProvisoria(r.fantasia || r.razao); } if (lg) setC(p => ({ ...p, logo: p.logo || lg! })) }
    } catch (e) { toast('Não consegui: ' + (e as Error).message, 'warn') }
    setBusy(false)
  }
  async function search() { if (!s.uf) return toast('Defina a UF primeiro (menu).', 'warn'); setBusy(true); try { const h = await buscarUnidades(q, s.uf, s.admin.timeout * 1000); setHits(h); if (!h.length) toast('Nada encontrado em ' + s.uf + '. Cadastre manualmente.', 'warn') } catch (e) { toast('Busca falhou (' + ((e as Error).name === 'AbortError' ? 'tempo esgotado' : (e as Error).message) + '). Cadastre manualmente.', 'warn') } setBusy(false) }
  return <Shell showBrands={false} title={isNew ? 'Novo cliente / loja' : 'Editar cliente'}>
    {isNew && <Card className="mb-3"><Field label={`Buscar loja/rede em ${s.uf || '—'}`} hint="Lista unidades reais da UF ativa. Pode pular e digitar manualmente."><div className="flex gap-2"><input value={q} onChange={e => setQ(e.target.value)} placeholder="ex.: nome da rede + bairro" /><Btn small kind="silver" disabled={busy || q.length < 3} onClick={search}>{busy ? '…' : 'Buscar'}</Btn></div></Field>
      {hits && hits.map((h, i) => <button key={i} className="block w-full text-left border-t border-silver/20 py-2" onClick={() => { set({ nome: h.name, rede: h.name, endComercial: h.addr, lat: h.lat, lng: h.lng }); if (h.site) setDom(h.site); setHits(null) }}><div className="text-sm font-semibold">{h.name}</div><div className="text-xs text-silver-muted">{h.addr}</div></button>)}</Card>}
    <Card>
      <ImagePick label="Logomarca (upload / foto / galeria)" value={c.logo} onChange={v => set({ logo: v || undefined })} />
      <Field label="Link da logo ou site da rede (opcional)" hint="Cole o link direto da imagem (.png/.jpg) ou o site da rede."><div className="flex gap-2"><input value={dom} onChange={e => setDom(e.target.value)} inputMode="url" placeholder="https://..." /><Btn small kind="ghost" disabled={!dom} onClick={async () => { try { set({ logo: /\.(png|jpe?g|webp|svg|gif)(\?|$)/i.test(dom) ? await logoDeUrl(dom) : await logoOnline(dom) }); toast('Logo encontrada') } catch { toast('Sem logo online. Envie manualmente acima.', 'warn') } }}>Buscar</Btn></div></Field>
      <Field label="Nome da loja"><input value={c.nome} onChange={e => set({ nome: e.target.value })} /></Field>
      <Field label="Rede / Bandeira"><input value={c.rede} onChange={e => set({ rede: e.target.value })} /></Field>
      <Field label="CNPJ" hint="Com o CNPJ: preenche razão social, endereço, perfil e logo. Sem CNPJ: pesquisa na web pelo nome + endereço (precisa de chave Gemini no cofre)."><div className="flex gap-2"><input className="mono" value={c.cnpj} onChange={e => set({ cnpj: fmtCnpj(e.target.value) })} inputMode="numeric" /><Btn small kind="silver" disabled={busy || (c.cnpj.replace(/\D/g, '').length !== 14 && !(c.nome || c.endComercial))} onClick={completar}>{busy ? '…' : 'Buscar'}</Btn></div></Field>
      <Field label="Razão social"><input value={c.razao} onChange={e => set({ razao: e.target.value })} /></Field>
      <Field label="Endereço comercial (frente)"><input value={c.endComercial} onChange={e => set({ endComercial: e.target.value })} /></Field>
      <Field label="Endereço de entrega / docas (fundos / faturamento)"><input value={c.endDocas} onChange={e => set({ endDocas: e.target.value })} /></Field>
      <Field label="Perfil da loja"><Seg<Perfil> value={c.perfil} onChange={v => set({ perfil: v })} options={(['Vizinhança', 'Super', 'Hiper', 'Atacadista', 'Atacarejo'] as Perfil[]).map(v => ({ v, l: v }))} /></Field>
      <Field label="Checkouts (opcional)" hint="Se não souber, deixe vazio. Não inventamos."><input inputMode="numeric" value={c.checkouts} onChange={e => set({ checkouts: e.target.value.replace(/\D/g, '') })} /></Field>
      <Field label="Frequência semanal de visita"><div className="flex gap-1">{days.map((d, i) => <button key={i} onClick={() => set({ freq: c.freq.includes(i) ? c.freq.filter(x => x !== i) : [...c.freq, i] })} className={`w-10 h-10 rounded-full border font-semibold ${c.freq.includes(i) ? 'bg-crimson border-crimson text-white' : 'border-silver/40'}`}>{d}</button>)}</div></Field>
      {c.extras.map((x, i) => <Field key={i} label={`Campo livre ${i + 1}`}><input value={x} onChange={e => set({ extras: c.extras.map((y, j) => j === i ? e.target.value : y) })} /></Field>)}
      <div className="text-xs text-silver-muted font-semibold uppercase mb-1">Agenda de contatos (opcional)</div>
      {c.contatos.map(k => <ContactRow key={k.id} k={k} onChange={n => set({ contatos: c.contatos.map(x => x.id === k.id ? n : x) })} onDel={() => set({ contatos: c.contatos.filter(x => x.id !== k.id) })} />)}
      <Btn small kind="ghost" className="mb-4" onClick={() => set({ contatos: [...c.contatos, { id: uid(), nome: '', cargo: '', tel: '', whats: true }] })}>+ contato</Btn>
      <div className="flex gap-2 flex-wrap"><Btn disabled={!c.nome.trim()} onClick={() => { update(x => { x.clients = exists ? x.clients.map(y => y.id === c.id ? c : y) : [...x.clients, c]; x.activeClientId = c.id }, 'clients'); toast('Loja salva'); if (exists) back(); else replace('mix', c.id) }}>Salvar{!exists && ' e montar mix'}</Btn>{exists && <Btn kind="danger" onClick={() => setDel(true)}>Excluir loja</Btn>}</div></Card>
    <Confirm open={del} onClose={() => setDel(false)} text="Excluir esta loja e todos os dados operacionais dela?" onYes={() => { update(x => { x.clients = x.clients.filter(y => y.id !== c.id); const o = { ...x.ops }; delete o[c.id]; x.ops = o; if (x.activeClientId === c.id) x.activeClientId = undefined }, 'clients'); go('clients') }} />
  </Shell>
}
function ContactRow({ k, onChange, onDel }: { k: Contact; onChange: (k: Contact) => void; onDel: () => void }) {
  return <div className="grid grid-cols-2 gap-2 mb-2 border border-silver/20 rounded-xl p-2"><input placeholder="Nome" value={k.nome} onChange={e => onChange({ ...k, nome: e.target.value })} /><input placeholder="Cargo / setor" value={k.cargo} onChange={e => onChange({ ...k, cargo: e.target.value })} /><input placeholder="Telefone" inputMode="tel" value={k.tel} onChange={e => onChange({ ...k, tel: e.target.value })} />
    <div className="flex items-center gap-2"><label className="flex items-center gap-1 text-sm"><input type="checkbox" checked={k.whats} onChange={e => onChange({ ...k, whats: e.target.checked })} />WhatsApp</label>{k.whats && k.tel && <a className="pill !border-ok !text-ok" href={waLink(k.tel)} target="_blank" rel="noreferrer">abrir</a>}<button className="text-crit ml-auto" onClick={onDel}>🗑</button></div></div>
}
