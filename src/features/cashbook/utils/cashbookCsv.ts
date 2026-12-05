import type { LedgerTransaction } from '../types/cashbook.types';

/**
 * Tiện ích xuất danh sách giao dịch Sổ quỹ ra file CSV chuẩn UTF-8 BOM
 * để mở trực tiếp trên Microsoft Excel không bị lỗi font tiếng Việt.
 */
const CSV_HEADERS = [
  'Mã giao dịch',
  'Thời gian',
  'Tài khoản quỹ',
  'Loại bút toán',
  'Loại thu/chi',
  'Đối tượng',
  'Thu (VNĐ)',
  'Chi (VNĐ)',
  'Số dư sau GD (VNĐ)',
  'Diễn giải',
  'Người lập',
  'Trạng thái',
  'Nguồn giao dịch',
];

/** Bọc giá trị chuỗi trong ngoặc kép và escape dấu `"` theo chuẩn RFC 4180. */
function escapeCsvCell(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

/** Chuyển một dòng LedgerTransaction thành một hàng CSV đã tách rõ cột Thu / Chi. */
function formatTransactionCsvRow(tx: LedgerTransaction): string {
  const isReceipt = tx.transactionType === 'RECEIPT';
  const isPayment = tx.transactionType === 'PAYMENT';
  const isAdjustment = tx.transactionType === 'ADJUSTMENT';

  // Bút toán ADJUSTMENT có thể mang dấu dương (thừa quỹ -> Thu) hoặc âm (thiếu quỹ -> Chi)
  const receiptAmount = isReceipt || (isAdjustment && tx.amount > 0) ? Math.abs(tx.amount) : 0;
  const paymentAmount = isPayment || (isAdjustment && tx.amount < 0) ? Math.abs(tx.amount) : 0;
  const statusLabel = tx.isVoided ? 'Đã hủy' : tx.isCompensating ? 'Bút toán đảo' : 'Hợp lệ';

  return [
    escapeCsvCell(tx.transactionCode),
    escapeCsvCell(new Date(tx.createdAt).toLocaleString('vi-VN')),
    escapeCsvCell(tx.accountName),
    escapeCsvCell(tx.transactionType),
    escapeCsvCell(tx.category),
    escapeCsvCell(tx.counterpartyName),
    receiptAmount,
    paymentAmount,
    tx.balanceAfter,
    escapeCsvCell(tx.description),
    escapeCsvCell(tx.createdBy || 'Hệ thống'),
    escapeCsvCell(statusLabel),
    escapeCsvCell(tx.sourceModuleName || 'MANUAL'),
  ].join(',');
}

/**
 * Tạo nội dung file CSV (kèm ký tự BOM `\uFEFF` ở đầu để Excel nhận đúng UTF-8).
 */
export function buildCashbookCsv(transactions: LedgerTransaction[]): string {
  const rows = transactions.map(formatTransactionCsvRow);
  return '\uFEFF' + [CSV_HEADERS.join(','), ...rows].join('\r\n');
}

/**
 * Kích hoạt trình duyệt tải file CSV xuống máy người dùng và dọn dẹp Object URL ngay sau đó.
 */
export function downloadCashbookCsv(transactions: LedgerTransaction[], filename?: string): void {
  const csvContent = buildCashbookCsv(transactions);
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const objectUrl = URL.createObjectURL(blob);

  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename || `so-quy-${new Date().toISOString().slice(0, 10)}.csv`;
  anchor.click();

  URL.revokeObjectURL(objectUrl);
}
