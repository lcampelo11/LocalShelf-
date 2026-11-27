import { useState, useEffect, type ReactNode } from 'react'
import { useStore, useScreen, back, go, activeCompany, activeClient, storageError } from '../persistence-sync/store'
import { LocalShelfLogo, LogoBox, Sphere } from './ui'
import { MenuDrawer } from '../menu/Menu'
import { Guardiao } from '../guardiao-ai/Guardiao'

/** Cabeçalho constante: logo LocalShelf + Empresa ativa + Cliente em atendimento (+ pílula UF). */
export function Shell({ children, title, showBrands = true, hideBack, guardiao }: { children: ReactNode; title?: string; showBrands?: boolean; hideBack?: boolean; guardiao?: boolean }) {
  const s = useStore(); const sc = useScreen(); const [menu, setMenu] = useState(false); const [g, setG] = useState(false)
  const co = activeCompany(), cl = activeClient()
  const [online, setOnline] = useState(navigator.onLine)
  useEffect(() => { const a = () => setOnline(true), b = () => setOnline(false); addEventListener('online', a); addEventListener('offline', b); return () => { removeEventListener('online', a); removeEventListener('offline', b) } }, [])
  return <div className="min-h-full flex flex-col max-w-[480px] mx-auto">
    <header className="sticky top-0 z-40 bg-navy-deep/95 backdrop-blur border-b border-silver/25 px-3 pt-[max(4px,env(safe-area-inset-top))] pb-1.5 no-print">
      <div className="flex items-center gap-2">
        {!hideBack && sc.name !== 'clients' && <button onClick={back} className="text-silver-bright text-xl w-6 h-7 shrink-0" aria-label="Voltar">←</button>}
        <LocalShelfLogo size={22} />
        <div className="flex-1" />
        {s.uf && <span className="px-2.5 py-0.5 rounded-full font-bold text-xs bg-silver/20 border border-silver/70 text-silver-bright">{s.uf}</span>}
        <span title={online ? 'Online' : 'Offline'} className={`w-2.5 h-2.5 rounded-full shrink-0 ${online ? 'bg-ok' : 'bg-warn'}`} />
        <button onClick={() => setMenu(true)} className="w-8 h-7 rounded-lg border border-silver/70 text-silver-bright text-base grid place-items-center shrink-0" aria-label="Menu">☰</button>
      </div>
      {showBrands && (co || cl) && <div className="mt-1.5 flex items-stretch rounded-2xl metal overflow-hidden min-h-[64px]">
        {co && <button className="flex items-center gap-2 min-w-0 flex-1 p-2 text-left" onClick={() => go('companies')}><LogoBox src={co.logo} name={co.fantasia} size={44} /><div className="min-w-0"><div className="text-[10px] text-silver-muted uppercase font-bold tracking-wider">Empresa</div><div className="text-base font-semibold truncate">{co.fantasia}</div></div></button>}
        {co && cl && <span className="w-px bg-silver/25" />}
        {cl && <button className="flex items-center gap-2 min-w-0 flex-[1.4] p-2 justify-end bg-gradient-to-l from-[#1b2f66]/70 to-transparent" onClick={() => go('hub')}><div className="min-w-0 text-right"><div className="text-[10px] text-silver-muted uppercase font-bold tracking-wider">Cliente em atendimento</div><div className="text-base font-extrabold leading-tight">{cl.nome}</div></div><LogoBox src={cl.logo} name={cl.nome} size={52} /></button>}
      </div>}
      {storageError && <div className="mt-2 text-xs bg-crit/20 border border-crit text-crit rounded-lg p-2">{storageError}</div>}
    </header>
    <main className="flex-1 px-3 pt-3 pb-28">{title && <h1 className="font-display font-extrabold text-2xl text-silver-bright mb-3">{title}</h1>}{children}</main>
    {guardiao && <button onClick={() => setG(true)} aria-label="Pergunte ao Guardião" className="neon fixed right-3 bottom-3 z-40 flex items-center gap-2 bg-surface-high metal rounded-full pl-5 pr-2 py-1.5 no-print">
      <span className="text-sm leading-tight font-bold text-left">Pergunte ao<br />Guardião</span><Sphere size={50} /></button>}
    <MenuDrawer open={menu} onClose={() => setMenu(false)} />
    <Guardiao open={g} onClose={() => setG(false)} />
  </div>
}
