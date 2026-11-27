import { getState } from '../persistence-sync/store'
let ctx: AudioContext | null = null
function beep(freq: number, dur: number, at: number, type: OscillatorType = 'square', vol = 0.2) {
  try {
    ctx = ctx || new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)()
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = freq; g.gain.value = vol
    o.connect(g); g.connect(ctx.destination); o.start(ctx.currentTime + at); o.stop(ctx.currentTime + at + dur)
  } catch { /* áudio indisponível */ }
}
export function alarmEstridente() { for (let i = 0; i < 6; i++) { beep(1200, 0.18, i * 0.4); beep(700, 0.18, i * 0.4 + 0.2) } if (navigator.vibrate) navigator.vibrate([300, 100, 300, 100, 300]) }
export function alertaValidade(level: 'warn' | 'crit') { if (!getState().settings.voice) return; if (level === 'crit') { beep(900, 0.15, 0); beep(900, 0.15, 0.25); beep(900, 0.15, 0.5) } else beep(600, 0.25, 0, 'sine'); if (navigator.vibrate) navigator.vibrate(level === 'crit' ? [200, 80, 200] : [120]) }
export function falar(txt: string) { const s = getState(); if (!s.settings.voice || !('speechSynthesis' in window)) return; const u = new SpeechSynthesisUtterance(txt); u.lang = 'pt-BR'; speechSynthesis.cancel(); speechSynthesis.speak(u) }
