/**
 * Unified Formatting Utilities for MT-GRMS Finance Subsystem
 * Follows MT-GRMS_Finance_Redesign_Spec_for_AI.md rules:
 * - Single currency representation: `1.250.000đ` (no VND / VNĐ in output)
 * - Negative amounts use U+2212 minus sign `−`
 * - Date representation: `dd/mm/yyyy`
 */

/**
 * Formats a numeric amount to Vietnamese Dong with suffix 'đ'.
 * Example: 1250000 -> "1.250.000đ", -50000 -> "−50.000đ"
 */
export function formatMoney(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || isNaN(amount)) {
    return '0đ';
  }

  const isNegative = amount < 0;
  const absAmount = Math.abs(Math.round(amount));

  // Format with dot thousand separator
  const formattedAbs = absAmount.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');

  if (isNegative) {
    // U+2212 Minus sign
    return `−${formattedAbs}đ`;
  }
  return `${formattedAbs}đ`;
}

/**
 * Formats a Date object or ISO string to `dd/mm/yyyy`.
 */
export function formatDate(date: string | Date | null | undefined): string {
  if (!date) return '';
  const d = typeof date === 'string' ? new Date(date) : date;
  if (isNaN(d.getTime())) return '';

  const day = d.getDate().toString().padStart(2, '0');
  const month = (d.getMonth() + 1).toString().padStart(2, '0');
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
}
