import { useState } from 'react'
import { useStore, update } from '../persistence-sync/store'
import { Btn, Field, LocalShelfLogo, Seg, toast, Card } from '../ui-components/ui'
import { UFS } from '../ui-components/format'
import { t } from './i18n'

const UF_NAME: Record<string, string> = { Acre: 'AC', Alagoas: 'AL', 'Amapá': 'AP', Amazonas: 'AM', Bahia: 'BA', 'Ceará': 'CE', 'Distrito Federal': 'DF', 'Espírito Santo': 'ES', 'Goiás': 'GO', 'Maranhão': 'MA', 'Mato Grosso': 'MT', 'Mato Grosso do Sul': 'MS', 'Minas Gerais': 'MG', 'Pará': 'PA', 'Paraíba': 'PB', 'Paraná': 'PR', Pernambuco: 'PE', 'Piauí': 'PI', 'Rio de Janeiro': 'RJ', 'Rio Grande do Norte': 'RN', 'Rio Grande do Sul': 'RS', 'Rondônia': 'RO', Roraima: 'RR', 'Santa Catarina': 'SC', 'São Paulo': 'SP', Sergipe: 'SE', Tocantins: 'TO' }
async function detectUF(): Promise<string> {
  const pos = await new Promise<GeolocationPosition>((res, rej) => navigator.geolocation.getCurrentPosition(res, rej, { timeout: 12000 }))
  const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&zoom=5&lat=${pos.coords.latitude}&lon=${pos.coords.longitude}`, { headers: { 'Accept-Language': 'pt-BR' } })
  const j = await r.json(); const st: string = j.address?.state || ''; return UF_NAME[st] || ''
}
export function LangUf() {
  const s = useStore(); const [busy, setBusy] = useState(false)
  return <Card className="mb-3"><Seg value={s.lang} onChange={v => update(x => { x.lang = v })} options={[{ v: 'pt', l: 'PT-BR' }, { v: 'en', l: 'EN' }, { v: 'es', l: 'ES' }]} />
    <div className="flex gap-2 items-center mt-3"><select className="flex-1" value={s.uf} onChange={e => update(x => { x.uf = e.target.value })} aria-label="UF"><option value="">UF / Estado…</option>{UFS.map(u => <option key={u}>{u}</option>)}</select>
      <Btn small kind="ghost" disabled={busy} onClick={async () => { setBusy(true); try { const u = await detectUF(); if (u) { update(x => { x.uf = u }); toast('UF detectada: ' + u) } else toast('Não identifiquei a UF. Escolha manualmente.', 'warn') } catch { toast('GPS indisponível/negado. Escolha manualmente.', 'warn') } setBusy(false) }}>📍 {busy ? '…' : 'GPS'}</Btn></div>
    <p className="text-[11px] text-silver-muted mt-2">A UF trava o contexto regional das buscas.</p></Card>
}
