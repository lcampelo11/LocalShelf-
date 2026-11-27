import { getState } from '../persistence-sync/store'
export const WEBHOOK_EVENTS: { id: string; label: string }[] = [
  { id: 'auditoria_finalizada', label: 'Auditoria finalizada' }, { id: 'ruptura_critica', label: 'Ruptura crítica' },
  { id: 'vencimento_7d', label: 'Vencimento < 7 dias' }, { id: 'entrega_confirmada', label: 'Entrega confirmada' }]
export function fireWebhook(event: string, payload: Record<string, unknown>) {
  const url = getState().admin.webhooks[event]; if (!url) return
  const body = JSON.stringify({ event, at: new Date().toISOString(), uf: getState().uf, ...payload })
  const send = () => fetch(url, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain' }, body }).catch(() => { /* offline: descarta silenciosamente */ })
  void send()
}
