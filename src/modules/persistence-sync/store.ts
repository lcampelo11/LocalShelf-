import { useSyncExternalStore } from 'react'
import type { State, Ops, Screen, Client, Company } from '../../types'

const KEY = 'ls2_state'
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)
export const nowIso = () => new Date().toISOString()

export function emptyOps(): Ops { return { lots: [], counts: [], rupturas: [], trocas: [], acoes: [], audits: [], modelos: [], eventos: [] } }
function initial(): State {
  return {
    v: 2, lang: 'pt', uf: '', theme: 'dark', deviceId: uid() + uid(), session: {},
    settings: { alertDays: [20, 15, 10, 5], cobertura: 7, voice: true },
    admin: { apis: Array.from({ length: 5 }, (_, i) => ({ id: 'slot' + i, nome: 'Slot ' + (i + 1), provider: 'gemini' as const, key: '', baseUrl: '', model: '', models: [] })), routing: { ocr: '', busca: '', guardiao: '' }, fallback: 'cascade', timeout: 30, webhooks: {}, supabase: { url: '', anon: '', bucket: 'auditorias-hd' }, multiEmpresa: true },
    users: [], alerts: [], companies: [], clients: [], ops: {}, route: { days: {}, aliases: {} }, queue: [], feedback: [], rules: [], sugestoes: []
  }
}
function load(): State {
  try { const raw = localStorage.getItem(KEY); if (raw) { const s = JSON.parse(raw); const base = initial(); return { ...base, ...s, settings: { ...base.settings, ...s.settings }, admin: { ...base.admin, ...s.admin }, route: { ...base.route, ...s.route } } } } catch { /* corrompido: recomeça */ }
  return initial()
}
let state: State = load()
let screen: Screen = { name: state.session.userId ? 'clients' : 'login' }
let stack: Screen[] = []
let adminUnlocked = false
const subs = new Set<() => void>()
let version = 0
let saveTimer: number | undefined
export let storageError = ''

function persist() {
  window.clearTimeout(saveTimer)
  saveTimer = window.setTimeout(() => {
    try { localStorage.setItem(KEY, JSON.stringify(state)); storageError = '' } catch (e) { storageError = 'Armazenamento cheio — exporte um backup e limpe fotos temporárias.' ; emit() }
  }, 120)
}
function emit() { version++; subs.forEach(f => f()) }
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }

export function useStore(): State { useSyncExternalStore(subscribe, () => version); return state }
export function useScreen(): Screen { useSyncExternalStore(subscribe, () => version); return screen }
export const getState = () => state
export const isAdmin = () => adminUnlocked
export function useAdminFlag() { useSyncExternalStore(subscribe, () => version); return adminUnlocked }
export const isAdminOn = () => adminUnlocked
export function setAdmin(v: boolean) { adminUnlocked = v; emit() }

/** Atualiza o estado e enfileira sync (fila offline). */
export function update(fn: (s: State) => void, syncKey?: string) {
  fn(state); state = { ...state }
  if (syncKey) state.queue = [...state.queue.filter(q => q.key !== syncKey), { id: uid(), at: nowIso(), key: syncKey }]
  persist(); emit()
}
export function replaceState(s: State) { state = s; persist(); emit() }

export function go(name: string, arg?: string) { stack.push(screen); screen = { name, arg }; window.scrollTo(0, 0); emit() }
export function replace(name: string, arg?: string) { screen = { name, arg }; window.scrollTo(0, 0); emit() }
export function back() { const p = stack.pop(); screen = p || { name: state.session.userId ? 'clients' : 'login' }; window.scrollTo(0, 0); emit() }
export function resetNav(name: string) { stack = []; screen = { name }; emit() }
window.addEventListener('popstate', () => back())

export function opsOf(clientId: string): Ops { return state.ops[clientId] || emptyOps() }
export function updateOps(clientId: string, fn: (o: Ops) => void) {
  update(s => { const o = { ...emptyOps(), ...(s.ops[clientId] || {}) }; fn(o); s.ops = { ...s.ops, [clientId]: o } }, 'ops:' + clientId)
}
export function logEvento(clientId: string, tipo: string, txt: string) {
  updateOps(clientId, o => { o.eventos = [{ id: uid(), at: nowIso(), tipo, txt }, ...o.eventos].slice(0, 500) })
}
export const activeCompany = (): Company | undefined => state.companies.find(c => c.id === state.activeCompanyId)
export const activeClient = (): Client | undefined => state.clients.find(c => c.id === state.activeClientId)
export function currentUser() { return state.users.find(u => u.id === state.session.userId) }
