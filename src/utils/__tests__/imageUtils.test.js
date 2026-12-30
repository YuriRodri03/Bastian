import { describe, it, expect } from 'vitest';
import {
  isSupportedImageMime,
  extractImageFromClipboard,
  captureVideoFrameBase64
} from '../imageUtils';

describe('Jarvis 4 — imageUtils', () => {
  it('valida tipos MIME de imagem suportados', () => {
    expect(isSupportedImageMime('image/jpeg')).toBe(true);
    expect(isSupportedImageMime('image/png')).toBe(true);
    expect(isSupportedImageMime('image/webp')).toBe(true);
    expect(isSupportedImageMime('application/pdf')).toBe(false);
    expect(isSupportedImageMime('')).toBe(false);
  });

  it('extrai imagem da área de transferência (Ctrl+V) ignorando texto', () => {
    const fakeFile = { name: 'pix.png', type: 'image/png' };
    const clipboard = {
      items: [
        { kind: 'string', type: 'text/plain', getAsFile: () => null },
        { kind: 'file', type: 'image/png', getAsFile: () => fakeFile }
      ]
    };

    expect(extractImageFromClipboard(clipboard)).toBe(fakeFile);
    expect(extractImageFromClipboard({ items: [] })).toBeNull();
    expect(extractImageFromClipboard(null)).toBeNull();
  });

  it('retorna null em captureVideoFrameBase64 quando o vídeo não está pronto', () => {
    expect(captureVideoFrameBase64(null)).toBeNull();
    expect(captureVideoFrameBase64({ readyState: 1, videoWidth: 640, videoHeight: 480 })).toBeNull();
    expect(captureVideoFrameBase64({ readyState: 3, videoWidth: 0, videoHeight: 0 })).toBeNull();
  });
});
