import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { mkdir, readFile, rm, writeFile } from 'fs/promises';
import { dirname, resolve, sep } from 'path';

/**
 * Private file storage for payment receipts. Files are never served directly; they are only
 * returned by an authorised API endpoint.
 *
 * This version writes to local disk (UPLOAD_DIR, default ./uploads). Local disk is lost on hosts with an
 * ephemeral filesystem (for example Render free tier), so for production swap the three methods below for
 * an S3-compatible bucket such as Cloudflare R2. Callers only use save/read/remove with a string key.
 */
@Injectable()
export class StorageService {
  private readonly root: string;

  constructor(config: ConfigService) {
    this.root = resolve(config.get<string>('UPLOAD_DIR') ?? 'uploads');
  }

  private resolveKey(key: string) {
    const full = resolve(this.root, key);
    if (!full.startsWith(this.root + sep)) throw new Error('Invalid storage key');
    return full;
  }

  async save(key: string, data: Buffer) {
    const full = this.resolveKey(key);
    await mkdir(dirname(full), { recursive: true });
    await writeFile(full, data, { flag: 'wx' });
  }

  read(key: string): Promise<Buffer> {
    return readFile(this.resolveKey(key));
  }

  async remove(key: string) {
    try {
      await rm(this.resolveKey(key), { force: true });
    } catch {
      /* best effort */
    }
  }
}
