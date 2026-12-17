import {
  MAX_PATIENT_DOCUMENT_BYTES,
  ProcessedDocumentImage,
} from '../../models/patient-document.models';

export interface ImageDocumentProcessOptions {
  maxWidth?: number;
  quality?: number;
  maxBytes?: number;
  filter?: string;
}

export function computeTargetDimensions(
  width: number,
  height: number,
  maxWidth = 1200,
): { width: number; height: number } {
  const safeW = Math.max(1, Math.round(width));
  const safeH = Math.max(1, Math.round(height));
  if (safeW <= maxWidth) {
    return { width: safeW, height: safeH };
  }
  const ratio = maxWidth / safeW;
  return {
    width: maxWidth,
    height: Math.max(1, Math.round(safeH * ratio)),
  };
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

function applyPixelGrayscaleContrast(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  contrast = 1.35,
  brightness = 1.05,
): void {
  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;
  for (let i = 0; i < data.length; i += 4) {
    // Rec. 709 luminance
    const gray = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
    const bright = gray * brightness;
    const contrasted = (bright - 128) * contrast + 128;
    const clamped = Math.max(0, Math.min(255, Math.round(contrasted)));
    data[i] = clamped;
    data[i + 1] = clamped;
    data[i + 2] = clamped;
  }
  ctx.putImageData(imageData, 0, 0);
}

async function loadDrawableImage(
  file: Blob,
): Promise<{
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file);
    return {
      source: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      cleanup: () => bitmap.close(),
    };
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('No se pudo decodificar la imagen seleccionada.'));
      el.src = objectUrl;
    });
    return {
      source: img,
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      cleanup: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

export async function processDocumentImage(
  file: Blob,
  options: ImageDocumentProcessOptions = {},
): Promise<ProcessedDocumentImage> {
  const maxWidth = options.maxWidth ?? 1200;
  const quality = options.quality ?? 0.75;
  const maxBytes = options.maxBytes ?? MAX_PATIENT_DOCUMENT_BYTES;
  const filter = options.filter ?? 'grayscale(100%) contrast(1.35) brightness(1.05)';

  const loaded = await loadDrawableImage(file);
  try {
    const target = computeTargetDimensions(loaded.width, loaded.height, maxWidth);
    const canvas = document.createElement('canvas');
    canvas.width = target.width;
    canvas.height = target.height;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('No se pudo inicializar el contexto 2D del navegador.');
    }

    // Fondo blanco para evitar transparencias negras en PNG/WebP al exportar
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, target.width, target.height);

    const supportsFilter = 'filter' in ctx;
    if (supportsFilter) {
      ctx.filter = filter;
    }

    ctx.drawImage(loaded.source, 0, 0, target.width, target.height);

    if (!supportsFilter) {
      applyPixelGrayscaleContrast(ctx, target.width, target.height, 1.35, 1.05);
    }

    const toWebpBlob = (q: number) =>
      new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (result) => {
            if (result) {
              resolve(result);
            } else {
              reject(new Error('No se pudo exportar la imagen optimizada a WebP.'));
            }
          },
          'image/webp',
          q,
        );
      });

    let blob = await toWebpBlob(quality);
    if (blob.size > maxBytes && quality > 0.55) {
      blob = await toWebpBlob(0.55);
    }

    if (blob.size > maxBytes) {
      throw new Error(
        `La imagen procesada (${formatFileSize(blob.size)}) supera el límite máximo de 1.5 MB.`,
      );
    }

    return {
      blob,
      mimeType: 'image/webp',
      originalSizeBytes: file.size,
      processedSizeBytes: blob.size,
      originalWidth: loaded.width,
      originalHeight: loaded.height,
      processedWidth: target.width,
      processedHeight: target.height,
    };
  } finally {
    loaded.cleanup();
  }
}
