export interface UploadedFile {
  originalName: string;
  mimeType: string;
  buffer: Buffer;
}

/** Port for storing public files (product images, avatars). */
export interface FileStorage {
  upload(bucket: string, file: UploadedFile): Promise<string>;
}

export const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/gif", "image/webp"] as const;
