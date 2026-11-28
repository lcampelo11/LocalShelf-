import { getState, update, uid, nowIso, setAdmin, go, replace, resetNav } from '../persistence-sync/store'
import { hash, deviceName, todayStr } from '../ui-components/format'
import { pushRegistry, pullRegistry, gw, setMasterToken } from '../persistence-sync/remote'
import { alarmEstridente } from '../ui-components/sound'
import type { User } from '../../types'

export const masterStatus = async () => (await gw<{ hasMaster: boolean }>('status')).hasMaster
export async function createMaster(pw: string) { const r = await gw<{ token: string }>('master_setup', { pw }); setMasterToken(r.token); setAdmin(true) }
export async function verifyMaster(pw: string) { const r = await gw<{ token: string }>('master_login', { pw }); setMasterToken(r.token); setAdmin(true); return true }

export async function requestAccess(f: { nome: string; tel: string; empresa: string; equipe: string }) {
  const s = getState()
  if (s.users.some(u => u.tel === f.tel && u.status !== 'bloqueado')) throw new Error('Já existe solicitação/usuário com esse telefone/matrícula.')
  const u: User = { id: uid(), nome: f.nome, tel: f.tel, empresa: f.empresa, equipe: f.equipe, senha: await hash('pw:0000'), status: 'pendente', deviceId: s.deviceId, device: deviceName(), validade: '', criadoEm: nowIso() }
  update(x => { x.users = [...x.users, u]; x.myUserId = u.id })
  try { await pushRegistry() } catch { /* offline: sobe depois */ }
  return u
}
export const userExpired = (u: User) => !!u.validade && u.validade !== 'vitalicio' && u.validade < todayStr() && !(u.temp && u.temp >= todayStr())

export type LoginResult = { ok: true } | { ok: false; reason: string; blockedDevice?: boolean }
export async function loginUser(tel: string, pw: string): Promise<LoginResult> {
  try { await pullRegistry() } catch { /* offline */ }
  const s = getState(); const u = s.users.find(x => x.tel === tel.trim())
  if (!u) return { ok: false, reason: 'Usuário não encontrado. Solicite acesso.' }
  if (u.status === 'pendente') return { ok: false, reason: 'Acesso aguardando aprovação do Admin.' }
  if (u.status === 'bloqueado') return { ok: false, reason: 'Acesso bloqueado pelo Admin.' }
  if ((await hash('pw:' + pw)) !== u.senha) return { ok: false, reason: 'Senha incorreta.' }
  if (userExpired(u)) return { ok: false, reason: 'Licença vencida. Peça renovação ao Admin.' }
  const tempOk = !!u.temp && u.temp >= todayStr()
  if (u.deviceId !== s.deviceId && !tempOk) {
    const a = { id: uid(), userId: u.id, nome: u.nome, deviceId: s.deviceId, device: deviceName(), at: nowIso() }
    update(x => { x.alerts = [...x.alerts, a] }); try { await pushRegistry() } catch { /* */ }
    return { ok: false, blockedDevice: true, reason: 'Este usuário já está vinculado a outro aparelho. O Admin foi alertado.' }
  }
  update(x => { x.session = { userId: u.id }; x.myUserId = u.id; x.profile = u.profile })
  resetNav(u.onboarded ? 'clients' : 'onboarding'); return { ok: true }
}
export function logout() { setAdmin(false); update(s => { s.session = {} }); resetNav('login') }
export { go, replace }

export function adminAction(alertId: string, action: 'migrar' | 'temp' | 'bloquear') {
  update(s => {
    const a = s.alerts.find(x => x.id === alertId); if (!a) return
    const u = s.users.find(x => x.id === a.userId)
    if (u) {
      if (action === 'migrar') { u.deviceId = a.deviceId; u.device = a.device }
      if (action === 'temp') { const d = new Date(); d.setDate(d.getDate() + 2); u.temp = d.toISOString().slice(0, 10) }
      if (action === 'bloquear') u.status = 'bloqueado'
    }
    a.done = action; s.users = [...s.users]; s.alerts = [...s.alerts]
  })
  void pushRegistry().catch(() => {})
}
let lastAlarm = 0
export function checkAlertsAlarm() { const n = getState().alerts.filter(a => !a.done).length; if (n && Date.now() - lastAlarm > 15000) { lastAlarm = Date.now(); alarmEstridente() } return n }

/** MODO TESTE (temporário): entra como usuário sem aprovação/UF, para navegar por todas as telas. Remover na versão fechada. */
export function enterTestMode(nome = 'Modo Teste') {
  const id = nome === 'Administrador' ? 'admin-app' : 'teste'
  update(x => {
    let u = x.users.find(v => v.id === id)
    if (!u) { u = { id, nome, tel: id, empresa: '', equipe: '', senha: '', status: 'ativo', deviceId: x.deviceId, device: 'teste', validade: '', onboarded: true, criadoEm: nowIso() } as User; x.users.push(u) }
    if (!x.uf) x.uf = 'RJ'
    x.session = { userId: u.id }; x.myUserId = u.id
  })
  resetNav('clients')
}
