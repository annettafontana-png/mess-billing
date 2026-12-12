export const MAX_RECEIPT_BYTES = 5 * 1024 * 1024;

/** Shape of the file multer gives us (memory storage). */
export type UploadedReceipt = { originalname: string; mimetype: string; size: number; buffer: Buffer };

export type ReceiptKind = { mime: string; ext: string };

/** Detect the real file type from its first bytes. The browser-supplied mimetype and filename are never trusted. */
export function detectReceiptType(buf: Buffer): ReceiptKind | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { mime: 'image/jpeg', ext: 'jpg' };
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { mime: 'image/png', ext: 'png' };
  if (buf.length >= 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return { mime: 'image/webp', ext: 'webp' };
  if (buf.length >= 5 && buf.toString('ascii', 0, 5) === '%PDF-') return { mime: 'application/pdf', ext: 'pdf' };
  return null;
}

/** File name for display only: no path parts, no control characters, max 120 characters. */
export function safeDisplayName(name: string): string {
  const base = (name ?? '').split(/[\\/]/).pop() ?? '';
  const cleaned = base.replace(/[\u0000-\u001f\u007f<>:"|?*]/g, '').replace(/\s+/g, ' ').trim();
  return (cleaned || 'receipt').slice(0, 120);
}
