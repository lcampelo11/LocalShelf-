export type Lang = 'pt' | 'en' | 'es'
export interface Sku { id: string; nome: string; marca: string; categoria: string; ean: string; gramatura: string; qtdCx: number | null; priority: boolean; thumb?: string; active: boolean; origem: 'web' | 'guia' | 'manual' }
export interface Company { id: string; razao: string; fantasia: string; cnpj: string; endereco: string; segmento: string; url: string; logo?: string; extras: string[]; skus: Sku[]; published?: boolean }
export interface Contact { id: string; nome: string; cargo: string; tel: string; whats: boolean }
export interface MixItem { skuId: string; active: boolean; plu: string }
export type Perfil = 'Vizinhança' | 'Super' | 'Hiper' | 'Atacadista' | 'Atacarejo'
export interface Client { id: string; nome: string; rede: string; cnpj: string; razao: string; endComercial: string; endDocas: string; lat?: number; lng?: number; perfil: Perfil; checkouts: string; extras: string[]; logo?: string; contatos: Contact[]; mix: Record<string, MixItem[]>; freq: number[]; pluQueue: { code: string; desc: string }[] }
export interface Lot { id: string; skuId: string; lote: string; venc: string; qtd: number; closed?: { at: string; desfecho: string } }
export interface Count { id: string; skuId: string; at: string; caixas: number; avulsas: number; units: number; kind: 'contagem' | 'entrega'; ref?: string }
export interface Ruptura { id: string; skuId: string; tipo: 'total' | 'virtual'; at: string; resolvedAt?: string }
export interface Troca { id: string; skuId: string; qtd: number; motivo: string; at: string; origem: 'manual' | 'validade' }
export interface Acao { id: string; tipo: 'Encarte' | 'Sazonal' | 'Rebaixa' | 'Ponto Extra'; nome: string; ini: string; fim: string; boost: number; skuIds: string[] }
export interface Audit { id: string; at: string; photos: string[]; presentes: string[]; ausentes: string[]; falhas: string[]; score: number; modo: 'ia' | 'manual'; modelo?: string }
export interface ModeloOp { id: string; at: string; photo?: string; cabem: number; total: number; pct: number }
export interface Evento { id: string; at: string; tipo: string; txt: string }
export interface Ops { pedido?: Record<string, number>; lots: Lot[]; counts: Count[]; rupturas: Ruptura[]; trocas: Troca[]; acoes: Acao[]; audits: Audit[]; modelos: ModeloOp[]; eventos: Evento[] }
export type DelStatus = 'rota' | 'total' | 'parcial' | 'nao'
export interface RouteItem { id: string; nomeOrig: string; cnpj?: string; endereco?: string; lat?: number; lng?: number; clientId?: string; via?: string; status: DelStatus; items: { skuId: string; caixas: number }[]; nota?: string }
export interface Profile { nome: string; matricula: string; cargo: string; equipe: string; gerente: string; supervisor: string; lojas: string }
export interface User { id: string; nome: string; tel: string; empresa: string; equipe: string; senha: string; status: 'pendente' | 'ativo' | 'bloqueado'; deviceId: string; device: string; validade: string; temp?: string; profile?: Profile; onboarded?: boolean; criadoEm: string }
export interface DeviceAlert { id: string; userId: string; nome: string; deviceId: string; device: string; at: string; done?: string }
export interface ApiSlot { id: string; nome: string; provider: 'gemini' | 'openai' | 'anthropic' | 'grok' | 'deepseek' | 'groq' | 'mistral' | 'openrouter' | 'perplexity' | 'custom'; key: string; baseUrl: string; model: string; models: string[] }
export interface Feedback { id: string; at: string; q: string; a: string; ok: boolean; nota?: string }
export interface Rule { id: string; at: string; txt: string; status: 'fila' | 'publicada' | 'rejeitada' }
export interface SyncItem { id: string; at: string; key: string }
export interface State {
  v: 2; lang: Lang; uf: string; theme: 'dark' | 'light'; deviceId: string; myUserId?: string; session: { userId?: string }
  settings: { alertDays: number[]; cobertura: number; voice: boolean }
  admin: { masterHash?: string; apis: ApiSlot[]; routing: { ocr: string; busca: string; guardiao: string }; fallback: 'cascade' | 'manual'; timeout: number; webhooks: Record<string, string>; supabase: { url: string; anon: string; bucket: string }; multiEmpresa: boolean }
  users: User[]; alerts: DeviceAlert[]; profile?: Profile
  companies: Company[]; activeCompanyId?: string; clients: Client[]; activeClientId?: string
  ops: Record<string, Ops>
  route: { days: Record<string, RouteItem[]>; aliases: Record<string, string> }
  queue: SyncItem[]; feedback: Feedback[]; rules: Rule[]; lastSync?: string; sugestoes: { id: string; at: string; txt: string }[]
}
export type Screen = { name: string; arg?: string }
