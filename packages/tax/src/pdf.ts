import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

function escapePdfText(input: string): string {
  return input
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

export function generateSimplePdfBuffer(params: {
  title: string;
  subtitle?: string;
  lines: string[];
}): Buffer {
  const pageLines = [params.title];
  if (params.subtitle) {
    pageLines.push(params.subtitle);
  }
  pageLines.push('------------------------------------------------------------------------');
  for (const line of params.lines.slice(0, 52)) {
    pageLines.push(line);
  }

  const contentCommands: string[] = ['BT', '/F1 10 Tf', '40 760 Td', '13 TL'];
  for (let i = 0; i < pageLines.length; i++) {
    const line = escapePdfText(pageLines[i] ?? '');
    if (i === 0) {
      contentCommands.push(`(${line}) Tj`);
    } else {
      contentCommands.push(`T* (${line}) Tj`);
    }
  }
  contentCommands.push('ET');
  const streamContent = contentCommands.join('\n');

  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${Buffer.byteLength(streamContent, 'utf8')} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
  ];

  const header = '%PDF-1.4\n';
  const offsets: number[] = [0];
  let currentOffset = Buffer.byteLength(header, 'utf8');

  for (const obj of objects) {
    offsets.push(currentOffset);
    currentOffset += Buffer.byteLength(obj, 'utf8');
  }

  const xrefOffset = currentOffset;
  const xrefLines = [`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`];
  for (let i = 1; i < offsets.length; i++) {
    xrefLines.push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }

  const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(header + objects.join('') + xrefLines.join('') + trailer, 'utf8');
}

function getStorageRoot(): string {
  return process.env.TAX_PDF_STORAGE_DIR || path.resolve(process.cwd(), '.tax-pdfs');
}

export async function saveTaxPdfLocally(relativePath: string, pdfBuffer: Buffer): Promise<string> {
  const safeRelative = relativePath.replace(/^[/\\]+/, '').replace(/\.\./g, '');
  const fullPath = path.join(getStorageRoot(), safeRelative);
  await mkdir(path.dirname(fullPath), { recursive: true });
  await writeFile(fullPath, pdfBuffer);
  return safeRelative;
}

export async function readTaxPdfLocally(relativePath: string): Promise<Buffer> {
  const safeRelative = relativePath.replace(/^[/\\]+/, '').replace(/\.\./g, '');
  const fullPath = path.join(getStorageRoot(), safeRelative);
  return readFile(fullPath);
}
