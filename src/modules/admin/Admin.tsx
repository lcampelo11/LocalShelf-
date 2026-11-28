import { useState, useEffect, type ReactNode } from 'react'
import { useStore, update, go, replace, setAdmin, useAdminFlag, uid, nowIso, getState, replaceState, back } from '../persistence-sync/store'
import { Shell } from '../ui-components/Shell'
import { Btn, Card, Field, Pill, Seg, toast, Empty, Sheet } from '../ui-components/ui'
import { enterTestMode, masterStatus, createMaster, verifyMaster, adminAction, checkAlertsAlarm } from '../auth-setup/auth'
import { discoverModels, PROVIDERS } from '../guardiao-ai/ai'
import { WEBHOOK_EVENTS, fireWebhook } from './webhooks'
import { libList, libSave, libDelete, wikidataLogo, libFind, SEED_INDUSTRIAS, SEED_REDES, type LibItem } from '../companies-catalog/biblioteca'
import { logoDeUrl } from '../companies-catalog/catalogSearch'
import { gw, masterToken, masterGroup, setMasterGroup, pushRegistry, pullRegistry, sbConfigured } from '../persistence-sync/remote'
import { idbClear, idbSize } from '../persistence-sync/idb'
import { download, todayStr, fmtDate, fmtDT } from '../ui-components/format'
import { userExpired } from '../auth-setup/auth'
import type { ApiSlot } from '../../types'

export function AdminLogin() {
  const [pw, setPw] = useState(''); const [pw2, setPw2] = useState(''); const [msg, setMsg] = useState('')
  const [hm, setHm] = useState<boolean | null>(null); useEffect(() => { masterStatus().then(setHm).catch(() => setHm(true)) }, [])
  const hasMaster = () => hm !== false
  return <Shell showBrands={false} title="Acesso Admin"><Card><Field label={hasMaster() ? 'Senha Master' : 'Criar Senha Master (mín. 8)'}><input type="password" value={pw} onChange={e => setPw(e.target.value)} /></Field>{!hasMaster() && <Field label="Repetir"><input type="password" value={pw2} onChange={e => setPw2(e.target.value)} /></Field>}{msg && <p className="text-crit text-sm mb-2">{msg}</p>}
    <Btn onClick={async () => { try { if (!hasMaster()) { if (pw.length < 8 || pw !== pw2) return setMsg('Mín. 8 caracteres e iguais.'); await createMaster(pw); replace('admin') } else { await verifyMaster(pw); replace('admin') } } catch (e) { setMsg((e as Error).message) } }}>Entrar</Btn></Card></Shell>
}
function Drawer({ n, t, badge, children }: { n: number; t: string; badge?: ReactNode; children: ReactNode }) {
  const [o, setO] = useState(false)
  return <Card className="mb-2"><button className="w-full flex items-center gap-2 text-left" onClick={() => setO(!o)}><span className="mono text-silver-muted">{n}</span><span className="flex-1 font-semibold">{t}</span>{badge}<span>{o ? '▾' : '▸'}</span></button>{o && <div className="mt-3 border-t border-silver/20 pt-3">{children}</div>}</Card>
}
function CfgCode() {
  const s = useStore(); const [t, setT] = useState('')
  const gerar = () => btoa(unescape(encodeURIComponent('LSCFG1:' + JSON.stringify({ apis: s.admin.apis, routing: s.admin.routing, fallback: s.admin.fallback, timeout: s.admin.timeout, webhooks: s.admin.webhooks, supabase: s.admin.supabase }))))
  const aplicar = () => { try { const raw = decodeURIComponent(escape(atob(t.replace(/\s/g, '')))); if (!raw.startsWith('LSCFG1:')) throw new Error('x'); const c = JSON.parse(raw.slice(7)); update(x => { x.admin = { ...x.admin, ...c } }); setT(''); toast('Configuração restaurada') } catch { toast('Código inválido', 'err') } }
  return <Card className="mb-2 !border-warn"><div className="font-semibold text-sm mb-1">🔑 Código de configuração</div>
    <p className="text-xs text-silver-muted mb-2">Limpar os dados do navegador apaga chaves e Supabase deste aparelho. Copie o código e guarde numa nota privada; depois é só colar aqui para restaurar tudo de uma vez. Ele contém suas chaves: não compartilhe.</p>
    <textarea rows={2} value={t} onChange={e => setT(e.target.value)} placeholder="Cole o código aqui para restaurar" />
    <div className="flex gap-2 mt-2"><Btn small kind="silver" onClick={async () => { try { await navigator.clipboard.writeText(gerar()); toast('Código copiado. Guarde em local seguro.') } catch { setT(gerar()); toast('Copie o código do campo acima.', 'warn') } }}>Copiar código</Btn><Btn small disabled={!t.trim()} onClick={aplicar}>Restaurar</Btn></div></Card>
}
export function Admin() {
  const ok = useAdminFlag(); const s = useStore()
  useEffect(() => { if (getState().admin.supabase.bucket === 'localshelf-hd') update(x => { x.admin.supabase = { ...x.admin.supabase, bucket: 'auditorias-hd' } }) }, [])
  useEffect(() => { if (!ok) return; const f = () => { pullRegistry().catch(() => {}); checkAlertsAlarm() }; f(); const id = setInterval(f, 6000); return () => clearInterval(id) }, [ok])
  if (!ok) return <AdminLogin />
  const pend = s.users.filter(u => u.status === 'pendente').length; const al = s.alerts.filter(a => !a.done).length
  return <Shell showBrands={false} title="Painel Admin">
    <div className="flex gap-2 mb-3"><Btn small kind="ghost" onClick={() => { setAdmin(false); s.session.userId ? replace('clients') : replace('login') }}>🔒 Travar painel</Btn><Btn small kind="ghost" onClick={back}>← Voltar</Btn><Btn small onClick={() => { if (s.session.userId) replace('clients'); else enterTestMode('Administrador') }}>Ir para o app →</Btn></div>
    <CfgCode />
    <D1 /><D2 /><D3 /><D4 />
    <Drawer n={5} t="Gestão de Acessos, Licenças & Aparelhos" badge={<>{pend > 0 && <Pill tone="warn">{pend} pend.</Pill>}{al > 0 && <span className="pulse-alert pill !border-crit !text-crit">{al} alerta</span>}</>}><D5 /></Drawer>
    <D6 /><D7 /><DLib /><D8 />
  </Shell>
}
function D1() {
  const s = useStore(); const a = s.admin; const [busy, setBusy] = useState('')
  const setSlot = (i: number, p: Partial<ApiSlot>) => update(x => { x.admin.apis = x.admin.apis.map((y, j) => j === i ? { ...y, ...p } : y) })
  const slots = a.apis.filter(x => x.key)
  return <Drawer n={1} t="Cofre Multi-API & Orquestrador" badge={<Pill>{slots.length} ativas</Pill>}>
    <p className="text-xs text-silver-muted mb-2">Chaves ficam só neste aparelho (localStorage) e nunca vão ao Supabase. Sem escolher modelo, o app usa um padrão do provedor; use /models para listar os modelos da sua chave.</p>
    {a.apis.map((x, i) => <Card key={x.id} className="mb-2"><div className="grid grid-cols-2 gap-2"><input value={x.nome} onChange={e => setSlot(i, { nome: e.target.value })} /><select value={x.provider} onChange={e => setSlot(i, { provider: e.target.value as ApiSlot['provider'], models: [], model: '' })}>{PROVIDERS.map(p => <option key={p.v} value={p.v}>{p.l}</option>)}</select></div>
      <input className="mt-2" type="password" placeholder="Chave API" value={x.key} onChange={e => setSlot(i, { key: e.target.value.trim() })} />
      {x.provider !== 'gemini' && x.provider !== 'anthropic' && <input className="mt-2" placeholder={x.provider === 'custom' ? 'Base URL (obrigatória)' : 'Base URL (opcional)'} value={x.baseUrl} onChange={e => setSlot(i, { baseUrl: e.target.value.trim() })} />}
      <div className="flex gap-2 mt-2"><select value={x.model} onChange={e => setSlot(i, { model: e.target.value })}><option value="">modelo padrão ({PROVIDERS.find(p => p.v === x.provider)?.model || 'informe'})</option>{[...new Set([x.model, ...x.models].filter(Boolean))].map(m => <option key={m}>{m}</option>)}</select>
        <Btn small kind="silver" disabled={busy === x.id || !x.key} onClick={async () => { setBusy(x.id); try { const m = await discoverModels(x); setSlot(i, { models: m, model: x.model || m[0] || '' }); toast(m.length + ' modelos') } catch (e) { toast('Falhou: ' + (e as Error).message, 'err') } setBusy('') }}>/models</Btn></div>
      <div className="flex gap-2 mt-2 items-center"><span className="text-xs text-silver-muted flex-1">Prioridade {i + 1}{x.key ? '' : ' · sem chave (ignorada)'}</span><Btn small kind="ghost" disabled={i === 0} onClick={() => update(z => { const l = [...z.admin.apis]; [l[i - 1], l[i]] = [l[i], l[i - 1]]; z.admin.apis = l })}>↑</Btn><Btn small kind="ghost" disabled={i === a.apis.length - 1} onClick={() => update(z => { const l = [...z.admin.apis]; [l[i + 1], l[i]] = [l[i], l[i + 1]]; z.admin.apis = l })}>↓</Btn><Btn small kind="ghost" onClick={() => update(z => { z.admin.apis = z.admin.apis.filter((_, j) => j !== i) })}>Remover</Btn></div></Card>)}
    <Btn small kind="silver" className="mb-2" onClick={() => update(z => { z.admin.apis = [...z.admin.apis, { id: 'slot' + uid(), nome: 'IA ' + (z.admin.apis.length + 1), provider: 'gemini', key: '', baseUrl: '', model: '', models: [] }] })}>+ Adicionar outra IA</Btn>
    <p className="text-xs text-silver-muted mb-2">Cascata: o app tenta as IAs de cima para baixo e só mostra erro se todas falharem (com o motivo de cada uma). Slot sem chave é ignorado.</p>
    <div className="grid grid-cols-1 gap-1">{([['ocr', 'Visual / OCR'], ['busca', 'Busca / Cadastro'], ['guardiao', 'Guardião']] as const).map(([k, l]) => <Field key={k} label={`Rota: ${l}`}><select value={a.routing[k]} onChange={e => update(x => { x.admin.routing = { ...x.admin.routing, [k]: e.target.value } })}><option value="">automático</option>{a.apis.filter(z => z.key).map(z => <option key={z.id} value={z.id}>{z.nome}</option>)}</select></Field>)}</div>
    <Field label="Falha de IA"><Seg value={a.fallback} onChange={v => update(x => { x.admin.fallback = v })} options={[{ v: 'cascade', l: 'Fallback em cascata' }, { v: 'manual', l: 'Só a rota escolhida' }]} /></Field>
    <Field label={`Timeout das buscas: ${a.timeout}s`}><input type="range" min={15} max={120} step={5} value={a.timeout} onChange={e => update(x => { x.admin.timeout = +e.target.value })} /></Field></Drawer>
}
function DLib() {
  const [l, setL] = useState<LibItem[]>([]); const [msg, setMsg] = useState(''); const [run, setRun] = useState(false); const [nome, setNome] = useState(''); const [url, setUrl] = useState(''); const [tipo, setTipo] = useState<'industria' | 'rede'>('industria')
  const load = () => libList(true).then(setL).catch(e => setMsg((e as Error).message))
  useEffect(() => { load() }, [])
  async function povoar() {
    setRun(true); let ok = 0, sem: string[] = []
    const jobs = [...SEED_INDUSTRIAS.map(n => [n, 'industria'] as const), ...SEED_REDES.map(n => [n, 'rede'] as const)]
    for (let i = 0; i < jobs.length; i++) {
      const [n, t] = jobs[i]; setMsg(`Buscando ${i + 1}/${jobs.length}: ${n}…`)
      try {
        if (await libFind(n)) continue
        const w = await wikidataLogo(n); if (!w) { sem.push(n); continue }
        const logo = await logoDeUrl(w.url); await libSave({ nome: n, tipo: t, site: w.site, logo, fonte: 'wikidata' }); ok++
      } catch { sem.push(n) }
    }
    await load(); setRun(false); setMsg(`${ok} logos novas. Sem logo automática (suba manualmente): ${sem.join(', ') || 'nenhuma'}`)
  }
  return <Drawer n={9} t="Biblioteca de empresas & redes (logos)" badge={<Pill>{l.length}</Pill>}>
    <p className="text-xs text-silver-muted mb-2">Banco central (só você edita). Ao cadastrar empresa ou loja, o app procura aqui primeiro e já traz a logo. Vale para todos os grupos.</p>
    <Btn small kind="silver" disabled={run} onClick={povoar}>{run ? '…' : '⚡ Povoar automático (Wikidata)'}</Btn>
    {msg && <p className="text-xs mt-2 text-silver-muted">{msg}</p>}
    <Field label="Adicionar / corrigir manualmente" hint="Cole o link direto da imagem da logo (.png/.jpg/.svg)."><div className="grid gap-2"><input value={nome} onChange={e => setNome(e.target.value)} placeholder="Nome (ex.: PepsiCo)" /><input value={url} onChange={e => setUrl(e.target.value)} inputMode="url" placeholder="https://.../logo.png" /><Seg value={tipo} onChange={setTipo} options={[{ v: 'industria', l: 'Indústria' }, { v: 'rede', l: 'Rede varejo' }]} /><Btn small disabled={!nome.trim() || !url.trim() || run} onClick={async () => { try { setMsg('Salvando…'); const ex = await libFind(nome); await libSave({ id: ex?.id, nome, tipo, logo: await logoDeUrl(url), fonte: 'manual' }); setNome(''); setUrl(''); await load(); setMsg('Salvo.') } catch (e) { setMsg('Falhou: ' + (e as Error).message) } }}>Salvar na biblioteca</Btn></div></Field>
    <div className="grid grid-cols-3 gap-2 mt-2">{l.map(x => <div key={x.id} className="border border-silver/20 rounded-xl p-2 text-center"><div className="h-14 flex items-center justify-center bg-white/90 rounded-lg mb-1">{x.logo_url ? <img src={x.logo_url} alt={x.nome} className="max-h-12 max-w-full object-contain" /> : <span className="text-xs text-navy-deep">sem logo</span>}</div><div className="text-[11px] truncate">{x.nome}</div><button className="text-[10px] text-crit" onClick={async () => { if (confirm('Remover ' + x.nome + '?')) { await libDelete(x.id); load() } }}>remover</button></div>)}</div>
  </Drawer>
}
function D2() {
  const s = useStore(); const [j, setJ] = useState('')
  return <Drawer n={2} t="Automação & Webhooks (n8n/Make)">
    <p className="text-xs text-silver-muted mb-2">Saída: POST JSON para a URL do seu fluxo quando o evento ocorre (se estiver offline, o aviso é descartado).</p>
    {WEBHOOK_EVENTS.map(e => <Field key={e.id} label={e.label}><div className="flex gap-2"><input placeholder="https://…" value={s.admin.webhooks[e.id] || ''} onChange={ev => update(x => { x.admin.webhooks = { ...x.admin.webhooks, [e.id]: ev.target.value.trim() } })} /><Btn small kind="ghost" onClick={() => { fireWebhook(e.id, { teste: true }); toast('Teste enviado') }}>teste</Btn></div></Field>)}
    <Field label="Entrada logística (cole JSON do seu fluxo)" hint='Formato: [{"nome":"Loja X","cnpj":"","endereco":""}] → entra no Meu Roteiro de hoje. Um endpoint HTTP de entrada exige servidor; um PWA não recebe chamadas.'><textarea rows={3} value={j} onChange={e => setJ(e.target.value)} /></Field>
    <Btn small disabled={!j.trim()} onClick={() => { try { const arr = JSON.parse(j) as { nome: string; cnpj?: string; endereco?: string }[]; const d = todayStr(); update(x => { x.route = { ...x.route, days: { ...x.route.days, [d]: [...(x.route.days[d] || []), ...arr.map(r => ({ id: uid(), nomeOrig: r.nome, cnpj: r.cnpj, endereco: r.endereco, status: 'rota' as const, items: [] }))] } } }, 'route'); setJ(''); toast(arr.length + ' lojas no roteiro de hoje') } catch { toast('JSON inválido', 'err') } }}>Importar</Btn></Drawer>
}
function D3() {
  const [g, setG] = useState<{ id: string; nome: string; code: string; gestores: { id: string; nome: string }[] }[]>([]); const [nome, setNome] = useState(''); const [gn, setGn] = useState(''); const [gp, setGp] = useState(''); const [sel, setSel] = useState(masterGroup()); const [err, setErr] = useState('')
  const call = async (a: string, b: Record<string, unknown> = {}) => { try { setErr(''); const r = await gw<{ groups?: typeof g }>(a, { token: masterToken(), ...b }); if (r.groups) setG(r.groups) } catch (e) { setErr((e as Error).message) } }
  useEffect(() => { call('groups') }, [])
  return <Drawer n={3} t="Grupos, Gestores & Códigos (servidor)" badge={<Pill tone={masterToken() ? 'ok' : 'warn'}>{g.length} grupos</Pill>}>
    <p className="text-xs text-silver-muted mb-2">Cada grupo (ex.: PepsiCo RJ, Nestlé) tem dados isolados e um código de convite. Quem entra com o código vê só aquele grupo. Gestores têm senha própria. O banco fica fechado: tudo passa pelo servidor.</p>
    {err && <p className="text-crit text-sm mb-2">{err}</p>}
    {g.map(x => <Card key={x.id} className="mb-2"><div className="flex items-center gap-2"><div className="flex-1"><div className="font-semibold">{x.nome}</div><div className="mono text-sm">Código: {x.code}</div></div><Btn small kind={sel === x.id ? 'primary' : 'ghost'} onClick={() => { setMasterGroup(x.id); setSel(x.id); toast('Painel agora gerencia: ' + x.nome) }}>{sel === x.id ? 'ativo' : 'gerenciar'}</Btn></div>
      <div className="text-xs text-silver-muted mt-2">Gestores: {x.gestores.length ? x.gestores.map(y => <span key={y.id} className="mr-2">{y.nome} <button className="text-crit" onClick={() => call('gestor_remove', { group: x.id, id: y.id })}>✕</button></span>) : 'nenhum'}</div>
      <div className="flex gap-2 mt-2"><Btn small kind="ghost" onClick={() => call('group_save', { id: x.id, nome: x.nome, newCode: true })}>Novo código</Btn><Btn small kind="ghost" onClick={() => { if (confirm('Excluir o grupo ' + x.nome + '? Os dados dele ficam no servidor, mas ninguém mais entra.')) call('group_delete', { id: x.id }).then(() => call('groups')) }}>Excluir</Btn></div></Card>)}
    <Field label="Novo grupo"><div className="flex gap-2"><input value={nome} onChange={e => setNome(e.target.value)} placeholder="ex.: PepsiCo RJ" /><Btn small kind="silver" disabled={!nome.trim()} onClick={() => { call('group_save', { nome }); setNome('') }}>Criar</Btn></div></Field>
    {g.length > 0 && <Field label="Novo gestor no grupo ativo" hint="Pode haver vários gestores por grupo. Senha mín. 6."><div className="grid grid-cols-2 gap-2"><input value={gn} onChange={e => setGn(e.target.value)} placeholder="Nome do gestor" /><input type="password" value={gp} onChange={e => setGp(e.target.value)} placeholder="Senha" /></div><Btn small className="mt-2" disabled={!gn.trim() || gp.length < 6 || !sel} onClick={() => { call('gestor_add', { group: sel, nome: gn, pw: gp }); setGn(''); setGp('') }}>Adicionar gestor</Btn></Field>}
  </Drawer>
}
function D4() {
  const s = useStore()
  return <Drawer n={4} t="Fábrica de Empresas Matriz & Guardião Híbrido">
    <label className="flex items-center gap-2 mb-3 text-sm"><input type="checkbox" checked={s.admin.multiEmpresa} onChange={e => update(x => { x.admin.multiEmpresa = e.target.checked })} />Modo Multi-Empresa</label>
    {!s.companies.length && <Empty>Cadastre empresas em Empresas para publicá-las.</Empty>}
    {s.companies.map(c => <label key={c.id} className="flex items-center gap-2 py-2 border-t border-silver/15 text-sm"><input type="checkbox" checked={!!c.published} onChange={e => { update(x => { x.companies = x.companies.map(y => y.id === c.id ? { ...y, published: e.target.checked } : y) }, 'companies'); pushRegistry().catch(() => toast('Sem Supabase/conexão: a publicação vale só neste aparelho.', 'warn')) }} /><span className="flex-1">{c.fantasia || c.razao} <span className="text-silver-muted">({c.skus.length} SKUs)</span></span>{c.published && <Pill tone="ok">base</Pill>}</label>)}
    <p className="text-xs text-silver-muted mt-2">Publicadas viram base para a equipe; cada usuário continua podendo editar a própria cópia.</p></Drawer>
}
function D5() {
  const s = useStore(); const [dur, setDur] = useState<Record<string, string>>({})
  const addDays = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10) }
  const setUser = (id: string, p: Partial<(typeof s.users)[number]>) => { update(x => { x.users = x.users.map(u => u.id === id ? { ...u, ...p } : u) }); pushRegistry().catch(() => {}) }
  const val = (v: string) => v === 'v' ? 'vitalicio' : addDays(+v)
  return <>
    {s.alerts.filter(a => !a.done).map(a => <Card key={a.id} className="mb-3 pulse-alert"><div className="font-bold text-crit">🚨 Tentativa em 2º aparelho</div><div className="text-sm">{a.nome} · {a.device}</div><div className="text-xs text-silver-muted mb-2">{fmtDT(a.at)}</div><div className="flex gap-2 flex-wrap"><Btn small onClick={() => adminAction(a.id, 'migrar')}>Permitir e migrar</Btn><Btn small kind="silver" onClick={() => adminAction(a.id, 'temp')}>Temporário (2d)</Btn><Btn small kind="danger" onClick={() => adminAction(a.id, 'bloquear')}>Bloquear</Btn></div></Card>)}
    <div className="text-xs font-semibold uppercase text-silver-muted mb-1">Solicitações pendentes</div>
    {!s.users.some(u => u.status === 'pendente') && <Empty>Nenhuma.</Empty>}
    {s.users.filter(u => u.status === 'pendente').map(u => <Card key={u.id} className="mb-2"><div className="font-semibold">{u.nome}</div><div className="text-xs text-silver-muted mb-2">{u.tel} · {u.empresa} · {u.equipe} · {u.device}</div><div className="flex gap-2"><select value={dur[u.id] || '30'} onChange={e => setDur({ ...dur, [u.id]: e.target.value })}>{[['7', '7 dias'], ['15', '15 dias'], ['30', '30 dias'], ['90', '90 dias'], ['180', '180 dias'], ['365', '1 ano'], ['v', 'Vitalício']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select><Btn small onClick={() => setUser(u.id, { status: 'ativo', validade: val(dur[u.id] || '30') })}>Aprovar</Btn><Btn small kind="danger" onClick={() => setUser(u.id, { status: 'bloqueado' })}>Negar</Btn></div></Card>)}
    <div className="text-xs font-semibold uppercase text-silver-muted mt-3 mb-1">Usuários</div>
    {s.users.filter(u => u.status !== 'pendente').map((u, i) => { const exp = userExpired(u); const dias = u.validade && u.validade !== 'vitalicio' ? Math.ceil((new Date(u.validade + 'T00:00:00').getTime() - Date.now()) / 864e5) : null
      return <Card key={u.id} className="mb-2"><div className="flex items-center gap-2"><span className="mono text-silver-muted">{String(i + 1).padStart(2, '0')}</span><div className="flex-1 min-w-0"><div className="font-semibold text-sm truncate">{u.nome}</div><div className="text-xs text-silver-muted">{u.tel} · {u.device.slice(0, 30)}</div></div><Pill tone={u.status === 'bloqueado' ? 'crit' : exp ? 'crit' : dias != null && dias <= 3 ? 'warn' : 'ok'}>{u.status === 'bloqueado' ? 'bloqueado' : exp ? 'vencida' : u.validade === 'vitalicio' ? 'vitalício' : fmtDate(u.validade)}</Pill></div>
        <div className="flex gap-1 flex-wrap mt-2"><Btn small kind="silver" onClick={() => setUser(u.id, { validade: u.validade === 'vitalicio' ? 'vitalicio' : addDays(30 + Math.max(0, dias || 0)), status: 'ativo' })}>+30d</Btn><Btn small kind="ghost" onClick={async () => { const { hash } = await import('../ui-components/format'); setUser(u.id, { senha: await hash('pw:0000') }); toast('Senha → 0000') }}>reset 0000</Btn><Btn small kind="ghost" onClick={() => setUser(u.id, { deviceId: '', device: '(liberado p/ novo aparelho)' })}>soltar aparelho</Btn>
          {u.status === 'bloqueado' ? <Btn small onClick={() => setUser(u.id, { status: 'ativo' })}>Reativar</Btn> : <Btn small kind="danger" onClick={() => setUser(u.id, { status: 'bloqueado' })}>Kill switch</Btn>}</div></Card> })}
    <p className="text-[11px] text-silver-muted">Sem Supabase, aprovações só valem neste aparelho. Kill Switch e trava de aparelho são aplicados no login (cliente): dão controle de equipe, não segurança contra quem manipula o próprio navegador.</p></>
}
function D6() {
  const s = useStore(); const [j, setJ] = useState('')
  const ctx = () => { const cl = s.clients.find(c => c.id === s.activeClientId); const co = s.companies.find(c => c.id === s.activeCompanyId); return JSON.stringify({ app: 'LocalShelf 2.0', uf: s.uf, empresa: co && { nome: co.fantasia, skus: co.skus.length }, loja: cl && { nome: cl.nome, perfil: cl.perfil }, ops: cl && s.ops[cl.id] }, null, 1) }
  return <Drawer n={6} t="Ponte Externa / Hub de Chats IA">
    <p className="text-xs text-silver-muted mb-2">Copia o contexto vivo (empresa/loja abertas) e abre a IA externa. Cole lá e converse sem prompt engessado.</p>
    <div className="flex gap-2 flex-wrap mb-3">{[['ChatGPT', 'https://chatgpt.com'], ['Gemini', 'https://gemini.google.com'], ['Claude', 'https://claude.ai/new']].map(([n, u]) => <Btn key={n} small kind="ghost" onClick={() => { navigator.clipboard?.writeText(ctx()).catch(() => {}); window.open(u, '_blank') }}>{n}</Btn>)}<Btn small kind="silver" onClick={() => navigator.clipboard?.writeText(ctx()).then(() => toast('Contexto copiado'))}>Só copiar</Btn></div>
    <Field label="Importar JSON atualizado"><textarea rows={3} value={j} onChange={e => setJ(e.target.value)} placeholder="cole um backup JSON LocalShelf" /></Field>
    <Btn small disabled={!j.trim()} onClick={() => { try { const v = JSON.parse(j); if (v.v !== 2) throw 0; const cur = getState(); replaceState({ ...cur, ...v, admin: cur.admin, deviceId: cur.deviceId, session: cur.session }); setJ(''); toast('Importado') } catch { toast('JSON inválido', 'err') } }}>Importar</Btn></Drawer>
}
function D7() {
  const s = useStore(); const fila = s.rules.filter(r => r.status === 'fila')
  return <Drawer n={7} t="Memória Base & Auto-Treinamento do Guardião" badge={<>{fila.length > 0 && <Pill tone="warn">{fila.length} na fila</Pill>}</>}>
    <div className="text-xs font-semibold uppercase text-silver-muted mb-1">Fila de treinamento</div>{!fila.length && <Empty>Vazia.</Empty>}
    {fila.map(r => <Card key={r.id} className="mb-2"><div className="text-sm mb-2">{r.txt}</div><div className="flex gap-2"><Btn small onClick={() => update(x => { x.rules = x.rules.map(y => y.id === r.id ? { ...y, status: 'publicada' } : y) }, 'rules')}>Publicar</Btn><Btn small kind="danger" onClick={() => update(x => { x.rules = x.rules.map(y => y.id === r.id ? { ...y, status: 'rejeitada' } : y) })}>Rejeitar</Btn></div></Card>)}
    <div className="text-xs font-semibold uppercase text-silver-muted mt-3 mb-1">Feedbacks 👎 ({s.feedback.filter(f => !f.ok).length})</div>
    {s.feedback.filter(f => !f.ok).slice(0, 10).map(f => <div key={f.id} className="text-xs border-t border-silver/15 py-1"><b>P:</b> {f.q}<br /><b>R:</b> {f.a.slice(0, 140)}</div>)}
    <div className="text-xs font-semibold uppercase text-silver-muted mt-3 mb-1">Sugestões de melhoria ({s.sugestoes.length})</div>{s.sugestoes.slice(0, 10).map(g => <div key={g.id} className="text-xs border-t border-silver/15 py-1">{g.txt}</div>)}</Drawer>
}
function D8() {
  const s = useStore(); const [hc, setHc] = useState<{ n: string; ok: boolean; ms: number }[] | null>(null); const [reset, setReset] = useState(false); const [pw, setPw] = useState(''); const [size, setSize] = useState<number | null>(null)
  useEffect(() => { idbSize().then(setSize).catch(() => {}) }, [])
  async function health() {
    const ping = async (n: string, f: () => Promise<Response>) => { const t = performance.now(); try { const r = await f(); return { n, ok: r.ok || r.status === 404 || r.status === 401, ms: Math.round(performance.now() - t) } } catch { return { n, ok: false, ms: Math.round(performance.now() - t) } } }
    const jobs = [ping('Open Food Facts', () => fetch('https://world.openfoodfacts.org/api/v2/product/7891000100103.json?fields=code')), ping('BrasilAPI', () => fetch('https://brasilapi.com.br/api/cnpj/v1/00000000000191')), ping('Nominatim', () => fetch('https://nominatim.openstreetmap.org/status.php'))]
    if (sbConfigured()) jobs.push(ping('Supabase', () => fetch(s.admin.supabase.url.replace(/\/$/, '') + '/rest/v1/ls_kv?select=key&limit=1', { headers: { apikey: s.admin.supabase.anon } })))
    for (const a of s.admin.apis.filter(x => x.key)) jobs.push(ping('IA · ' + a.nome, async () => { await discoverModels(a); return new Response('ok') }))
    setHc(await Promise.all(jobs))
  }
  return <Drawer n={8} t="Manutenção, Diagnóstico & Backup">
    <Btn small kind="silver" onClick={health}>🩺 Health check paralelo</Btn>{hc && <div className="mt-2 space-y-1">{hc.map(h => <div key={h.n} className="flex justify-between text-sm"><span>{h.ok ? '🟢' : '🔴'} {h.n}</span><span className="mono text-silver-muted">{h.ms}ms</span></div>)}</div>}
    <div className="text-xs text-silver-muted mt-3 mb-2">Mídia local: {size == null ? '…' : (size / 1048576).toFixed(1) + ' MB'} · JSON: {(JSON.stringify(s).length / 1024).toFixed(0)} KB</div>
    <div className="flex gap-2 flex-wrap"><Btn small kind="ghost" onClick={async () => { const ks = await caches.keys(); await Promise.all(ks.map(k => caches.delete(k))); toast('Cache do app limpo') }}>Limpar cache</Btn><Btn small kind="ghost" onClick={async () => { await idbClear(); setSize(0); toast('Fotos/mídias locais apagadas') }}>Apagar fotos</Btn><Btn small kind="silver" onClick={() => download(`localshelf-backup-completo-${todayStr()}.json`, JSON.stringify(s, null, 1))}>Backup completo</Btn><Btn small kind="danger" onClick={() => setReset(true)}>Reset total</Btn></div>
    <p className="text-[11px] text-warn mt-2">O backup completo inclui as chaves de API: guarde-o em local seguro.</p>
    <Sheet open={reset} onClose={() => setReset(false)} title="Reset total"><p className="text-sm mb-2">Apaga TUDO neste aparelho (cadastros, lojas, operação, usuários, fotos). Digite a Senha Master.</p><input type="password" value={pw} onChange={e => setPw(e.target.value)} /><div className="mt-3"><Btn kind="danger" onClick={async () => { if (!(await verifyMaster(pw))) return toast('Senha incorreta', 'err'); await idbClear(); localStorage.removeItem('ls2_state'); location.reload() }}>Apagar tudo</Btn></div></Sheet></Drawer>
}
