import { gw, masterToken, groupToken } from '../persistence-sync/remote'
import { logoDeUrl } from './catalogSearch'
import { norm } from '../ui-components/format'

export interface LibItem { id: string; nome: string; aliases: string[]; tipo: 'industria' | 'rede'; cnpj_raiz: string | null; site: string | null; segmento: string | null; logo_url: string | null; fonte: string | null }
let cache: LibItem[] | null = null; let at = 0
const tok = () => masterToken() || groupToken()
export async function libList(force = false): Promise<LibItem[]> {
  if (cache && !force && Date.now() - at < 5 * 60000) return cache
  const t = tok(); if (!t) return cache || []
  const r = await gw<{ items: LibItem[] }>('lib_list', { token: t }); cache = r.items; at = Date.now(); return cache
}
const key = (s: string) => norm(s).replace(/\b(ltda|sa|s a|eireli|do brasil|brasil|comercio|industria|atacadista|supermercados?|hipermercados?|grupo)\b/g, '').replace(/\s+/g, ' ').trim()
/** Procura na biblioteca por nome/apelido (e raiz de CNPJ, se informada). */
export async function libFind(...nomes: (string | undefined)[]): Promise<LibItem | undefined> {
  const l = await libList().catch(() => [] as LibItem[]); const q = nomes.filter(Boolean).map(n => key(n!)).filter(x => x.length >= 3)
  for (const it of l) { const ks = [it.nome, ...it.aliases].map(key); if (q.some(n => ks.some(k => k && (k === n || n.startsWith(k + ' ') || k.startsWith(n + ' '))))) return it }
  return undefined
}
export async function libFindCnpj(cnpj: string): Promise<LibItem | undefined> { const raiz = cnpj.replace(/\D/g, '').slice(0, 8); if (raiz.length < 8) return undefined; return (await libList().catch(() => [] as LibItem[])).find(i => i.cnpj_raiz === raiz) }
/** Baixa a logo da biblioteca como data URL (fica salva no app, funciona offline). */
export async function libLogo(it: LibItem): Promise<string | null> { if (!it.logo_url) return null; try { return await logoDeUrl(it.logo_url) } catch { return null } }
export async function libSave(p: { id?: string; nome: string; aliases?: string[]; tipo?: 'industria' | 'rede'; cnpj?: string; site?: string; segmento?: string; logo?: string; fonte?: string }) { await gw('lib_save', { token: masterToken(), ...p }); cache = null }
export async function libDelete(id: string) { await gw('lib_delete', { token: masterToken(), id }); cache = null }

// ---------- Wikidata: logo oficial grátis (propriedade P154) ----------
const WD = 'https://www.wikidata.org/w/api.php'
export async function wikidataLogo(nome: string): Promise<{ label: string; url: string; site?: string } | null> {
  const s = await (await fetch(`${WD}?action=wbsearchentities&search=${encodeURIComponent(nome)}&language=pt&uselang=pt&limit=6&type=item&format=json&origin=*`)).json()
  const ids: string[] = (s.search || []).map((x: { id: string }) => x.id); if (!ids.length) return null
  const e = await (await fetch(`${WD}?action=wbgetentities&ids=${ids.join('|')}&props=claims|labels&languages=pt|en&format=json&origin=*`)).json()
  const k = key(nome)
  for (const id of ids) {
    const ent = e.entities?.[id]; const f = ent?.claims?.P154?.[0]?.mainsnak?.datavalue?.value as string | undefined; if (!f) continue
    const label: string = ent.labels?.pt?.value || ent.labels?.en?.value || ''
    const lk = key(label); if (!(lk === k || lk.startsWith(k) || k.startsWith(lk))) continue
    const site = ent.claims?.P856?.[0]?.mainsnak?.datavalue?.value as string | undefined
    return { label, url: 'https://commons.wikimedia.org/wiki/Special:FilePath/' + encodeURIComponent(f) + '?width=500', site }
  }
  return null
}

export const SEED_INDUSTRIAS = ['PepsiCo', 'Nestlé', 'Mondelez', 'Ambev', 'Coca-Cola', 'Unilever', 'Procter & Gamble', 'Kraft Heinz', 'Danone', 'Colgate-Palmolive', 'Johnson & Johnson', 'Kellogg\'s', 'Mars', 'Ferrero', 'BRF', 'JBS', 'Marfrig', 'Heineken', 'Diageo', 'Pernod Ricard', 'Reckitt', 'Kimberly-Clark', 'Grupo Bimbo', 'M. Dias Branco', 'Camil', 'Natura', 'Hypera', 'Seara', 'Sadia', 'Vigor', 'Aurora', 'Piracanjuba', 'Tirolez', 'Bauducco', 'Cacau Show', 'Arcor', 'Ypê', 'Beiersdorf', 'L\'Oréal', 'Raízen']
export const SEED_REDES = ['Carrefour', 'Assaí Atacadista', 'Atacadão', 'Pão de Açúcar', 'Extra', 'Sam\'s Club', 'Makro', 'Walmart', 'Prezunic', 'Supermercados Guanabara', 'Mundial', 'Zona Sul', 'Mateus Supermercados', 'Savegnago', 'Angeloni', 'Bretas', 'DMA Distribuidora', 'Oba Hortifruti', 'St Marche', 'Condor Super Center', 'Muffato', 'Super Nosso', 'Epa Supermercados', 'Big Bompreço', 'Magazine Luiza', 'Casas Bahia', 'Ponto Frio', 'Americanas', 'Lojas Colombo', 'Fast Shop', 'Leroy Merlin', 'Drogasil', 'Raia Drogasil', 'Pague Menos', 'Panvel', 'Drogaria São Paulo', 'Pacheco', 'Lojas Renner', 'C&A', 'Riachuelo', 'Havan', 'Kalunga', 'Dia Supermercados', 'Tenda Atacado', 'Giga Atacado', 'Spani Atacadista', 'Hirota', 'Sonda', 'Super Muffato', 'Grupo Pão de Açúcar']
