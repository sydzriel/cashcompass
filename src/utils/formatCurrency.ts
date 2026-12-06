/**
 * Formats a numeric value as Malaysian Ringgit with two decimal places
 * and thousands separators (e.g., RM1,000.00, RM39.90, RM471.80).
 */
export function formatRM(
  value: number | string | null | undefined,
  options: {
    showSign?: boolean;
    sign?: '+' | '-' | 'auto';
    spaceAfterPrefix?: boolean;
  } = {}
): string {
  const num = typeof value === 'string' ? parseFloat(value) : Number(value ?? 0);
  const safe = Number.isFinite(num) ? num : 0;
  const abs = Math.abs(safe);

  const formattedNumber = abs.toLocaleString('en-MY', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  const prefix = options.spaceAfterPrefix ? 'RM ' : 'RM';
  let signPrefix = '';

  if (options.sign === '+') {
    signPrefix = '+';
  } else if (options.sign === '-') {
    signPrefix = '-';
  } else if (options.showSign || options.sign === 'auto') {
    if (safe < 0) signPrefix = '-';
    else if (options.showSign && safe > 0) signPrefix = '+';
  } else if (safe < 0) {
    signPrefix = '-';
  }

  return `${signPrefix}${prefix}${formattedNumber}`;
}
