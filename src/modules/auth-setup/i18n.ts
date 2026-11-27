import { getState } from '../persistence-sync/store'
const D: Record<string, Record<'pt' | 'en' | 'es', string>> = {
  welcome: { pt: 'Bem-vindo', en: 'Welcome', es: 'Bienvenido' },
  language: { pt: 'Idioma', en: 'Language', es: 'Idioma' },
  state: { pt: 'Estado (UF)', en: 'State (UF)', es: 'Estado (UF)' },
  gps: { pt: 'Detectar por GPS', en: 'Detect via GPS', es: 'Detectar por GPS' },
  continue: { pt: 'Continuar', en: 'Continue', es: 'Continuar' },
  user: { pt: 'Usuário', en: 'User', es: 'Usuario' },
  admin: { pt: 'Admin', en: 'Admin', es: 'Admin' },
  enter: { pt: 'Entrar', en: 'Sign in', es: 'Entrar' },
  password: { pt: 'Senha', en: 'Password', es: 'Contraseña' },
  clients: { pt: 'Clientes', en: 'Clients', es: 'Clientes' },
  stores: { pt: 'Lojas', en: 'Stores', es: 'Tiendas' },
  save: { pt: 'Salvar', en: 'Save', es: 'Guardar' },
  back: { pt: 'Voltar', en: 'Back', es: 'Volver' },
  route: { pt: 'Meu Roteiro', en: 'My Route', es: 'Mi Ruta' },
  ask: { pt: 'Pergunte ao Guardião', en: 'Ask the Guardian', es: 'Pregunta al Guardián' },
}
export const t = (k: string) => D[k]?.[getState().lang] ?? D[k]?.pt ?? k
