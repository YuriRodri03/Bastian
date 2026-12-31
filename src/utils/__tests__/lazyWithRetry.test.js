import { describe, it, expect } from 'vitest';
import { isChunkLoadError } from '../lazyWithRetry';

describe('lazyWithRetry — Detecção de erro de chunk após deploy', () => {
  it('identifica erro padrão do Vite quando o servidor devolve HTML para um chunk antigo', () => {
    expect(
      isChunkLoadError(
        new TypeError('Failed to fetch dynamically imported module: https://usebastian.vercel.app/assets/BastianStage-lGPajHVV.js')
      )
    ).toBe(true);

    expect(
      isChunkLoadError(new Error('Expected a JavaScript-or-Wasm module script but the server responded with a MIME type of "text/html".'))
    ).toBe(true);

    expect(isChunkLoadError(new Error('Importing a module script failed.'))).toBe(true);
  });

  it('não confunde erros normais de lógica com erro de chunk', () => {
    expect(isChunkLoadError(new Error('Cannot read properties of undefined'))).toBe(false);
    expect(isChunkLoadError(null)).toBe(false);
  });
});
