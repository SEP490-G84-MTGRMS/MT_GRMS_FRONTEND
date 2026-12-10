import type { SelectDropdownOption } from '../../../../components/common';
import type { SePayPaymentMethod } from '../../types/householdTax';

export const INVOICE_SYMBOL_REGEX = /^2C\d{2}[A-Z0-9]{1,6}$/i;
export const TAX_CODE_REGEX = /^(\d{10}(-\d{3})?|\d{12}|\d{13})$/;
export const BUYER_TAX_CODE_REGEX = /^(\d{10}(-\d{3})?|\d{13})$/;
export const CCCD_REGEX = /^\d{12}$/;

/** Maximum character lengths matching backend FluentValidation rules in TaxValidators.cs */
export const TAX_FIELD_MAX_LENGTHS = {
  invoiceSymbol: 10,
  adjustmentReason: 500,
  excludeReason: 300,
  buyerName: 200,
  buyerLegalName: 200,
  buyerTaxCode: 20,
  buyerNationalId: 20,
  buyerAddress: 400,
  buyerEmail: 150,
  buyerPhone: 20,
  buyerCode: 50,
} as const;

/**
 * Replaces the 2-digit year inside a standard HKD invoice symbol (e.g., 2C26MMT -> 2C25MMT)
 * when the invoice date changes year. Returns null if the symbol does not match the 2C{YY}... pattern.
 */
export function syncInvoiceSymbolYear(symbol: string, isoDate: string): string | null {
  const dateMatch = /^(\d{4})-\d{2}-\d{2}$/.exec(isoDate.trim());
  const symbolMatch = /^2C\d{2}([A-Z0-9]{1,6})$/i.exec(symbol.trim());
  if (!dateMatch || !symbolMatch) return null;
  const yy = dateMatch[1].slice(2, 4);
  return `2C${yy}${symbolMatch[1].toUpperCase()}`;
}

export const PAYMENT_METHOD_OPTIONS: ReadonlyArray<SelectDropdownOption & { value: SePayPaymentMethod }> = [
  { value: 'TM', label: 'Tiền mặt' },
  { value: 'CK', label: 'Chuyển khoản' },
  { value: 'TM/CK', label: 'Tiền mặt / Chuyển khoản' },
  { value: 'KHAC', label: 'Hình thức khác' },
];

export function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getFallbackInvoiceSymbol(year = new Date().getFullYear()): string {
  return `2C${String(year % 100).padStart(2, '0')}MMT`;
}

export function parsePaymentMethodCode(raw?: string | null): SePayPaymentMethod | '' {
  const normalized = (raw ?? '').trim().toUpperCase();
  if (normalized === 'TM' || normalized === 'CK' || normalized === 'TM/CK' || normalized === 'KHAC') {
    return normalized;
  }
  return '';
}

export function normalizePaymentMethodCode(raw?: string | null): SePayPaymentMethod {
  return parsePaymentMethodCode(raw) || 'TM';
}

export function formatPaymentMethodLabel(raw?: string | null): string {
  if (!raw) return '—';
  const matched = PAYMENT_METHOD_OPTIONS.find((opt) => opt.value === raw);
  return matched?.label ?? '—';
}
