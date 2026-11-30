import { getSupabaseClient } from '@/lib/supabase';

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_FILE_BYTES = 2 * 1024 * 1024; // 2 MB per Section 5.3 rule 6
const MAX_DIMENSION_PX = 1200;

/**
 * Resizes and compresses an image file in the browser using HTML5 Canvas so it
 * stays well under 2 MB while preserving crisp product photos.
 */
async function compressImageInBrowser(file: File): Promise<Blob> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read image file'));
      el.src = objectUrl;
    });

    const scale = Math.min(1, MAX_DIMENSION_PX / Math.max(img.width, img.height));
    const targetW = Math.max(1, Math.round(img.width * scale));
    const targetH = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/webp', 0.82),
    );
    if (!blob) throw new Error('Could not compress image');
    return blob;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Validates, resizes, gives a random UUID filename, and uploads a product photo
 * to Supabase Storage under `product-photos/<shopId>/<uuid>.webp`.
 */
export async function uploadProductPhoto(shopId: string, file: File): Promise<string> {
  if (!ALLOWED_MIME_TYPES.has(file.type)) {
    throw new Error('Only JPG, PNG, and WebP images are allowed.');
  }

  const supabase = getSupabaseClient();
  if (!supabase) {
    throw new Error('Supabase is not configured.');
  }

  const compressed = await compressImageInBrowser(file);
  if (compressed.size > MAX_FILE_BYTES) {
    throw new Error(
      'Image is still larger than 2 MB after compression. Please pick a smaller photo.',
    );
  }

  const randomName = `${crypto.randomUUID()}.webp`;
  const storagePath = `${shopId}/${randomName}`;

  const { error } = await supabase.storage.from('product-photos').upload(storagePath, compressed, {
    contentType: 'image/webp',
    cacheControl: '31536000',
    upsert: false,
  });

  if (error) {
    throw new Error('Could not upload photo. Only owner or shop manager can upload photos.');
  }

  const { data } = supabase.storage.from('product-photos').getPublicUrl(storagePath);
  return data.publicUrl;
}

/**
 * Validates, compresses, and uploads a shop logo image to Supabase Storage under
 * `product-photos/<shopId>/logo-<uuid>.webp`.
 */
export async function uploadShopLogo(shopId: string, file: File): Promise<string> {
  if (!ALLOWED_MIME_TYPES.has(file.type)) {
    throw new Error('Only JPG, PNG, and WebP images are allowed.');
  }

  const supabase = getSupabaseClient();
  if (!supabase) {
    throw new Error('Supabase is not configured.');
  }

  const compressed = await compressImageInBrowser(file);
  if (compressed.size > MAX_FILE_BYTES) {
    throw new Error(
      'Image is still larger than 2 MB after compression. Please pick a smaller photo.',
    );
  }

  const storagePath = `${shopId}/logo-${crypto.randomUUID()}.webp`;
  const { error } = await supabase.storage.from('product-photos').upload(storagePath, compressed, {
    contentType: 'image/webp',
    cacheControl: '31536000',
    upsert: false,
  });

  if (error) {
    throw new Error('Could not upload shop logo. Only the owner with 2FA can update shop logos.');
  }

  const { data } = supabase.storage.from('product-photos').getPublicUrl(storagePath);
  return data.publicUrl;
}
