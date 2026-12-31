// src/services/hudAudio.js
// Sintetizador leve de micro-sons HUD estilo J.A.R.V.I.S. via Web Audio API (zero arquivos externos).
import { useUiStore } from '../store/useUiStore';

let sharedCtx = null;

const getCtx = () => {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedCtx || sharedCtx.state === 'closed') {
    sharedCtx = new Ctx();
  }
  if (sharedCtx.state === 'suspended') {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
};

const isSoundAllowed = () => {
  try {
    return useUiStore.getState().hudSoundEnabled !== false;
  } catch {
    return true;
  }
};

const playToneSequence = (notes = [], masterGain = 0.08) => {
  if (!isSoundAllowed()) return false;
  try {
    const ctx = getCtx();
    if (!ctx) return false;

    const baseTime = ctx.currentTime;
    notes.forEach(({ freq, delay = 0, duration = 0.14, type = 'sine', gain = masterGain, glideTo = null }) => {
      const osc = ctx.createOscillator();
      const amp = ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(freq, baseTime + delay);
      if (glideTo) {
        osc.frequency.exponentialRampToValueAtTime(glideTo, baseTime + delay + duration);
      }

      amp.gain.setValueAtTime(0.0001, baseTime + delay);
      amp.gain.linearRampToValueAtTime(gain, baseTime + delay + 0.015);
      amp.gain.exponentialRampToValueAtTime(0.0001, baseTime + delay + duration);

      osc.connect(amp);
      amp.connect(ctx.destination);

      osc.start(baseTime + delay);
      osc.stop(baseTime + delay + duration + 0.02);
    });
    return true;
  } catch {
    return false;
  }
};

/** Ativação do Orbe / Wake Word ("Ei Bastian") */
export const playHudActivate = () =>
  playToneSequence([
    { freq: 520, glideTo: 780, delay: 0, duration: 0.11, type: 'sine', gain: 0.075 },
    { freq: 1046.5, delay: 0.07, duration: 0.14, type: 'triangle', gain: 0.055 }
  ]);

/** Confirmação curta após ferramenta executada ou registro salvo */
export const playHudConfirm = () =>
  playToneSequence([
    { freq: 659.25, delay: 0, duration: 0.09, type: 'sine', gain: 0.065 },
    { freq: 987.77, delay: 0.07, duration: 0.13, type: 'sine', gain: 0.065 }
  ]);

/** Lançamento de Protocolo de 1 Comando (tríade futurista ascendente) */
export const playHudProtocol = () =>
  playToneSequence([
    { freq: 440, delay: 0, duration: 0.12, type: 'triangle', gain: 0.07 },
    { freq: 659.25, delay: 0.08, duration: 0.14, type: 'sine', gain: 0.07 },
    { freq: 880, glideTo: 1174.66, delay: 0.16, duration: 0.2, type: 'sine', gain: 0.06 }
  ]);

/** Alerta sutil para avisos críticos ou erros */
export const playHudAlert = () =>
  playToneSequence([
    { freq: 420, delay: 0, duration: 0.11, type: 'triangle', gain: 0.07 },
    { freq: 340, delay: 0.12, duration: 0.15, type: 'triangle', gain: 0.07 }
  ]);
