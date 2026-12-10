import type { CSSProperties, FC, ReactNode } from 'react';
import type { UserRole } from '../../types/grn.types';
import type { CashAccount } from '../../../cashbook/types/cashbook.types';
import { GrnSupplierCombobox, type GrnSupplierOption } from './GrnSupplierCombobox';
import { GrnDateTimePicker } from './GrnDateTimePicker';

export interface GrnBranchOption {
  id: string;
  label: string;
}

export type GrnCashPaymentMethod = 'CASH' | 'BANK_TRANSFER';

interface GrnFormHeaderCardProps {
  grnNo: string;
  branchId: string;
  branches?: GrnBranchOption[];
  suppliers?: GrnSupplierOption[];
  supplierId?: string;
  supplierName: string;
  receiptTime: string;
  invoiceNo: string;
  subTotal: number;
  discountAmount: number;
  grandTotal: number;
  paidAmount: number;
  paymentMethod: GrnCashPaymentMethod;
  bankAccounts?: CashAccount[];
  cashbookAccountId?: string;
  isLoadingBankAccounts?: boolean;
  bankAccountLoadError?: string | null;
  role: UserRole;
  employeeBranchId?: string;
  readOnly?: boolean;
  onBranchChange: (branchId: string) => void;
  onSupplierSelect?: (supplier: GrnSupplierOption) => void;
  onOpenCreateSupplier?: () => void;
  onReceiptTimeChange?: (val: string) => void;
  onInvoiceNoChange: (val: string) => void;
  onDiscountAmountChange: (val: number) => void;
  onPaidAmountChange: (val: number) => void;
  onPaymentMethodChange: (val: GrnCashPaymentMethod) => void;
  onCashbookAccountChange?: (accountId: string) => void;
  onRetryLoadBankAccounts?: () => void;
}

const controlBase: CSSProperties = {
  width: '100%',
  height: 30,
  padding: '0 8px',
  borderRadius: 6,
  border: '1px solid #cbd5e1',
  fontSize: 12,
  boxSizing: 'border-box',
  outline: 'none',
  minWidth: 0,
};

const InlineFieldRow: FC<{ label: string; children: ReactNode }> = ({ label, children }) => (
  <div
    style={{
      display: 'grid',
      gridTemplateColumns: '118px minmax(0, 1fr)',
      alignItems: 'center',
      gap: 8,
    }}
  >
    <span
      style={{
        fontSize: 12,
        fontWeight: 500,
        color: '#475569',
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
      }}
      title={label}
    >
      {label}
    </span>
    <div style={{ minWidth: 0 }}>{children}</div>
  </div>
);

const formatVnd = (val: number): string =>
  new Intl.NumberFormat('vi-VN').format(Math.round(val || 0));

export const GrnFormHeaderCard: FC<GrnFormHeaderCardProps> = ({
  grnNo,
  branchId,
  branches = [],
  suppliers = [],
  supplierId = '',
  supplierName,
  receiptTime,
  invoiceNo,
  subTotal,
  discountAmount,
  grandTotal,
  paidAmount,
  paymentMethod,
  bankAccounts = [],
  cashbookAccountId = '',
  isLoadingBankAccounts = false,
  bankAccountLoadError = null,
  role,
  employeeBranchId = '',
  readOnly = false,
  onBranchChange,
  onSupplierSelect,
  onOpenCreateSupplier,
  onReceiptTimeChange,
  onInvoiceNoChange,
  onDiscountAmountChange,
  onPaidAmountChange,
  onPaymentMethodChange,
  onCashbookAccountChange,
  onRetryLoadBankAccounts,
}) => {
  const isBranchLocked = readOnly || (role === 'employee' && Boolean(employeeBranchId));
  const debtAmount = Math.max(0, grandTotal - paidAmount);
  const showBankAccountSelector =
    paidAmount > 0 && paymentMethod === 'BANK_TRANSFER' && role !== 'employee';
  const selectedBankAccount = bankAccounts.find((acc) => acc.id === cashbookAccountId) ?? null;
  const isSelectedBankInsufficient =
    showBankAccountSelector &&
    !isLoadingBankAccounts &&
    !bankAccountLoadError &&
    selectedBankAccount !== null &&
    selectedBankAccount.currentBalance < paidAmount;

  return (
    <div
      style={{
        padding: '10px 14px',
        border: '1px solid #e2e8f0',
        borderRadius: 10,
        backgroundColor: '#ffffff',
        boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
        boxSizing: 'border-box',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          fontSize: 12,
          fontWeight: 700,
          color: '#0f172a',
          textTransform: 'uppercase',
          letterSpacing: 0.3,
          paddingBottom: 8,
          marginBottom: 8,
          borderBottom: '1px solid #f1f5f9',
        }}
      >
        <span>Thông tin phiếu nhập hàng</span>
        <span
          style={{
            fontFamily: "'JetBrains Mono', Consolas, monospace",
            fontSize: 11,
            fontWeight: 700,
            color: '#0f766e',
            backgroundColor: '#f0fdfa',
            border: '1px solid #ccfbf1',
            borderRadius: 6,
            padding: '2px 7px',
            textTransform: 'none',
          }}
        >
          {grnNo}
        </span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
        <InlineFieldRow label="Chi nhánh nhận">
          <select
            value={branchId}
            onChange={(e) => onBranchChange(e.target.value)}
            disabled={isBranchLocked}
            style={{
              ...controlBase,
              fontWeight: 600,
              color: '#0f172a',
              backgroundColor: isBranchLocked ? '#f8fafc' : '#ffffff',
              cursor: isBranchLocked ? 'default' : 'pointer',
            }}
          >
            {branches.length === 0 && <option value="">Đang tải...</option>}
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.label}
              </option>
            ))}
          </select>
        </InlineFieldRow>

        <InlineFieldRow label="Nhà cung cấp">
          <GrnSupplierCombobox
            suppliers={suppliers}
            selectedId={supplierId}
            selectedName={supplierName}
            readOnly={readOnly}
            onSelect={(sup) => onSupplierSelect?.(sup)}
            onOpenCreateSupplier={onOpenCreateSupplier}
          />
        </InlineFieldRow>

        <InlineFieldRow label="Ngày / giờ nhập">
          <GrnDateTimePicker
            value={receiptTime}
            onChange={(next) => onReceiptTimeChange?.(next)}
            disabled={readOnly}
          />
        </InlineFieldRow>

        <InlineFieldRow label="Hóa đơn đầu vào">
          <input
            type="text"
            value={invoiceNo}
            onChange={(e) => onInvoiceNoChange(e.target.value)}
            disabled={readOnly}
            placeholder="VD: HD-998822"
            style={{
              ...controlBase,
              color: '#0f172a',
              backgroundColor: readOnly ? '#f8fafc' : '#ffffff',
            }}
          />
        </InlineFieldRow>

        <div style={{ borderTop: '1px dashed #e2e8f0', margin: '2px 0' }} />

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            minHeight: 22,
          }}
        >
          <span style={{ fontSize: 12, fontWeight: 500, color: '#475569' }}>
            Tổng tiền hàng
          </span>
          <span
            style={{
              fontFamily: "'JetBrains Mono', Consolas, monospace",
              fontSize: 13,
              fontWeight: 700,
              color: '#0f172a',
            }}
          >
            {formatVnd(subTotal)} đ
          </span>
        </div>

        <InlineFieldRow label="Giảm giá">
          <div style={{ position: 'relative' }}>
            <input
              type="text"
              inputMode="numeric"
              disabled={readOnly}
              value={String(discountAmount ?? 0)}
              aria-label="Giảm giá toàn phiếu"
              placeholder="0"
              onChange={(e) => {
                const cleaned = e.target.value
                  .replace(/\D/g, '')
                  .replace(/^0+(?=\d)/, '');
                const raw = cleaned === '' ? 0 : Number(cleaned);
                const clamped = subTotal > 0 ? Math.min(subTotal, raw) : 0;
                onDiscountAmountChange(clamped);
              }}
              style={{
                ...controlBase,
                paddingRight: 26,
                textAlign: 'right',
                fontFamily: "'JetBrains Mono', Consolas, monospace",
                fontWeight: 700,
                color: readOnly ? '#475569' : '#dc2626',
                backgroundColor: readOnly ? '#f8fafc' : '#ffffff',
              }}
            />
            <span
              style={{
                position: 'absolute',
                right: 9,
                top: '50%',
                transform: 'translateY(-50%)',
                fontSize: 11.5,
                fontWeight: 600,
                color: '#64748b',
                pointerEvents: 'none',
              }}
            >
              đ
            </span>
          </div>
        </InlineFieldRow>

        <InlineFieldRow label="Tiền trả NCC">
          <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <div style={{ position: 'relative', flex: 1, minWidth: 0 }}>
              <input
                type="text"
                inputMode="numeric"
                disabled={readOnly}
                value={String(paidAmount ?? 0)}
                aria-label="Tiền thanh toán ngay cho NCC"
                placeholder="0"
                onChange={(e) => {
                  const cleaned = e.target.value
                    .replace(/\D/g, '')
                    .replace(/^0+(?=\d)/, '');
                  const raw = cleaned === '' ? 0 : Number(cleaned);
                  const clamped = grandTotal > 0 ? Math.min(grandTotal, raw) : 0;
                  onPaidAmountChange(clamped);
                }}
                style={{
                  ...controlBase,
                  paddingRight: 24,
                  textAlign: 'right',
                  fontFamily: "'JetBrains Mono', Consolas, monospace",
                  fontWeight: 700,
                  color: readOnly ? '#475569' : '#0066FF',
                  backgroundColor: readOnly ? '#f8fafc' : '#ffffff',
                }}
              />
              <span
                style={{
                  position: 'absolute',
                  right: 8,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  fontSize: 11,
                  fontWeight: 600,
                  color: '#64748b',
                  pointerEvents: 'none',
                }}
              >
                đ
              </span>
            </div>
            {!readOnly && grandTotal > 0 && (
              <button
                type="button"
                onClick={() => onPaidAmountChange(paidAmount === grandTotal ? 0 : grandTotal)}
                style={{
                  height: 30,
                  padding: '0 8px',
                  borderRadius: 6,
                  border: '1px solid #cbd5e1',
                  backgroundColor: paidAmount === grandTotal ? '#f8fafc' : '#eff6ff',
                  color: paidAmount === grandTotal ? '#475569' : '#0052cc',
                  fontSize: 11,
                  fontWeight: 600,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                }}
                title={paidAmount === grandTotal ? 'Chuyển sang ghi nợ toàn bộ' : 'Thanh toán đủ toàn bộ phiếu'}
              >
                {paidAmount === grandTotal ? 'Ghi nợ' : 'Trả đủ'}
              </button>
            )}
          </div>
        </InlineFieldRow>

        {paidAmount > 0 && (
          <InlineFieldRow label="Hình thức">
            <select
              value={paymentMethod}
              onChange={(e) => onPaymentMethodChange(e.target.value as GrnCashPaymentMethod)}
              disabled={readOnly}
              style={{
                ...controlBase,
                fontWeight: 500,
                backgroundColor: readOnly ? '#f8fafc' : '#ffffff',
                cursor: readOnly ? 'default' : 'pointer',
              }}
            >
              <option value="CASH">Tiền mặt</option>
              <option value="BANK_TRANSFER">Chuyển khoản</option>
            </select>
          </InlineFieldRow>
        )}

        {showBankAccountSelector && (
          <>
            <InlineFieldRow label="Tài khoản chi">
              <select
                aria-label="Tài khoản ngân hàng chi"
                value={cashbookAccountId}
                onChange={(e) => onCashbookAccountChange?.(e.target.value)}
                disabled={readOnly || isLoadingBankAccounts || bankAccounts.length === 0}
                style={{
                  ...controlBase,
                  fontWeight: 500,
                  backgroundColor:
                    readOnly || isLoadingBankAccounts || bankAccounts.length === 0
                      ? '#f8fafc'
                      : '#ffffff',
                  cursor:
                    readOnly || isLoadingBankAccounts || bankAccounts.length === 0
                      ? 'default'
                      : 'pointer',
                }}
              >
                {isLoadingBankAccounts && <option value="">Đang tải tài khoản...</option>}
                {!isLoadingBankAccounts && bankAccounts.length === 0 && (
                  <option value="">Chưa có tài khoản ngân hàng</option>
                )}
                {!isLoadingBankAccounts &&
                  bankAccounts.map((acc) => {
                    const scopeLabel = acc.branchId === 'ALL' ? ' (Dùng chung)' : '';
                    return (
                      <option key={acc.id} value={acc.id}>
                        {`${acc.accountName}${scopeLabel} — ${formatVnd(acc.currentBalance)} đ`}
                      </option>
                    );
                  })}
              </select>
            </InlineFieldRow>

            {bankAccountLoadError && (
              <div
                role="alert"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  padding: '6px 8px',
                  borderRadius: 6,
                  backgroundColor: '#fef2f2',
                  border: '1px solid #fecaca',
                  color: '#b91c1c',
                  fontSize: 11.5,
                }}
              >
                <span>{bankAccountLoadError}</span>
                {onRetryLoadBankAccounts && (
                  <button
                    type="button"
                    onClick={onRetryLoadBankAccounts}
                    style={{
                      padding: '2px 7px',
                      borderRadius: 5,
                      border: '1px solid #fca5a5',
                      backgroundColor: '#ffffff',
                      color: '#b91c1c',
                      fontSize: 11,
                      fontWeight: 600,
                      cursor: 'pointer',
                      flexShrink: 0,
                    }}
                  >
                    Thử lại
                  </button>
                )}
              </div>
            )}

            {isSelectedBankInsufficient && selectedBankAccount && (
              <div
                role="status"
                style={{
                  padding: '6px 8px',
                  borderRadius: 6,
                  backgroundColor: '#fffbeb',
                  border: '1px solid #fde68a',
                  color: '#92400e',
                  fontSize: 11.5,
                  lineHeight: 1.4,
                }}
              >
                {`Số dư '${selectedBankAccount.accountName}' (${formatVnd(selectedBankAccount.currentBalance)} đ) chưa đủ trả ${formatVnd(paidAmount)} đ.`}
              </div>
            )}
          </>
        )}

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            minHeight: 22,
          }}
        >
          <span style={{ fontSize: 12, fontWeight: 500, color: '#64748b' }}>
            Tính vào công nợ
          </span>
          <span
            style={{
              fontFamily: "'JetBrains Mono', Consolas, monospace",
              fontSize: 12.5,
              fontWeight: 700,
              color: debtAmount > 0 ? '#d97706' : '#15803d',
            }}
          >
            {formatVnd(debtAmount)} đ
          </span>
        </div>
      </div>
    </div>
  );
};
