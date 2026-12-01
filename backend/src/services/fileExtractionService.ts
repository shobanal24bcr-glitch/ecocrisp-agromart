import * as XLSX from 'xlsx';

// ─────────────────────────────────────────────────────────────────────────
// Turns an uploaded file (any of the supported types) into plain text that
// the Gemini-powered admin assistant can then read and turn into structured
// product/news/offer data. Images are handled separately (sent directly to
// Gemini Vision) since there's nothing to "extract" client-side there.
// ─────────────────────────────────────────────────────────────────────────

export const SUPPORTED_DOCUMENT_MIME_TYPES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document', // .docx
  'application/msword', // .doc (best-effort, may not extract cleanly)
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', // .xlsx
  'application/vnd.ms-excel', // .xls
  'text/csv',
  'application/json',
  'text/plain',
]);

export const SUPPORTED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg', 'image/jpg', 'image/png', 'image/webp',
]);

export function isSupportedFile(mimetype: string): boolean {
  return SUPPORTED_DOCUMENT_MIME_TYPES.has(mimetype) || SUPPORTED_IMAGE_MIME_TYPES.has(mimetype);
}

export function isImageFile(mimetype: string): boolean {
  return SUPPORTED_IMAGE_MIME_TYPES.has(mimetype);
}

async function extractPdfText(buffer: Buffer): Promise<string> {
  // Lazy-required: pdf-parse runs a debug self-test on import in some
  // versions when required at the top of the file in certain bundlers.
  const pdfParse = (await import('pdf-parse')).default;
  const result = await pdfParse(buffer);
  return result.text ?? '';
}

async function extractDocxText(buffer: Buffer): Promise<string> {
  const mammoth = await import('mammoth');
  const result = await mammoth.extractRawText({ buffer });
  return result.value ?? '';
}

function extractSpreadsheetText(buffer: Buffer): string {
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  const sheets: string[] = [];
  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    const csv = XLSX.utils.sheet_to_csv(sheet);
    sheets.push(`--- Sheet: ${sheetName} ---\n${csv}`);
  }
  return sheets.join('\n\n');
}

/**
 * Extracts plain text content from a supported non-image file so it can be
 * fed to Gemini for structured data extraction.
 */
export async function extractTextFromFile(buffer: Buffer, mimetype: string, filename: string): Promise<string> {
  try {
    if (mimetype === 'application/pdf') return await extractPdfText(buffer);

    if (
      mimetype === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
      mimetype === 'application/msword'
    ) {
      return await extractDocxText(buffer);
    }

    if (
      mimetype === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
      mimetype === 'application/vnd.ms-excel' ||
      mimetype === 'text/csv'
    ) {
      return extractSpreadsheetText(buffer);
    }

    if (mimetype === 'application/json' || mimetype === 'text/plain') {
      return buffer.toString('utf-8');
    }

    return '';
  } catch (err: any) {
    throw new Error(`Could not read "${filename}": ${err.message ?? 'unsupported or corrupted file'}`);
  }
}
