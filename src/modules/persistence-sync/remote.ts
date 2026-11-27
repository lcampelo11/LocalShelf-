import { getState, update, nowIso, replaceState } from './store'
import type { State } from '../../types'

const sb = () => getState().admin.supabase
export const sbConfigured = () => !!(sb().url && sb().anon)
function hdr() { return { apikey: sb().anon, Authorization: 'Bearer ' + sb().anon, 'Content-Type': 'application/json' } }
const base = () => sb().url.replace(/\/$/, '') + '/rest/v1/ls_kv'

export async function kvGet<T = unknown>(key: string): Promise<T | null> {
  const r = await fetch(`${base()}?key=eq.${encodeURIComponent(key)}&select=value`, { headers: hdr() })
  if (!r.ok) throw new Error('Supabase ' + r.status)
  const j = await r.json(); return j[0]?.value ?? null
}
export async function kvSet(key: string, value: unknown) {
  const r = await fetch(`${base()}?on_conflict=key`, { method: 'POST', headers: { ...hdr(), Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ key, value, updated_at: nowIso() }) })
  if (!r.ok) throw new Error('Supabase ' + r.status)
}
/** Dados compartilhados entre aparelhos: usuários, alertas e empresas publicadas. */
export function registrySnapshot() { const s = getState(); return { users: s.users, alerts: s.alerts, published: s.companies.filter(c => c.published) } }
export async function pushRegistry() { if (sbConfigured()) await kvSet('registry', registrySnapshot()) }
export async function pullRegistry(): Promise<boolean> {
  if (!sbConfigured()) return false
  const reg = await kvGet<ReturnType<typeof registrySnapshot>>('registry'); if (!reg) return false
  update(s => {
    const map = new Map(s.users.map(u => [u.id, u]))
    for (const u of reg.users || []) { const l = map.get(u.id); if (!l || (u.status !== l.status) || (u.validade !== l.validade) || (u.senha !== l.senha) || (u.deviceId !== l.deviceId)) map.set(u.id, { ...l, ...u }) }
    s.users = [...map.values()]
    const am = new Map(s.alerts.map(a => [a.id, a])); for (const a of reg.alerts || []) am.set(a.id, { ...am.get(a.id), ...a }); s.alerts = [...am.values()]
    for (const c of reg.published || []) if (!s.companies.find(x => x.id === c.id)) s.companies = [...s.companies, { ...c }]
  })
  return true
}
/** Sincroniza: esvazia a fila offline enviando snapshot do usuário + registro. */
export async function syncNow(): Promise<{ ok: boolean; msg: string }> {
  const s = getState()
  if (!sbConfigured()) return { ok: false, msg: 'Supabase não configurado (Admin → Supabase).' }
  if (!navigator.onLine) return { ok: false, msg: 'Sem internet — a fila continua guardada e envia ao reconectar.' }
  try {
    const uidKey = s.session.userId || 'admin'
    const { users, alerts, ...mine } = s as State & Record<string, unknown>
    void users; void alerts
    await kvSet('state:' + uidKey, { ...mine, admin: undefined })
    await pushRegistry(); await pullRegistry()
    update(x => { x.queue = []; x.lastSync = nowIso() })
    return { ok: true, msg: 'Sincronizado.' }
  } catch (e) { return { ok: false, msg: 'Falha: ' + (e as Error).message } }
}
export async function restoreFromCloud(): Promise<string> {
  const s = getState(); const v = await kvGet<State>('state:' + (s.session.userId || 'admin'))
  if (!v) return 'Nada salvo na nuvem para este usuário.'
  replaceState({ ...s, ...v, admin: s.admin, users: s.users, alerts: s.alerts, deviceId: s.deviceId, session: s.session }); return 'Restaurado da nuvem.'
}
export const SCHEMA_SQL = `-- LocalShelf 2.0 — esquema mínimo
create table if not exists public.ls_kv (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.ls_kv enable row level security;
-- ATENÇÃO: política aberta para a chave anon (uso interno de equipe pequena).
-- Para produção, troque por Supabase Auth + políticas por usuário.
drop policy if exists ls_kv_all on public.ls_kv;
create policy ls_kv_all on public.ls_kv for all to anon using (true) with check (true);
-- Bucket de fotos HD: crie em Storage com o nome configurado no Admin.`
// reenvia fila quando voltar a conexão
window.addEventListener('online', () => { if (getState().queue.length) void syncNow() })
