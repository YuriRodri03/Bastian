// src/services/wakeWordService.js
// Escuta local em standby pela palavra de ativação ("Ei Bastian") via Web Speech API.
// Custo zero de API Gemini enquanto aguarda — só ativa a sessão ao vivo quando ouvir o chamado.

const WAKE_PATTERNS = [
  /\b(ei|oi|ok|hey|fala|acorda|ola)\s+(bastian|sebastian|bastiao|bastiam)\b/i,
  /\bbastian\b/i
];

export const normalizarTextoFala = (texto) =>
  String(texto || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export const contemWakeWord = (transcript) => {
  const limpo = normalizarTextoFala(transcript);
  if (!limpo) return false;
  return WAKE_PATTERNS.some((re) => re.test(limpo));
};

export const isWakeWordSupported = () =>
  typeof window !== 'undefined' &&
  Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);

export class WakeWordListener {
  constructor() {
    this.recognition = null;
    this.active = false;
    this.restartTimer = null;
    this.cooldownUntil = 0;
  }

  start({ onWake, onStatusChange, onError } = {}) {
    if (!isWakeWordSupported()) {
      onError?.('Reconhecimento local "Ei Bastian" não é suportado neste navegador.');
      return false;
    }

    this.stop();
    this.active = true;

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    const rec = new SpeechRec();
    rec.lang = 'pt-BR';
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    this.recognition = rec;

    rec.onstart = () => {
      if (this.active) onStatusChange?.('standby');
    };

    rec.onresult = (event) => {
      if (!this.active || Date.now() < this.cooldownUntil) return;

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = event.results[i]?.[0]?.transcript || '';
        if (contemWakeWord(transcript)) {
          this.cooldownUntil = Date.now() + 4000;
          this.stop();
          onStatusChange?.('triggered');
          onWake?.(transcript.trim());
          return;
        }
      }
    };

    rec.onerror = (event) => {
      const code = event?.error || '';
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        this.active = false;
        onStatusChange?.('off');
        onError?.('Permissão de microfone negada para o modo "Ei Bastian".');
        return;
      }
      // "no-speech" e "aborted" são esperados em escuta contínua — o onend reinicia suavemente
      if (code && code !== 'no-speech' && code !== 'aborted') {
        console.warn('[Bastian WakeWord] Aviso:', code);
      }
    };

    rec.onend = () => {
      if (!this.active) return;
      clearTimeout(this.restartTimer);
      this.restartTimer = setTimeout(() => {
        if (!this.active || this.recognition !== rec) return;
        try {
          rec.start();
        } catch {
          /* já em andamento */
        }
      }, 600);
    };

    try {
      rec.start();
      return true;
    } catch (err) {
      this.active = false;
      onError?.(err?.message || 'Não foi possível iniciar o modo standby.');
      return false;
    }
  }

  stop() {
    this.active = false;
    clearTimeout(this.restartTimer);
    this.restartTimer = null;
    if (this.recognition) {
      const rec = this.recognition;
      this.recognition = null;
      rec.onstart = null;
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.stop();
      } catch {
        /* já parado */
      }
    }
  }
}
