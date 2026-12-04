/**
 * Các hàm thuần hỗ trợ đối soát ngân hàng Napas 247 (VietQR), định dạng nội dung chuyển khoản,
 * định dạng tiền tệ/thời gian cục bộ và validate số tiền chi trả / tạm ứng phiếu lương.
 */
import { VIETNAM_BANKS } from '../../../../supplier/lib/vietQrHelper';

export function isBankMatchedInVietnamBanks(bankNameInput?: string): boolean {
  if (!bankNameInput || !bankNameInput.trim()) return false;
  const input = bankNameInput.trim().toLowerCase();
  if (
    VIETNAM_BANKS.some(
      (b) =>
        b.code.toLowerCase() === input ||
        b.bin === input ||
        b.shortName.toLowerCase() === input ||
        b.name.toLowerCase() === input
    )
  ) {
    return true;
  }
  if (
    VIETNAM_BANKS.some(
      (b) =>
        input.includes(b.shortName.toLowerCase()) ||
        b.shortName.toLowerCase().includes(input) ||
        input.includes(b.name.toLowerCase()) ||
        b.name.toLowerCase().includes(input)
    )
  ) {
    return true;
  }
  const words = input.split(/[\s\-_,.]+/);
  return VIETNAM_BANKS.some((b) => words.includes(b.code.toLowerCase()));
}

export function formatVietQrDescription(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^A-Za-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 50);
}

export function getLocalDateTimeInputValue(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function formatPaymentAmount(num?: number): string {
  return Math.round(num || 0).toLocaleString('en-US');
}

export function validatePayslipPayment(params: {
  isAdvanceMode: boolean;
  isBatchMode: boolean;
  parsedAmount: number;
  currentPayable: number;
}): string | null {
  const { isAdvanceMode, isBatchMode, parsedAmount, currentPayable } = params;

  if (parsedAmount <= 0) {
    return isAdvanceMode
      ? 'Vui lòng nhập số tiền tạm ứng lớn hơn 0.'
      : 'Vui lòng nhập số tiền chi lớn hơn 0.';
  }

  if (isAdvanceMode) {
    if (currentPayable <= 0) {
      return 'Nhân viên chưa có tiền lương đã làm được khả dụng để tạm ứng.';
    }
    if (parsedAmount > currentPayable) {
      return `Số tiền tạm ứng (${formatPaymentAmount(parsedAmount)}đ) không được vượt quá tiền lương đã làm được còn lại (${formatPaymentAmount(currentPayable)}đ).`;
    }
    return null;
  }

  if (!isBatchMode && parsedAmount > currentPayable) {
    return `Số tiền chi (${formatPaymentAmount(parsedAmount)}đ) không được vượt quá số tiền trong phiếu lương (${formatPaymentAmount(currentPayable)}đ).`;
  }

  return null;
}
