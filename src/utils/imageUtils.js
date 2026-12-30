// src/utils/imageUtils.js
// Utilitários leves para compressão de fotos/prints e captura de frames de vídeo
// (mantém payloads rápidos e leves para Gemini Vision / Gemini Live).

const ALLOWED_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

export const isSupportedImageMime = (mime) => ALLOWED_MIMES.has(String(mime || '').toLowerCase());

/**
 * Extrai o primeiro arquivo de imagem de um ClipboardEvent.clipboardData (Ctrl+V).
 */
export const extractImageFromClipboard = (clipboardData) => {
  const items = clipboardData?.items;
  if (!items) return null;
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (item?.kind === 'file' && isSupportedImageMime(item.type)) {
      return item.getAsFile();
    }
  }
  return null;
};

/**
 * Redimensiona e comprime um File/Blob de imagem em JPEG base64 (sem prefixo data:)
 * + dataUrl para preview imediato na interface.
 */
export const fileToCompressedBase64 = (file, { maxDim = 1280, quality = 0.82 } = {}) =>
  new Promise((resolve, reject) => {
    if (!file) {
      reject(new Error('Nenhum arquivo de imagem fornecido.'));
      return;
    }

    const mime = String(file.type || 'image/jpeg').toLowerCase();
    if (!isSupportedImageMime(mime)) {
      reject(new Error('Formato de imagem não suportado. Use JPG, PNG ou WebP.'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Não foi possível ler a imagem selecionada.'));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onerror = () => reject(new Error('Arquivo de imagem inválido ou corrompido.'));
      img.onload = () => {
        try {
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            const scale = maxDim / Math.max(width, height);
            width = Math.max(1, Math.round(width * scale));
            height = Math.max(1, Math.round(height * scale));
          }

          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);

          const outDataUrl = canvas.toDataURL('image/jpeg', quality);
          const base64 = outDataUrl.split(',')[1] || '';
          resolve({
            mimeType: 'image/jpeg',
            base64,
            previewUrl: outDataUrl,
            width,
            height,
            name: file.name || 'imagem.jpg'
          });
        } catch (err) {
          reject(err);
        }
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });

/**
 * Captura um frame JPEG leve de um elemento <video> ativo (câmera ou tela compartilhada)
 * para envio em tempo real à Gemini Live API.
 */
export const captureVideoFrameBase64 = (videoEl, { maxDim = 768, quality = 0.68 } = {}) => {
  if (!videoEl || videoEl.readyState < 2 || !videoEl.videoWidth || !videoEl.videoHeight) {
    return null;
  }

  let width = videoEl.videoWidth;
  let height = videoEl.videoHeight;
  if (width > maxDim || height > maxDim) {
    const scale = maxDim / Math.max(width, height);
    width = Math.max(1, Math.round(width * scale));
    height = Math.max(1, Math.round(height * scale));
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(videoEl, 0, 0, width, height);

  const outDataUrl = canvas.toDataURL('image/jpeg', quality);
  return outDataUrl.split(',')[1] || null;
};
