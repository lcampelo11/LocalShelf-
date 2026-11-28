import { getState, update, nowIso, replaceState, isAdminOn } from './store'
import type { State } from '../../types'

const DEF_URL = 'https://nhpcbxaynaodnfkliqjz.supabase.co'
const DEF_KEY = 'sb_publishable_tgtgsqNgOtWJbY7STFQDjg_0zusp9PU'
/** Remove espaços, quebras de linha e aspas coladas junto com a chave/URL. */
export const cleanKey = (v: string) => v.replace(/[\s"'“”]/g, '')
export const cleanUrl = (v: string) => v.replace(/[\s"'“”]/g, '').replace(/\/+$/, '').replace(/\/rest\/v1$/, '')
export const validSbUrl = (v: string) => /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(cleanUrl(v))
const ls = { get: (k: string) => { try { return localStorage.getItem(k) || '' } catch { return '' } }, set: (k: string, v: string) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k) } catch { /* ignora */ } } }
const ss = { get: (k: string) => { try { return sessionStorage.getItem(k) || '' } catch { return '' } }, set: (k: string, v: string) => { try { v ? sessionStorage.setItem(k, v) : sessionStorage.removeItem(k) } catch { /* ignora */ } } }
/** Todo acesso ao banco passa pela função "ls" no servidor (o banco em si está fechado). */
export async function gw<T = Record<string, unknown>>(a: string, body: Record<string, unknown> = {}): Promise<T> {
  const cfg = getState().admin.supabase
  const r = await fetch(cleanUrl(cfg.url || DEF_URL) + '/functions/v1/ls', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: cleanKey(cfg.anon || DEF_KEY) }, body: JSON.stringify({ a, ...body }) })
  let j: Record<string, unknown> = {}; try { j = await r.json() } catch { /* corpo vazio */ }
  if (!r.ok) { if (r.status === 401 && ss.get('ls_mt') && a.startsWith('kv')) ss.set('ls_mt', ''); throw new Error(String(j.error || 'Servidor ' + r.status)) }
  return j as T
}
export const groupToken = () => ls.get('ls_gt'); export const groupName = () => ls.get('ls_gn')
export const masterToken = () => ss.get('ls_mt')
export const setMasterToken = (t: string) => ss.set('ls_mt', t)
export const masterGroup = () => ls.get('ls_mg'); export const setMasterGroup = (g: string) => ls.set('ls_mg', g)
export async function joinGroup(code: string) { const r = await gw<{ token: string; nome: string }>('join', { code }); ls.set('ls_gt', r.token); ls.set('ls_gn', r.nome); return r.nome }
export async function gestorLogin(code: string, nome: string, pw: string) { const r = await gw<{ token: string; nome: string }>('gestor_login', { code, nome, pw }); ls.set('ls_gt', r.token); ls.set('ls_gn', r.nome); return r.nome }
export const leaveGroup = () => { ls.set('ls_gt', ''); ls.set('ls_gn', '') }
const tokenNow = () => (isAdminOn() && masterToken()) || groupToken()
export const sbConfigured = () => !!tokenNow()
const isMaster = () => !!(isAdminOn() && masterToken())

export async function kvGet<T = unknown>(key: string): Promise<T | null> {
  const t = tokenNow(); if (!t) throw new Error('Sem acesso: entre com o código do time.')
  return (await gw<{ value: T | null }>('kv_get', { token: t, key, ...(isMaster() ? { group: masterGroup() || 'master' } : {}) })).value
}
export async function kvSet(key: string, value: unknown) {
  const t = tokenNow(); if (!t) throw new Error('Sem acesso: entre com o código do time.')
  await gw('kv_set', { token: t, key, value, ...(isMaster() ? { group: masterGroup() || 'master' } : {}) })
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
export const SCHEMA_SQL = '-- O banco agora é criado e protegido pelo servidor. Nada para rodar.'
