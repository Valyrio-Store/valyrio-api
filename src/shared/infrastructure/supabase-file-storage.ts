import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { FileStorage, UploadedFile } from "../application/file-storage";
import { ExternalServiceError } from "../domain/errors";

export class SupabaseFileStorage implements FileStorage {
  private readonly client: SupabaseClient;

  constructor(url: string, key: string) {
    this.client = createClient(url, key);
  }

  async upload(bucket: string, file: UploadedFile): Promise<string> {
    const extension = path.extname(file.originalName).toLowerCase();
    const filePath = `${Date.now()}-${randomUUID()}${extension}`;

    const { error } = await this.client.storage
      .from(bucket)
      .upload(filePath, file.buffer, { contentType: file.mimeType });

    if (error) {
      throw new ExternalServiceError(`Could not upload file: ${error.message}`);
    }

    return this.client.storage.from(bucket).getPublicUrl(filePath).data.publicUrl;
  }
}
