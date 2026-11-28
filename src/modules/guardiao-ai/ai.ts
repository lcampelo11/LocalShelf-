import { getState } from '../persistence-sync/store'
import type { ApiSlot } from '../../types'

export type Role = 'ocr' | 'busca' | 'guardiao'
export function slotsFor(role: Role): ApiSlot[] {
  const a = getState().admin; const withKey = a.apis.filter(x => x.key.trim())
  const pref = withKey.find(x => x.id === a.routing[role])
  if (a.fallback === 'manual') return pref ? [pref] : []
  return pref ? [pref, ...withKey.filter(x => x !== pref)] : withKey
}
export const PROVIDERS: { v: ApiSlot['provider']; l: string; base: string; model: string }[] = [
  { v: 'gemini', l: 'Google Gemini', base: '', model: 'gemini-2.5-flash' },
  { v: 'anthropic', l: 'Anthropic (Claude)', base: '', model: 'claude-sonnet-5-5' },
  { v: 'openai', l: 'OpenAI (ChatGPT)', base: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
  { v: 'grok', l: 'xAI (Grok)', base: 'https://api.x.ai/v1', model: 'grok-4' },
  { v: 'deepseek', l: 'DeepSeek', base: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
  { v: 'groq', l: 'Groq', base: 'https://api.groq.com/openai/v1', model: 'llama-3.3-70b-versatile' },
  { v: 'mistral', l: 'Mistral', base: 'https://api.mistral.ai/v1', model: 'mistral-large-latest' },
  { v: 'openrouter', l: 'OpenRouter', base: 'https://openrouter.ai/api/v1', model: 'openrouter/auto' },
  { v: 'perplexity', l: 'Perplexity', base: 'https://api.perplexity.ai', model: 'sonar' },
  { v: 'custom', l: 'Outra (compatível OpenAI)', base: '', model: '' },
]
const pv = (s: ApiSlot) => PROVIDERS.find(p => p.v === s.provider)
const modelOf = (s: ApiSlot) => s.model.trim() || auto.get(s.id + s.provider + s.key.slice(-6)) || pv(s)?.model || ''
const auto = new Map<string, string>()
function melhor(prov: ApiSlot['provider'], l: string[]): string {
  const ver = (n: string) => { const m = /(\d+(?:[.-]\d+)?)/.exec(n.replace(/^[a-z-]*?(?=\d)/, '')); return m ? parseFloat(m[1].replace('-', '.')) : 0 }
  const rank = (re: RegExp, bad = /lite|image|tts|live|audio|embed|vision-|thinking|exp|preview|latest$|customtools|robotics|computer|learnlm|gemma|nano/i) => l.filter(x => re.test(x) && !bad.test(x)).sort((a, b) => ver(b) - ver(a))[0]
  if (prov === 'gemini') return rank(/gemini-[\d.]+-flash$/) || rank(/gemini-[\d.]+-flash/) || rank(/gemini-[\d.]+-pro$/) || l[0] || ''
  if (prov === 'anthropic') return rank(/sonnet/) || rank(/claude/) || l[0] || ''
  return pv({ provider: prov } as ApiSlot)?.model || l[0] || ''
}
/** Sem modelo escolhido: pergunta ao provedor quais modelos a chave enxerga e usa o melhor (evita modelo descontinuado). */
async function resolveModel(s: ApiSlot) {
  const k = s.id + s.provider + s.key.slice(-6)
  if (s.model.trim() || auto.has(k) || !['gemini', 'anthropic', 'openai'].includes(s.provider)) return
  try { const m = melhor(s.provider, await discoverModels(s)); if (m) auto.set(k, m) } catch { /* usa o padrão */ }
}
const baseOf = (s: ApiSlot) => s.baseUrl.trim() || pv(s)?.base || ''
async function bad(r: Response, nome: string): Promise<never> {
  let m = ''; try { const j = await r.json(); m = String(j?.error?.message || j?.message || j?.error || '') } catch { /* sem corpo */ }
  throw new Error(`${nome} ${r.status}${m ? ': ' + m.slice(0, 110) : ''}`)
}
export const hasAI = (role: Role) => slotsFor(role).length > 0
const withTimeout = (ms: number) => { const c = new AbortController(); const t = setTimeout(() => c.abort(), ms); return { signal: c.signal, done: () => clearTimeout(t) } }
const b64 = (d: string) => d.replace(/^data:[^;]+;base64,/, ''); const mime = (d: string) => /^data:([^;]+);/.exec(d)?.[1] || 'image/jpeg'

async function callOne(s: ApiSlot, system: string, prompt: string, files: string[], json: boolean, web = false): Promise<string> {
  await resolveModel(s)
  if (web && s.provider !== 'gemini') throw new Error((s.nome || s.provider) + ': sem busca na web')
  const to = withTimeout(getState().admin.timeout * 1000); const model = modelOf(s)
  try {
    if (s.provider === 'gemini') {
      const base = s.baseUrl || 'https://generativelanguage.googleapis.com'
      const parts: unknown[] = [{ text: prompt }, ...files.map(f => ({ inlineData: { mimeType: mime(f), data: b64(f) } }))]
      const r = await fetch(`${base}/v1beta/models/${model}:generateContent?key=${encodeURIComponent(s.key)}`, { method: 'POST', signal: to.signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts }], ...(web ? { tools: [{ google_search: {} }] } : {}), generationConfig: json && !web ? { responseMimeType: 'application/json' } : {} }) })
      if (!r.ok) return bad(r, s.nome || 'Gemini'); const j = await r.json(); return j.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || '').join('') || ''
    }
    if (s.provider === 'anthropic') {
      const content: unknown[] = [...files.map(f => ({ type: mime(f) === 'application/pdf' ? 'document' : 'image', source: { type: 'base64', media_type: mime(f), data: b64(f) } })), { type: 'text', text: prompt }]
      const r = await fetch((s.baseUrl || 'https://api.anthropic.com') + '/v1/messages', { method: 'POST', signal: to.signal, headers: { 'Content-Type': 'application/json', 'x-api-key': s.key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' }, body: JSON.stringify({ model, max_tokens: 4096, system, messages: [{ role: 'user', content }] }) })
      if (!r.ok) return bad(r, s.nome || 'Anthropic'); const j = await r.json(); return j.content?.map((c: { text?: string }) => c.text || '').join('') || ''
    }
    const content: unknown[] = [{ type: 'text', text: prompt }, ...files.filter(f => mime(f).startsWith('image/')).map(f => ({ type: 'image_url', image_url: { url: f } }))]
    const r = await fetch((baseOf(s) || 'https://api.openai.com/v1') + '/chat/completions', { method: 'POST', signal: to.signal, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + s.key }, body: JSON.stringify({ model, messages: [{ role: 'system', content: system }, { role: 'user', content }], ...(json ? { response_format: { type: 'json_object' } } : {}) }) })
    if (!r.ok) return bad(r, s.nome || 'API'); const j = await r.json(); return j.choices?.[0]?.message?.content || ''
  } finally { to.done() }
}
/** Chama IA conforme roteamento do Admin (fallback em cascata ou manual). */
export async function askAI(role: Role, system: string, prompt: string, files: string[] = [], json = false, web = false): Promise<{ text: string; model: string }> {
  const list = slotsFor(role); if (!list.length) throw new Error('Nenhuma chave de IA configurada (Admin → Cofre Multi-API).')
  const erros: string[] = []
  for (const s of list) { try { return { text: await callOne(s, system, prompt, files, json, web), model: s.provider + ':' + modelOf(s) } } catch (e) { erros.push((e as Error).name === 'AbortError' ? (s.nome || s.provider) + ': tempo esgotado' : (e as Error).message) } }
  throw new Error('Todas as IAs falharam → ' + erros.join(' | '))
}
export function parseJSON<T>(t: string): T { const m = /```(?:json)?\s*([\s\S]*?)```/.exec(t); const raw = (m ? m[1] : t).trim(); const i = raw.search(/[\[{]/); return JSON.parse(i > 0 ? raw.slice(i) : raw) }
export async function discoverModels(s: ApiSlot): Promise<string[]> {
  if (!s.key) throw new Error('Informe a chave')
  if (s.provider === 'gemini') { const r = await fetch(`${s.baseUrl || 'https://generativelanguage.googleapis.com'}/v1beta/models?key=${encodeURIComponent(s.key)}&pageSize=100`); if (!r.ok) throw new Error('HTTP ' + r.status); return ((await r.json()).models || []).filter((m: { supportedGenerationMethods?: string[] }) => m.supportedGenerationMethods?.includes('generateContent')).map((m: { name: string }) => m.name.replace('models/', '')) }
  if (s.provider === 'anthropic') { const r = await fetch((s.baseUrl || 'https://api.anthropic.com') + '/v1/models', { headers: { 'x-api-key': s.key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' } }); if (!r.ok) throw new Error('HTTP ' + r.status); return ((await r.json()).data || []).map((m: { id: string }) => m.id) }
  const r = await fetch((baseOf(s) || 'https://api.openai.com/v1') + '/models', { headers: { Authorization: 'Bearer ' + s.key } }); if (!r.ok) throw new Error('HTTP ' + r.status); return ((await r.json()).data || []).map((m: { id: string }) => m.id)
}
