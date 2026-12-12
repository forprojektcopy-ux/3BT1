import { BLUEPRINT_LIMITS } from './validation';

export function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 960;
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w > h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas wird nicht unterstützt.'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);

        let quality = 0.72;
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        while (
          dataUrl.length > BLUEPRINT_LIMITS.DONATION_IMAGE_MAX_CHARS &&
          quality > 0.3
        ) {
          quality -= 0.12;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }

        if (dataUrl.length > BLUEPRINT_LIMITS.DONATION_IMAGE_MAX_CHARS) {
          reject(new Error('Bild ist auch nach Komprimierung zu groß.'));
          return;
        }
        resolve(dataUrl);
      };
      img.onerror = () => reject(new Error('Bild konnte nicht geladen werden.'));
      img.src = String(ev.target?.result || '');
    };
    reader.onerror = () => reject(new Error('Datei konnte nicht gelesen werden.'));
    reader.readAsDataURL(file);
  });
}
