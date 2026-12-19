const TARGET_LONG_EDGE = 3840;
export const MAX_PRODUCT_IMAGE_SIZE = 5 * 1024 * 1024;
const OUTPUT_QUALITIES = [0.9, 0.82, 0.74, 0.66, 0.58];
const SHARPEN_AMOUNT = 0.15;

export interface ProductImageResult {
  file: File;
  sourceWidth: number;
  sourceHeight: number;
  outputWidth: number;
  outputHeight: number;
  upscaled: boolean;
}

function canvasToWebp(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      if (blob) resolve(blob);
      else reject(new Error('Could not process this image. Please try another file.'));
    }, 'image/webp', quality);
  });
}

function sharpenImage(context: CanvasRenderingContext2D, width: number, height: number) {
  const image = context.getImageData(0, 0, width, height);
  const pixels = image.data;
  const stride = width * 4;

  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const index = (y * width + x) * 4;
      for (let channel = 0; channel < 3; channel += 1) {
        const center = pixels[index + channel];
        const neighbors =
          pixels[index - 4 + channel] +
          pixels[index + 4 + channel] +
          pixels[index - stride + channel] +
          pixels[index + stride + channel];
        const sharpened = center + SHARPEN_AMOUNT * (4 * center - neighbors);
        pixels[index + channel] = Math.max(0, Math.min(255, sharpened));
      }
    }
  }

  context.putImageData(image, 0, 0);
}

export async function prepareProductImage(file: File): Promise<ProductImageResult> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error('Could not read this image. Please try another file.');
  }

  try {
    const sourceWidth = bitmap.width;
    const sourceHeight = bitmap.height;
    const longestSide = Math.max(sourceWidth, sourceHeight);

    if (longestSide >= TARGET_LONG_EDGE) {
      return {
        file,
        sourceWidth,
        sourceHeight,
        outputWidth: sourceWidth,
        outputHeight: sourceHeight,
        upscaled: false,
      };
    }

    const scale = TARGET_LONG_EDGE / longestSide;
    const outputWidth = Math.round(sourceWidth * scale);
    const outputHeight = Math.round(sourceHeight * scale);
    const canvas = document.createElement('canvas');
    canvas.width = outputWidth;
    canvas.height = outputHeight;

    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('Image processing is unavailable in this browser.');

    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.drawImage(bitmap, 0, 0, outputWidth, outputHeight);
    sharpenImage(context, outputWidth, outputHeight);

    let output: Blob | undefined;
    for (const quality of OUTPUT_QUALITIES) {
      output = await canvasToWebp(canvas, quality);
      if (output.type !== 'image/webp') {
        throw new Error('WebP image processing is not supported in this browser.');
      }
      if (output.size <= MAX_PRODUCT_IMAGE_SIZE) break;
    }
    if (!output || output.size > MAX_PRODUCT_IMAGE_SIZE) {
      throw new Error('The enhanced 4K image is larger than 5 MB. Please use a smaller source image.');
    }

    const filename = `${file.name.replace(/\.[^.]+$/, '') || 'product-image'}.webp`;
    return {
      file: new File([output], filename, { type: 'image/webp', lastModified: Date.now() }),
      sourceWidth,
      sourceHeight,
      outputWidth,
      outputHeight,
      upscaled: true,
    };
  } finally {
    bitmap.close();
  }
}
