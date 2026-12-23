const imageTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/bmp'];
export const acceptedImageTypes = imageTypes.join(',');

export async function validateImage(file: File): Promise<string | null> {
  return validateImageType(file) ?? validateImageSize(file) ?? validateImageDimensions(file);
}

function validateImageType(file: File): string | null {
  return imageTypes.includes(file.type) ? null : 'Choose a JPEG, PNG, WebP or BMP image.';
}

function validateImageSize(file: File): string | null {
  return file.size > 0 && file.size <= 5 * 1024 * 1024
    ? null
    : 'Choose a non-empty image up to 5 MB.';
}

async function validateImageDimensions(file: File): Promise<string | null> {
  try {
    const bitmap = await createImageBitmap(file);
    const tooLarge = bitmap.width > 2048 || bitmap.height > 2048;
    bitmap.close();
    return tooLarge ? 'Choose an image up to 2048 x 2048 pixels.' : null;
  } catch {
    return 'This image could not be read.';
  }
}
