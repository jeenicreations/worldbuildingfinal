/**
 * Encodes an uploaded image into high-resolution (up to 4K / 3840px) crisp JPEG
 * while automatically keeping individual payload sizes cloud-sync safe (< ~280 KB)
 * so Aadhaar digits and Staff Face Photos remain razor-sharp on zoom without failing Firestore/Sheets sync.
 */
function encodeCrispHighResDataUrl(
  canvas: HTMLCanvasElement,
  maxBytes = 285 * 1024
): string {
  const qualities = [0.92, 0.86, 0.78, 0.68];
  for (const q of qualities) {
    const dataUrl = canvas.toDataURL('image/jpeg', q);
    if (dataUrl.length <= maxBytes) return dataUrl;
  }

  // If a massive 4K texture is still larger than maxBytes, scale down slightly keeping HD sharpness
  let currentCanvas = canvas;
  for (const factor of [0.75, 0.55]) {
    const scaled = document.createElement('canvas');
    scaled.width = Math.max(800, Math.round(canvas.width * factor));
    scaled.height = Math.max(600, Math.round(canvas.height * factor));
    const ctx = scaled.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, scaled.width, scaled.height);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(canvas, 0, 0, scaled.width, scaled.height);
      currentCanvas = scaled;
      const attempt = currentCanvas.toDataURL('image/jpeg', 0.82);
      if (attempt.length <= maxBytes) return attempt;
    }
  }

  return currentCanvas.toDataURL('image/jpeg', 0.76);
}

/**
 * Validates and prepares an uploaded Staff Face Photo (JPEG, PNG, WebP)
 * at high resolution (up to 2160px square) so face recognition and zoom previews stay razor-sharp.
 */
export async function compressFacePhoto(file: File): Promise<string> {
  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
  if (!allowedTypes.includes(file.type)) {
    throw new Error('Only JPEG, PNG, or WebP photo files are allowed.');
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read photo file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        const targetSize = Math.min(2160, Math.max(480, minSide));

        const canvas = document.createElement('canvas');
        canvas.width = targetSize;
        canvas.height = targetSize;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'));
          return;
        }

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, targetSize, targetSize);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, targetSize, targetSize);

        resolve(encodeCrispHighResDataUrl(canvas, 240 * 1024));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Preserves crisp up-to-4K (3840px) resolution for Aadhaar Front & Back card photos
 * so every digit, QR code, and text character is razor-sharp when viewed or zoomed.
 */
export async function compressDocumentPhoto(file: File): Promise<string> {
  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
  if (!allowedTypes.includes(file.type)) {
    throw new Error('Only JPEG, PNG, or WebP photo files are allowed.');
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read document photo.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const maxDim = 3840; // Up to 4K resolution
        const scale =
          Math.max(img.width, img.height) > maxDim
            ? maxDim / Math.max(img.width, img.height)
            : 1;
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'));
          return;
        }

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, width, height);

        resolve(encodeCrispHighResDataUrl(canvas, 285 * 1024));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
