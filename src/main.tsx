import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
createRoot(document.getElementById('root')!).render(<App />)
if ('serviceWorker' in navigator && location.protocol !== 'file:') window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}))

// Pede ao navegador para não apagar os dados do app por falta de espaço (não impede "Limpar dados do site" manual)
try { navigator.storage?.persist?.() } catch { /* ignora */ }
