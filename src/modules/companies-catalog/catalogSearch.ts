import { getState, uid } from '../persistence-sync/store'
import { norm, digits } from '../ui-components/format'
import type { Sku, Company } from '../../types'

/** Camada 1 — busca real no Open Food Facts (base aberta, com CORS). Sem chute: Qtd/Cx fica null (Pendente). */
export interface SearchReport { found: Sku[]; scanned: number; discardedForeign: number; discardedBrand: number; source: string }
export async function buscarCatalogoWeb(co: Pick<Company, 'fantasia' | 'razao'>, onProgress?: (m: string) => void): Promise<SearchReport> {
  const timeout = getState().admin.timeout * 1000
  const brandName = co.fantasia || co.razao; const brandTokens = norm(brandName).split(' ').filter(t => t.length > 2)
  const ctrl = new AbortController(); const tm = setTimeout(() => ctrl.abort(), timeout)
  const fields = 'code,product_name,product_name_pt,brands,categories,quantity,image_small_url,countries_tags'
  const urls = [
    `https://world.openfoodfacts.org/api/v2/search?brands_tags=${encodeURIComponent(norm(brandName).replace(/ /g, '-'))}&countries_tags_en=brazil&fields=${fields}&page_size=100`,
    `https://br.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(brandName)}&search_simple=1&action=process&json=1&page_size=100&fields=${fields}`
  ]
  const raw: Record<string, unknown>[] = []; let src = ''
  try {
    for (const [i, u] of urls.entries()) {
      onProgress?.(`Fonte ${i + 1}/${urls.length}…`)
      try { const r = await fetch(u, { signal: ctrl.signal }); if (!r.ok) continue; const j = await r.json(); const arr = (j.products || []) as Record<string, unknown>[]; if (arr.length) { raw.push(...arr); src += (src ? ' + ' : '') + 'Open Food Facts #' + (i + 1) } } catch (e) { if ((e as Error).name === 'AbortError') throw new Error('Tempo esgotado (' + getState().admin.timeout + 's). Aumente em Admin → Cofre Multi-API.') }
    }
  } finally { clearTimeout(tm) }
  const seen = new Set<string>(); const found: Sku[] = []; let foreign = 0, brandMiss = 0
  for (const p of raw) {
    const ean = digits(String(p.code || '')); if (seen.has(ean)) continue; seen.add(ean)
    // Trava: só produtos com EAN brasileiro (789/790) e vendidos no Brasil
    const countries = (p.countries_tags as string[] | undefined) || []
    if (!(ean.startsWith('789') || ean.startsWith('790')) || (countries.length && !countries.includes('en:brazil'))) { foreign++; continue }
    // Trava anti-concorrente: a marca do produto precisa conter a marca da empresa
    const brands = norm(String(p.brands || '')); if (!brandTokens.every(t => brands.includes(t))) { brandMiss++; continue }
    const nome = String(p.product_name_pt || p.product_name || '').trim(); if (!nome) continue
    found.push({ id: uid(), nome, marca: String(p.brands || brandName).split(',')[0].trim(), categoria: String(p.categories || '').split(',')[0].trim(), ean, gramatura: String(p.quantity || ''), qtdCx: null, priority: false, thumb: String(p.image_small_url || '') || undefined, active: true, origem: 'web' })
  }
  return { found, scanned: raw.length, discardedForeign: foreign, discardedBrand: brandMiss, source: src || 'nenhuma fonte respondeu' }
}
export async function consultarCnpj(cnpj: string) {
  const d = digits(cnpj); const ctrl = new AbortController(); const tm = setTimeout(() => ctrl.abort(), 15000)
  try {
    const r = await fetch('https://brasilapi.com.br/api/cnpj/v1/' + d, { signal: ctrl.signal })
    if (r.ok) { const j = await r.json(); return { razao: j.razao_social as string, fantasia: (j.nome_fantasia || j.razao_social) as string, endereco: [j.descricao_tipo_de_logradouro, j.logradouro, j.numero, j.bairro, j.municipio, j.uf].filter(Boolean).join(' ').replace(/ ([^ ]+)$/, '/$1'), segmento: (j.cnae_fiscal_descricao || '') as string, cnae: String(j.cnae_fiscal || '') } }
    const r2 = await fetch('https://publica.cnpj.ws/cnpj/' + d, { signal: ctrl.signal }); if (!r2.ok) throw new Error('CNPJ não encontrado')
    const j = await r2.json(); const e = j.estabelecimento || {}
    return { razao: j.razao_social as string, fantasia: (e.nome_fantasia || j.razao_social) as string, endereco: [e.tipo_logradouro, e.logradouro, e.numero, e.bairro, e.cidade?.nome, e.estado?.sigla].filter(Boolean).join(' '), segmento: (e.atividade_principal?.descricao || '') as string, cnae: String(e.atividade_principal?.subclasse || '').replace(/\D/g, '') }
  } finally { clearTimeout(tm) }
}

// Logo provisória: tenta o ícone do site da empresa (deduzido do nome fantasia). Não é a logomarca oficial.
export async function logoProvisoria(nome: string): Promise<string | null> {
  const w = nome.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(x => x && !['ltda', 'sa', 'eireli', 'me', 'epp', 'do', 'da', 'de', 'comercio', 'industria', 'brasil'].includes(x))[0]
  if (!w) return null
  for (const dom of [w + '.com.br', w + '.com']) {
    try {
      const r = await fetch('https://t3.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&url=' + encodeURIComponent('https://' + dom) + '&size=128')
      if (!r.ok) continue
      const b = await r.blob(); if (b.size < 300) continue
      return await new Promise<string>((res, rej) => { const f = new FileReader(); f.onload = () => res(String(f.result)); f.onerror = rej; f.readAsDataURL(b) })
    } catch { /* tenta o próximo */ }
  }
  return null
}

// Baixa uma imagem a partir de um link (direto; se o site bloquear, via proxy de imagens com CORS) e devolve data URL.
export async function logoDeUrl(url: string): Promise<string> {
  const u = url.trim().replace(/^(?!https?:\/\/)/i, 'https://')
  const tentar = async (href: string) => {
    const r = await fetch(href); if (!r.ok) throw new Error('HTTP ' + r.status)
    const b = await r.blob(); if (!b.type.startsWith('image/') || b.size < 200) throw new Error('não é imagem')
    return await new Promise<string>((res, rej) => { const f = new FileReader(); f.onload = () => res(String(f.result)); f.onerror = rej; f.readAsDataURL(b) })
  }
  try { return await tentar(u) } catch { return await tentar('https://wsrv.nl/?w=600&output=png&url=' + encodeURIComponent(u)) }
}

/** Perfil de loja a partir do CNAE principal (fonte oficial da Receita). */
export function perfilPorCnae(cnae: string, razao = ''): 'Vizinhança' | 'Super' | 'Hiper' | 'Atacadista' | 'Atacarejo' | undefined {
  const c = cnae.replace(/\D/g, ''); const r = razao.toLowerCase()
  if (c === '4711301') return 'Hiper'
  if (c === '4711302') return 'Super'
  if (c === '4712100') return 'Vizinhança'
  if (c.startsWith('4639') || c.startsWith('4637') || c.startsWith('4691')) return /atacarej|assa[ií]|atacad/.test(r) ? 'Atacarejo' : 'Atacadista'
  return undefined
}
/** Descobre CNPJ + site da loja pesquisando na web (Gemini com Google Search). Valida o dígito verificador. */
export async function descobrirLoja(nome: string, endereco: string): Promise<{ cnpj?: string; site?: string }> {
  const { askAI, parseJSON } = await import('../guardiao-ai/ai')
  const { validCnpj } = await import('../ui-components/format')
  const r = await askAI('busca', 'Você pesquisa dados públicos de lojas de varejo brasileiras. Responda só JSON.', `Encontre o CNPJ da filial (estabelecimento) e o site oficial desta loja. Loja: "${nome}". Endereço: "${endereco}". Responda apenas {"cnpj":"00.000.000/0000-00","site":"https://..."}. Se não tiver certeza de um campo, deixe "". NÃO invente.`, [], true, true)
  const j = parseJSON<{ cnpj?: string; site?: string }>(r.text)
  return { cnpj: validCnpj(j.cnpj || '') ? j.cnpj : undefined, site: /^https?:\/\//.test(j.site || '') ? j.site : undefined }
}
