export interface CompressImageOptions {
  maxEdge?: number;
  quality?: number;
  background?: string;
}

interface LoadedImage {
  source: CanvasImageSource;
  width: number;
  height: number;
  release: () => void;
}

const MAX_INPUT_BYTES = 25 * 1024 * 1024;

async function loadImage(file: File): Promise<LoadedImage> {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file);
    return {
      source: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      release: () => bitmap.close(),
    };
  }

  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('No se pudo leer la imagen.'));
      img.src = url;
    });
    return {
      source: image,
      width: image.naturalWidth,
      height: image.naturalHeight,
      release: () => URL.revokeObjectURL(url),
    };
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}

export async function fileToDataUrl(file: File, options: CompressImageOptions = {}): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('El archivo elegido no es una imagen.');
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new Error('La imagen supera los 25 MB. Elegí una más liviana.');
  }

  const maxEdge = Math.max(64, options.maxEdge ?? 960);
  const quality = Math.min(0.95, Math.max(0.4, options.quality ?? 0.72));

  const image = await loadImage(file);
  try {
    const scale = Math.min(1, maxEdge / Math.max(image.width, image.height));
    const width = Math.max(1, Math.round(image.width * scale));
    const height = Math.max(1, Math.round(image.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('No se pudo procesar la imagen en este dispositivo.');

    ctx.fillStyle = options.background ?? '#08130f';
    ctx.fillRect(0, 0, width, height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image.source, 0, 0, width, height);

    return canvas.toDataURL('image/jpeg', quality);
  } finally {
    image.release();
  }
}

export const AVATAR_IMAGE_OPTIONS: CompressImageOptions = { maxEdge: 360, quality: 0.74 };
export const MATCH_IMAGE_OPTIONS: CompressImageOptions = { maxEdge: 960, quality: 0.7 };
