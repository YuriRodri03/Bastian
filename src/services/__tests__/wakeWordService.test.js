import { describe, it, expect } from 'vitest';
import {
  normalizarTextoFala,
  contemWakeWord,
  isWakeWordSupported
} from '../wakeWordService';

describe('Jarvis 5 — wakeWordService ("Ei Bastian")', () => {
  it('normaliza acentos, caixa e pontuação da transcrição', () => {
    expect(normalizarTextoFala('  Ei, Bástian!! ')).toBe('ei bastian');
  });

  it('reconhece variações naturais da palavra de ativação', () => {
    expect(contemWakeWord('Ei Bastian')).toBe(true);
    expect(contemWakeWord('oi, bástian, tudo bem?')).toBe(true);
    expect(contemWakeWord('ok sebastian abre minhas finanças')).toBe(true);
    expect(contemWakeWord('fala bastião')).toBe(true);
    expect(contemWakeWord('Bastian')).toBe(true);
  });

  it('ignora falas comuns sem a palavra de ativação', () => {
    expect(contemWakeWord('bom dia pessoal')).toBe(false);
    expect(contemWakeWord('preciso revisar o artigo do mestrado')).toBe(false);
    expect(contemWakeWord('')).toBe(false);
    expect(contemWakeWord(null)).toBe(false);
  });

  it('retorna booleano seguro em isWakeWordSupported', () => {
    expect(typeof isWakeWordSupported()).toBe('boolean');
  });
});
