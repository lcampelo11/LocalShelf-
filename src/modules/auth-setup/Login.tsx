import { useState, useEffect } from 'react'
import { useStore, update, replace, setAdmin } from '../persistence-sync/store'
import { Btn, Field, LocalShelfLogo, Seg, toast, Card, Pill } from '../ui-components/ui'
import { masterStatus, createMaster, verifyMaster, requestAccess, loginUser, enterTestMode } from './auth'
import { pullRegistry, sbConfigured, joinGroup, groupToken, groupName, leaveGroup } from '../persistence-sync/remote'
import { t } from './i18n'
import { LangUf } from './Setup'

let splashShown = false
export function Login() {
  const [ready, setReady] = useState(splashShown)
  useEffect(() => { if (ready) return; const id = setTimeout(() => { splashShown = true; setReady(true) }, 1100); return () => clearTimeout(id) }, [ready])
  const s = useStore(); const [role, setRole] = useState<'user' | 'admin'>('user'); const [mode, setMode] = useState<'login' | 'request'>('login')
  const me = s.users.find(u => u.id === s.myUserId)
  const [tel, setTel] = useState(me?.tel || ''); const [pw, setPw] = useState(''); const [pw2, setPw2] = useState(''); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false)
  const [f, setF] = useState({ nome: '', tel: '', empresa: '', equipe: '' })
  // polling: quando o Admin aprova, a tela destrava sozinha
  useEffect(() => { if (me?.status !== 'pendente') return; const id = setInterval(() => { pullRegistry().catch(() => {}) }, 5000); return () => clearInterval(id) }, [me?.status])
  const pendente = me && me.status === 'pendente'
  const [hm, setHm] = useState<boolean | null>(null); useEffect(() => { masterStatus().then(setHm).catch(() => setHm(true)) }, [])
  const [code, setCode] = useState(''); const [gOk, setGOk] = useState(!!groupToken())
  return <div className="min-h-full max-w-[480px] mx-auto px-4 pt-[max(24px,env(safe-area-inset-top))] pb-10">
    <div className="flex justify-center mt-4 mb-5 transition-transform duration-700 ease-out motion-reduce:transition-none" style={{ transform: ready ? 'none' : 'translateY(calc(50vh - 200px)) scale(1.12)' }}><LocalShelfLogo size={150} stack /></div>
    <div className={`transition-all duration-700 ease-out motion-reduce:transition-none ${ready ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6 pointer-events-none'}`}><LangUf />
    <div className="grid grid-cols-2 gap-2 mb-4">{([['user', t('user'), '👤'], ['admin', t('admin'), '🔐']] as const).map(([v, l, ic]) => <button key={v} onClick={() => { setRole(v); setMsg(''); setPw('') }} className={`rounded-2xl py-3 font-bold border-2 ${role === v ? 'bg-crimson border-crimson text-white' : 'border-silver/40 text-silver-bright bg-surface'}`}>{ic} {l}</button>)}</div>
    {role === 'admin' ? <Card>
      <Field label={(hm !== false) ? 'Senha Master' : 'Criar Senha Master (1º uso)'} hint={(hm !== false) ? 'Nunca fica destravada entre sessões.' : 'Mín. 8 caracteres. Guarde bem: ela protege o Painel Admin.'}><input type="password" value={pw} onChange={e => setPw(e.target.value)} autoFocus /></Field>
      {(hm === false) && <Field label="Repetir senha"><input type="password" value={pw2} onChange={e => setPw2(e.target.value)} /></Field>}
      {msg && <p className="text-crit text-sm mb-2">{msg}</p>}
      <Btn disabled={busy} onClick={async () => { setBusy(true); if ((hm === false)) { if (pw.length < 8) setMsg('Mínimo 8 caracteres.'); else if (pw !== pw2) setMsg('As senhas não conferem.'); else { try { await createMaster(pw); replace('admin') } catch (e) { setMsg((e as Error).message) } } } else { try { await verifyMaster(pw); replace('admin') } catch (e) { setMsg((e as Error).message); setAdmin(false) } } setBusy(false) }}>{t('enter')}</Btn></Card>
    : pendente ? <Card className="text-center"><div className="text-4xl mb-2">⏳</div><p className="font-semibold mb-1">Acesso solicitado — aguardando aprovação</p>
      <p className="text-sm text-silver-muted mb-3">{me.nome} · {me.tel}. Esta tela destrava sozinha quando o Admin aprovar.</p>
      {!sbConfigured() && <p className="text-xs text-warn mb-3">Modo local: sem Supabase configurado, só o Admin deste mesmo aparelho consegue aprovar.</p>}
      <Btn kind="ghost" onClick={() => pullRegistry().then(() => toast('Verificado')).catch(() => toast('Sem conexão', 'warn'))}>Verificar agora</Btn></Card>
    : !gOk ? <Card>
      <Field label="Código do time" hint="Peça ao seu gestor/administrador o código do seu grupo (ex.: K7M2QX)."><input value={code} onChange={e => setCode(e.target.value.toUpperCase())} autoCapitalize="characters" /></Field>
      {msg && <p className="text-crit text-sm mb-2">{msg}</p>}
      <Btn disabled={busy || code.trim().length < 4} onClick={async () => { setBusy(true); try { await joinGroup(code); setGOk(true); setMsg(''); toast('Grupo: ' + groupName()) } catch (e) { setMsg((e as Error).message) } setBusy(false) }}>Entrar no grupo</Btn></Card>
    : <Card>
      <div className="flex justify-between items-center mb-2 text-xs text-silver-muted"><span>Grupo: <b>{groupName()}</b></span><button className="underline" onClick={() => { leaveGroup(); setGOk(false) }}>trocar</button></div>
      <div className="mb-3"><Seg value={mode} onChange={setMode} options={[{ v: 'login', l: 'Já tenho acesso' }, { v: 'request', l: 'Solicitar acesso' }]} /></div>
      {mode === 'login' ? <>
        <Field label="Telefone / Matrícula"><input value={tel} onChange={e => setTel(e.target.value)} inputMode="tel" /></Field>
        <Field label={t('password')} hint="Padrão inicial: 0000"><input type="password" value={pw} onChange={e => setPw(e.target.value)} /></Field>
        {msg && <p className={`text-sm mb-2 ${msg.includes('Admin foi alertado') ? 'text-warn' : 'text-crit'}`}>{msg}</p>}
        <Btn disabled={busy || !tel || !pw || !s.uf} onClick={async () => { setBusy(true); const r = await loginUser(tel, pw); if (!r.ok) setMsg(r.reason); setBusy(false) }}>{t('enter')}</Btn></>
      : <>
        <Field label="Nome"><input value={f.nome} onChange={e => setF({ ...f, nome: e.target.value })} /></Field>
        <Field label="Telefone / Matrícula"><input value={f.tel} onChange={e => setF({ ...f, tel: e.target.value })} inputMode="tel" /></Field>
        <Field label="Empresa"><input value={f.empresa} onChange={e => setF({ ...f, empresa: e.target.value })} /></Field>
        <Field label="Equipe"><input value={f.equipe} onChange={e => setF({ ...f, equipe: e.target.value })} /></Field>
        {msg && <p className="text-crit text-sm mb-2">{msg}</p>}
        <Btn disabled={busy || !f.nome || !f.tel || !s.uf} onClick={async () => { setBusy(true); try { await requestAccess(f); setMsg('') } catch (e) { setMsg((e as Error).message) } setBusy(false) }}>Solicitar acesso</Btn></>}
    </Card>}
    {import.meta.env.VITE_TESTE && <button onClick={() => enterTestMode()} className="w-full mt-3 py-3 rounded-xl border border-dashed border-warn text-warn font-bold text-sm">🧪 Modo Teste — entrar sem aprovação</button>}
    </div>
  </div>
}
