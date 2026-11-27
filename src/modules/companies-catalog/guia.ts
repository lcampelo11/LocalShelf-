import * as XLSX from 'xlsx'
import { uid } from '../persistence-sync/store'
import { norm, digits } from '../ui-components/format'
import { askAI, hasAI, parseJSON } from '../guardiao-ai/ai'
import type { Sku } from '../../types'

export interface GuiaRow { ean: string; nome: string; priority: boolean; qtdCx: number | null; gramatura: string; marca: string; thumb?: string }
const pick = (row: Record<string, unknown>, keys: string[]) => { for (const k of Object.keys(row)) { const nk = norm(k); if (keys.some(x => nk.includes(x))) return row[k] } return '' }
const truthy = (v: unknown) => /^(1|s|sim|x|true|yes|prior|core|sim)/i.test(String(v ?? '').trim())

export async function readTable(file: File): Promise<Record<string, unknown>[]> {
  const buf = await file.arrayBuffer(); const wb = XLSX.read(buf, { type: 'array' }); const ws = wb.Sheets[wb.SheetNames[0]]
  return XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' })
}
export async function parseGuia(file: File): Promise<GuiaRow[]> {
  if (/\.(xlsx|xls|csv|tsv|txt)$/i.test(file.name) || file.type.includes('sheet') || file.type.includes('csv')) {
    const rows = await readTable(file)
    return rows.map(r => ({ ean: digits(String(pick(r, ['ean', 'barras', 'codigo']))), nome: String(pick(r, ['descri', 'produto', 'nome', 'item'])).trim(), priority: truthy(pick(r, ['prior', 'core', 'foco'])), qtdCx: Number(pick(r, ['cx', 'caixa', 'embal'])) || null, gramatura: String(pick(r, ['gram', 'peso', 'quant', 'volume'])), marca: String(pick(r, ['marca'])) })).filter(r => r.ean || r.nome)
  }
  // PDF / foto: exige IA com visão
  if (!hasAI('ocr')) throw new Error('PDF/foto precisam de uma chave de IA (Admin → Cofre Multi-API, rota Visual/OCR). Use planilha (.xlsx/.csv) ou configure a IA.')
  const { fileToDataUrl, compressImage } = await import('../persistence-sync/idb')
  const data = file.type.startsWith('image/') ? await compressImage(file, 2000, 0.85) : await fileToDataUrl(file)
  const r = await askAI('ocr', 'Você extrai tabelas de Guias de Execução de varejo. Responda só JSON.', 'Liste os produtos do documento como JSON: {"itens":[{"ean":"","nome":"","prioritario":false,"qtdCx":null,"gramatura":"","marca":""}]}. NÃO invente: campo ausente = "" ou null. prioritario=true só se o documento marcar o item como foco/prioritário/core.', [data], true)
  const j = parseJSON<{ itens: { ean?: string; nome?: string; prioritario?: boolean; qtdCx?: number | null; gramatura?: string; marca?: string }[] }>(r.text)
  return (j.itens || []).map(i => ({ ean: digits(i.ean || ''), nome: (i.nome || '').trim(), priority: !!i.prioritario, qtdCx: i.qtdCx || null, gramatura: i.gramatura || '', marca: i.marca || '' })).filter(r => r.ean || r.nome)
}
export interface Diverg { row: GuiaRow; sku: Sku; campos: string[] }
/** Cruza guia × catálogo. Retorna: iguais/novos aplicáveis direto + divergências que exigem pergunta. */
export function cruzar(skus: Sku[], rows: GuiaRow[]) {
  const novos: GuiaRow[] = [], diverg: Diverg[] = [], marcar: { id: string; priority: boolean; qtdCx?: number }[] = []
  for (const r of rows) {
    const s = skus.find(x => (r.ean && x.ean === r.ean) || (!r.ean && norm(x.nome) === norm(r.nome)))
    if (!s) { novos.push(r); continue }
    const campos: string[] = []
    if (r.nome && norm(r.nome) !== norm(s.nome)) campos.push('nome')
    if (r.qtdCx && s.qtdCx && r.qtdCx !== s.qtdCx) campos.push('Qtd/Cx')
    if (r.gramatura && s.gramatura && norm(r.gramatura) !== norm(s.gramatura)) campos.push('gramatura')
    marcar.push({ id: s.id, priority: r.priority, qtdCx: !s.qtdCx && r.qtdCx ? r.qtdCx : undefined })
    if (campos.length) diverg.push({ row: r, sku: s, campos })
  }
  return { novos, diverg, marcar }
}
export const rowToSku = (r: GuiaRow, marca: string): Sku => ({ id: uid(), nome: r.nome || r.ean, marca: r.marca || marca, categoria: '', ean: r.ean, gramatura: r.gramatura, qtdCx: r.qtdCx, priority: r.priority, active: true, origem: 'guia', thumb: r.thumb })
/** Recorte de miniatura 120x120 a partir de uma imagem (para guia fotográfico). */
export function cropThumb(dataUrl: string, x: number, y: number, w: number, h: number): Promise<string> {
  return new Promise(res => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = c.height = 120; c.getContext('2d')!.drawImage(i, x, y, w, h, 0, 0, 120, 120); res(c.toDataURL('image/jpeg', 0.8)) }; i.src = dataUrl })
}
