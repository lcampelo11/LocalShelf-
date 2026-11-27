import { getState } from '../persistence-sync/store'
import type { ApiSlot } from '../../types'

export type Role = 'ocr' | 'busca' | 'guardiao'
export function slotsFor(role: Role): ApiSlot[] {
  const a = getState().admin; const withKey = a.apis.filter(x => x.key.trim() && x.model.trim())
  const pref = withKey.find(x => x.id === a.routing[role])
  if (a.fallback === 'manual') return pref ? [pref] : []
  return pref ? [pref, ...withKey.filter(x => x !== pref)] : withKey
}
export const hasAI = (role: Role) => slotsFor(role).length > 0
const withTimeout = (ms: number) => { const c = new AbortController(); const t = setTimeout(() => c.abort(), ms); return { signal: c.signal, done: () => clearTimeout(t) } }
const b64 = (d: string) => d.replace(/^data:[^;]+;base64,/, ''); const mime = (d: string) => /^data:([^;]+);/.exec(d)?.[1] || 'image/jpeg'

async function callOne(s: ApiSlot, system: string, prompt: string, files: string[], json: boolean): Promise<string> {
  const to = withTimeout(getState().admin.timeout * 1000)
  try {
    if (s.provider === 'gemini') {
      const base = s.baseUrl || 'https://generativelanguage.googleapis.com'
      const parts: unknown[] = [{ text: prompt }, ...files.map(f => ({ inlineData: { mimeType: mime(f), data: b64(f) } }))]
      const r = await fetch(`${base}/v1beta/models/${s.model}:generateContent?key=${encodeURIComponent(s.key)}`, { method: 'POST', signal: to.signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts }], generationConfig: json ? { responseMimeType: 'application/json' } : {} }) })
      if (!r.ok) throw new Error('Gemini ' + r.status); const j = await r.json(); return j.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || '').join('') || ''
    }
    if (s.provider === 'anthropic') {
      const content: unknown[] = [...files.map(f => ({ type: mime(f) === 'application/pdf' ? 'document' : 'image', source: { type: 'base64', media_type: mime(f), data: b64(f) } })), { type: 'text', text: prompt }]
      const r = await fetch((s.baseUrl || 'https://api.anthropic.com') + '/v1/messages', { method: 'POST', signal: to.signal, headers: { 'Content-Type': 'application/json', 'x-api-key': s.key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' }, body: JSON.stringify({ model: s.model, max_tokens: 4096, system, messages: [{ role: 'user', content }] }) })
      if (!r.ok) throw new Error('Anthropic ' + r.status); const j = await r.json(); return j.content?.map((c: { text?: string }) => c.text || '').join('') || ''
    }
    const content: unknown[] = [{ type: 'text', text: prompt }, ...files.filter(f => mime(f).startsWith('image/')).map(f => ({ type: 'image_url', image_url: { url: f } }))]
    const r = await fetch((s.baseUrl || 'https://api.openai.com/v1') + '/chat/completions', { method: 'POST', signal: to.signal, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + s.key }, body: JSON.stringify({ model: s.model, messages: [{ role: 'system', content: system }, { role: 'user', content }], ...(json ? { response_format: { type: 'json_object' } } : {}) }) })
    if (!r.ok) throw new Error('API ' + r.status); const j = await r.json(); return j.choices?.[0]?.message?.content || ''
  } finally { to.done() }
}
/** Chama IA conforme roteamento do Admin (fallback em cascata ou manual). */
export async function askAI(role: Role, system: string, prompt: string, files: string[] = [], json = false): Promise<{ text: string; model: string }> {
  const list = slotsFor(role); if (!list.length) throw new Error('Nenhuma chave de IA configurada (Admin → Cofre Multi-API).')
  let last = ''
  for (const s of list) { try { return { text: await callOne(s, system, prompt, files, json), model: s.provider + ':' + s.model } } catch (e) { last = (e as Error).name === 'AbortError' ? 'Tempo esgotado' : (e as Error).message } }
  throw new Error('IA falhou: ' + last)
}
export function parseJSON<T>(t: string): T { const m = /```(?:json)?\s*([\s\S]*?)```/.exec(t); const raw = (m ? m[1] : t).trim(); const i = raw.search(/[\[{]/); return JSON.parse(i > 0 ? raw.slice(i) : raw) }
export async function discoverModels(s: ApiSlot): Promise<string[]> {
  if (!s.key) throw new Error('Informe a chave')
  if (s.provider === 'gemini') { const r = await fetch(`${s.baseUrl || 'https://generativelanguage.googleapis.com'}/v1beta/models?key=${encodeURIComponent(s.key)}&pageSize=100`); if (!r.ok) throw new Error('HTTP ' + r.status); return ((await r.json()).models || []).filter((m: { supportedGenerationMethods?: string[] }) => m.supportedGenerationMethods?.includes('generateContent')).map((m: { name: string }) => m.name.replace('models/', '')) }
  if (s.provider === 'anthropic') { const r = await fetch((s.baseUrl || 'https://api.anthropic.com') + '/v1/models', { headers: { 'x-api-key': s.key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' } }); if (!r.ok) throw new Error('HTTP ' + r.status); return ((await r.json()).data || []).map((m: { id: string }) => m.id) }
  const r = await fetch((s.baseUrl || 'https://api.openai.com/v1') + '/models', { headers: { Authorization: 'Bearer ' + s.key } }); if (!r.ok) throw new Error('HTTP ' + r.status); return ((await r.json()).data || []).map((m: { id: string }) => m.id)
}
