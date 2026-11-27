import { useScreen, useStore, replace } from './modules/persistence-sync/store'
import { Login } from './modules/auth-setup/Login'
import { Onboarding } from './modules/auth-setup/Onboarding'
import { Companies, CompanyForm, Catalog } from './modules/companies-catalog/Companies'
import { ClientsHome, ClientForm } from './modules/clients-mix/Clients'
import { MixPlu } from './modules/clients-mix/MixPlu'
import { Hub } from './modules/store-operations/Hub'
import { Dados } from './modules/store-operations/Dados'
import { Validade } from './modules/store-operations/Validade'
import { Estoque } from './modules/store-operations/Estoque'
import { Rupturas } from './modules/store-operations/Rupturas'
import { Pedido } from './modules/store-operations/Pedido'
import { AuditoriaIA } from './modules/store-operations/AuditoriaIA'
import { Historico } from './modules/store-operations/Historico'
import { Modelo } from './modules/store-operations/Modelo'
import { Trocas } from './modules/store-operations/Trocas'
import { ClientSettings } from './modules/store-operations/ClientSettings'
import { Reports } from './modules/reports/Reports'
import { Roteiro } from './modules/logistics-route/Roteiro'
import { Admin, AdminLogin } from './modules/admin/Admin'
import { ToastHost } from './modules/ui-components/ui'
import { useEffect, type ComponentType } from 'react'

const MAP: Record<string, ComponentType> = {
  setup: Login, login: Login, onboarding: () => <Onboarding />, profile: () => <Onboarding edit />, clients: ClientsHome, companies: Companies, 'company-edit': CompanyForm, catalog: Catalog,
  'client-edit': ClientForm, mix: MixPlu, hub: Hub, dados: Dados, validade: Validade, estoque: Estoque, rupturas: Rupturas, pedido: Pedido, 'auditoria-ia': AuditoriaIA, historico: Historico,
  modelo: Modelo, trocas: Trocas, relatorios: Reports, 'config-cliente': ClientSettings, roteiro: Roteiro, admin: Admin, 'admin-login': AdminLogin }
export default function App() {
  const sc = useScreen(); const s = useStore()
  useEffect(() => { document.documentElement.classList.toggle('light', s.theme === 'light') }, [s.theme])
  useEffect(() => { // guarda de rotas: sem uf/sessão volta ao início
    const pub = ['setup', 'login', 'admin', 'admin-login']; if (!s.session.userId && !pub.includes(sc.name)) replace('login') }, [sc.name, s.uf, s.session.userId])
  const C = MAP[sc.name] || Login
  return <><C key={sc.name + (sc.arg || '')} /><ToastHost /></>
}
