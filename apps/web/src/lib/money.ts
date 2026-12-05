/**
 * Formats integer paise to INR string, e.g. 499900 -> "₹4,999.00"
 */
export function formatInrFromPaise(paise: number): string {
  const isNegative = paise < 0;
  const abs = Math.abs(Math.trunc(paise));
  const rupees = Math.floor(abs / 100);
  const remPaise = abs % 100;
  const formattedRupees = rupees.toLocaleString('en-IN');
  const sign = isNegative ? '-' : '';
  return `${sign}₹${formattedRupees}.${String(remPaise).padStart(2, '0')}`;
}

/**
 * Converts a rupee string/number (e.g. "499.50") to integer paise without floating-point drift.
 */
export function parseRupeesToPaise(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) {
    return null;
  }
  const [wholePart = '0', fracPart = ''] = trimmed.split('.');
  const rupees = Number.parseInt(wholePart, 10);
  const paise = Number.parseInt(fracPart.padEnd(2, '0'), 10);
  const total = rupees * 100 + paise;
  return Number.isSafeInteger(total) && total >= 0 ? total : null;
}
