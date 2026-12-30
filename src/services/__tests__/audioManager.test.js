import { describe, it, expect } from 'vitest';
import { estimarPitch } from '../audioManager';

const gerarSenoide = (freqHz, sampleRate = 16000, length = 1024, amplitude = 0.5) => {
  const buf = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    buf[i] = amplitude * Math.sin((2 * Math.PI * freqHz * i) / sampleRate);
  }
  return buf;
};

describe('estimarPitch', () => {
  it('retorna null para silêncio', () => {
    const silencio = new Float32Array(1024);
    expect(estimarPitch(silencio, 16000)).toBeNull();
  });

  it('estima corretamente a frequência fundamental de voz grave (~130 Hz)', () => {
    const resultado = estimarPitch(gerarSenoide(130), 16000);
    expect(resultado).not.toBeNull();
    expect(resultado.pitchHz).toBeGreaterThan(126);
    expect(resultado.pitchHz).toBeLessThan(134);
  });

  it('estima corretamente a frequência fundamental de voz aguda (~240 Hz)', () => {
    const resultado = estimarPitch(gerarSenoide(240), 16000);
    expect(resultado).not.toBeNull();
    expect(resultado.pitchHz).toBeGreaterThan(235);
    expect(resultado.pitchHz).toBeLessThan(245);
  });
});
