export function compressImageBase64(base64Str: string, maxDimension: number = 800, quality: number = 0.5): Promise<string> {
  return new Promise((resolve) => {
    // If it's not a data URL or is already small, return it directly
    if (!base64Str || !base64Str.startsWith('data:')) {
      resolve(base64Str);
      return;
    }

    const img = new Image();
    img.src = base64Str;
    img.onload = () => {
      let width = img.width;
      let height = img.height;

      // Only downscale if it exceeds max dimension
      if (width > maxDimension || height > maxDimension) {
        if (width > height) {
          height = Math.round((height * maxDimension) / width);
          width = maxDimension;
        } else {
          width = Math.round((width * maxDimension) / height);
          height = maxDimension;
        }
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(base64Str);
        return;
      }

      // Draw image onto canvas
      ctx.drawImage(img, 0, 0, width, height);
      
      // Compress to JPEG with given quality (0.5 is ideal for balance of readability and low size)
      const compressedBase64 = canvas.toDataURL('image/jpeg', quality);
      resolve(compressedBase64);
    };
    img.onerror = () => {
      resolve(base64Str);
    };
  });
}
