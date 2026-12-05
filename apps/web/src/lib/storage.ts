import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';

export interface ImageUploadInput {
  merchantId: string;
  fileName: string;
  contentType: string;
  bytes: Uint8Array;
}

export interface ImageStorageAdapter {
  uploadImage(input: ImageUploadInput): Promise<{ url: string }>;
  deleteImage(url: string): Promise<void>;
}

const ALLOWED_MIME_TYPES = new Map<string, string>([
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
]);

const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

/**
 * Local filesystem storage adapter for development.
 * Replace with Cloudflare R2 adapter in production.
 */
export class LocalDevImageStorageAdapter implements ImageStorageAdapter {
  private readonly baseDir: string;

  constructor(baseDir?: string) {
    this.baseDir = baseDir ?? path.resolve(process.cwd(), 'public', 'uploads');
  }

  async uploadImage(input: ImageUploadInput): Promise<{ url: string }> {
    const ext = ALLOWED_MIME_TYPES.get(input.contentType);
    if (!ext) {
      throw new Error('Unsupported image type. Allowed: JPEG, PNG, WebP.');
    }
    if (input.bytes.byteLength === 0 || input.bytes.byteLength > MAX_IMAGE_BYTES) {
      throw new Error('Image size must be between 1 byte and 5 MB.');
    }

    const safeMerchantId = input.merchantId.replace(/[^a-zA-Z0-9-]/g, '');
    const merchantDir = path.join(this.baseDir, safeMerchantId);
    await mkdir(merchantDir, { recursive: true });

    const objectName = `${randomUUID()}${ext}`;
    const fullPath = path.join(merchantDir, objectName);
    await writeFile(fullPath, input.bytes);

    return { url: `/uploads/${safeMerchantId}/${objectName}` };
  }

  async deleteImage(url: string): Promise<void> {
    if (!url.startsWith('/uploads/')) return;
    const relative = url.replace(/^\/uploads\//, '');
    const fullPath = path.resolve(this.baseDir, relative);
    if (!fullPath.startsWith(this.baseDir)) {
      throw new Error('Invalid image path');
    }
    await unlink(fullPath).catch(() => undefined);
  }
}

export const imageStorage: ImageStorageAdapter = new LocalDevImageStorageAdapter();
