import { useState, useEffect } from 'react'
import { useStore, update, go, currentUser, replaceState, getState, uid, nowIso, setAdmin } from '../persistence-sync/store'
import { Btn, Field, LogoBox, Pill, Seg, Sheet, toast, ImagePick } from '../ui-components/ui'
import { download, UFS, todayStr, fmtDate } from '../ui-components/format'
import { syncNow, sbConfigured } from '../persistence-sync/remote'
import { logout, userExpired } from '../auth-setup/auth'
import type { State } from '../../types'

let deferred: (Event & { prompt: () => void }) | null = null
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e as never })
const Block = ({ n, t, children }: { n: number; t: string; children: React.ReactNode }) => <section className="border-t border-silver/25 pt-3 mt-3"><div className="text-xs text-silver font-extrabold uppercase tracking-wider mb-2">{n} · {t}</div>{children}</section>

export function MenuDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = useStore(); const u = currentUser(); const co = s.companies.find(c => c.id === s.activeCompanyId); const cl = s.clients.find(c => c.id === s.activeClientId)
  const [train, setTrain] = useState(false); const [txt, setTxt] = useState(''); const [sug, setSug] = useState(false); const [print, setPrint] = useState('')
  const [standalone, setStandalone] = useState(false); const [busy, setBusy] = useState(false)
  useEffect(() => { setStandalone(matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true) }, [open])
  const dias = u?.validade && u.validade !== 'vitalicio' ? Math.ceil((new Date(u.validade + 'T00:00:00').getTime() - new Date(todayStr() + 'T00:00:00').getTime()) / 864e5) : null
  const nav = (n: string, a?: string) => { onClose(); go(n, a) }
  function importJson(f: File) { f.text().then(t => { try { const j = JSON.parse(t) as State; if (j.v !== 2) throw new Error('Arquivo não é um backup LocalShelf 2.0'); const cur = getState(); replaceState({ ...cur, ...j, admin: cur.admin, deviceId: cur.deviceId, session: cur.session, users: cur.users.length ? cur.users : j.users }); toast('Backup importado') } catch (e) { toast((e as Error).message, 'err') } }) }
  return <><Sheet open={open} onClose={onClose} title="Menu">
    <Block n={1} t="Identidade & Licença"><div className="flex items-center gap-3"><div className="flex-1 min-w-0"><div className="font-semibold truncate">{u?.nome || 'Admin'}</div><div className="text-xs text-silver-muted truncate">{u?.profile?.cargo || '—'} · {u?.equipe || s.profile?.equipe || '—'}</div></div>
      {u && <button onClick={() => nav('profile')}><Pill tone={u.validade === 'vitalicio' ? 'ok' : dias == null ? 'silver' : dias < 0 || userExpired(u) ? 'crit' : dias <= 3 ? 'warn' : 'ok'}>{u.validade === 'vitalicio' ? 'Vitalício' : u.validade ? (dias! < 0 ? 'vencida' : dias + 'd · ' + fmtDate(u.validade)) : 'sem validade'}</Pill></button>}</div></Block>
    <Block n={2} t="Contexto rápido">
      <Field label="Empresa ativa (troca sem logout)"><select value={s.activeCompanyId || ''} onChange={e => update(x => { x.activeCompanyId = e.target.value })}><option value="">—</option>{s.companies.map(c => <option key={c.id} value={c.id}>{c.fantasia || c.razao}</option>)}</select></Field>
      <div className="flex gap-2 flex-wrap"><Btn small kind="ghost" disabled={!co} onClick={() => nav('company-edit', co?.id)}>Editar atual</Btn><Btn small kind="ghost" onClick={() => nav('company-edit', 'new')}>Nova empresa</Btn><Btn small kind="ghost" onClick={() => nav('companies')}>Todas</Btn></div></Block>
    <Block n={3} t="Colaboração & Evolução"><div className="flex gap-2 flex-wrap"><Btn small kind="ghost" onClick={() => { setTxt(''); setTrain(true) }}>🧠 Treinar o Guardião</Btn><Btn small kind="ghost" onClick={() => { setTxt(''); setPrint(''); setSug(true) }}>💡 Sugerir melhoria</Btn></div></Block>
    <Block n={4} t="Nuvem, Backup & Instalação">
      <div className="flex items-center gap-2 mb-2"><Pill tone={sbConfigured() ? 'ok' : 'warn'}>{sbConfigured() ? 'Supabase configurado' : 'Supabase não configurado'}</Pill>{s.queue.length > 0 && <Pill tone="warn">{s.queue.length} na fila</Pill>}{s.lastSync && <span className="text-[11px] text-silver-muted">últ. {new Date(s.lastSync).toLocaleTimeString('pt-BR')}</span>}</div>
      <div className="flex gap-2 flex-wrap"><Btn small disabled={busy} onClick={async () => { setBusy(true); const r = await syncNow(); toast(r.msg, r.ok ? 'ok' : 'warn'); setBusy(false) }}>☁️ Sincronizar agora</Btn>
        <Btn small kind="ghost" onClick={() => { const { admin, ...rest } = getState(); void admin; download(`localshelf-backup-${todayStr()}.json`, JSON.stringify({ ...rest, admin: undefined }, null, 1)) }}>Exportar JSON</Btn>
        <label className="pill !px-3 !py-1.5 cursor-pointer">Importar JSON<input type="file" accept=".json" hidden onChange={e => { const f = e.target.files?.[0]; if (f) importJson(f); e.target.value = '' }} /></label>
        {!standalone && <Btn small kind="silver" onClick={() => deferred ? deferred.prompt() : toast('No Chrome: menu ⋮ → “Instalar app”. No iPhone: Compartilhar → Tela de Início.', 'warn')}>📲 Instalar App</Btn>}</div>
      <p className="text-[11px] text-silver-muted mt-2">O JSON leva dados e cadastros; fotos HD ficam no aparelho (IndexedDB) e sobem só via Supabase Storage.</p></Block>
    <Block n={5} t="Preferências & Sessão">
      <Field label="Tema"><Seg value={s.theme} onChange={v => { update(x => { x.theme = v }); document.documentElement.classList.toggle('light', v === 'light') }} options={[{ v: 'dark', l: 'Escuro' }, { v: 'light', l: 'Claro' }]} /></Field>
      <Field label="Idioma"><Seg value={s.lang} onChange={v => update(x => { x.lang = v })} options={[{ v: 'pt', l: 'PT-BR' }, { v: 'en', l: 'EN' }, { v: 'es', l: 'ES' }]} /></Field>
      <Field label="UF ativa"><select value={s.uf} onChange={e => update(x => { x.uf = e.target.value })}>{UFS.map(x => <option key={x}>{x}</option>)}</select></Field>
      <Field label="Alertas de validade (dias, do maior ao menor)"><input className="mono" defaultValue={s.settings.alertDays.join(' / ')} onBlur={e => { const a = e.target.value.split(/[^0-9]+/).filter(Boolean).map(Number).sort((p, q) => q - p).slice(0, 4); if (a.length === 4) update(x => { x.settings.alertDays = a }); else toast('Informe 4 números, ex.: 20 / 15 / 10 / 5', 'warn') }} /></Field>
      <label className="flex items-center gap-2 mb-3 text-sm"><input type="checkbox" checked={s.settings.voice} onChange={e => update(x => { x.settings.voice = e.target.checked })} />Som, vibração e voz do Guardião</label>
      <div className="flex gap-2 flex-wrap"><Btn small kind="ghost" onClick={() => { onClose(); go('admin-login') }}>🔐 Acesso Admin (Master)</Btn><Btn small kind="danger" onClick={() => { onClose(); logout() }}>Sair</Btn></div></Block>
  </Sheet>
  <Sheet open={train} onClose={() => setTrain(false)} title="Treinar o Guardião"><p className="text-sm text-silver-muted mb-2">Ensine uma gíria ou regra do campo. Vai para a fila do Admin; só vale para todos depois de aprovada.</p><textarea rows={4} value={txt} onChange={e => setTxt(e.target.value)} placeholder="ex.: “fechada” = caixa lacrada; “ponta” = produto na ponta da gôndola" /><div className="mt-3"><Btn disabled={!txt.trim()} onClick={() => { update(x => { x.rules = [{ id: uid(), at: nowIso(), txt: txt.trim(), status: 'fila' }, ...x.rules] }, 'rules'); setTrain(false); toast('Enviado à fila do Admin') }}>Enviar</Btn></div></Sheet>
  <Sheet open={sug} onClose={() => setSug(false)} title="Sugerir melhoria"><textarea rows={4} value={txt} onChange={e => setTxt(e.target.value)} placeholder="O que melhorar no app?" /><div className="mt-3"><ImagePick label="Anexar print (opcional)" value={print} onChange={setPrint} max={900} /></div><Btn disabled={!txt.trim()} onClick={() => { update(x => { x.sugestoes = [{ id: uid(), at: nowIso(), txt: txt.trim() + (print ? ' [com print]' : '') }, ...x.sugestoes] }, 'sugestoes'); setSug(false); toast('Sugestão registrada') }}>Enviar</Btn></Sheet></>
}
export { setAdmin }
