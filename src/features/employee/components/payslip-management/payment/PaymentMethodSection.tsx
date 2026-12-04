/**
 * Nội dung form chi trả / tạm ứng phiếu lương (`PayslipPaymentModal`):
 * nhập số tiền, chọn thời gian / phương thức / nguồn quỹ, bảng phân bổ chi hàng loạt,
 * khu vực mã VietQR Napas 247 (`EmployeeVietQrCard`), ghi chú và cảnh báo số dư tài khoản nguồn.
 */
import React from 'react';
import { AlertCircle } from 'lucide-react';
import type { PayslipDetailedRecord } from '../../../types';
import type { CashAccount } from '../../../../cashbook/types/cashbook.types';
import { VIETNAM_BANKS } from '../../../../supplier/lib/vietQrHelper';
import { EmployeeVietQrCard } from '../EmployeeVietQrCard';
import type { EmployeeBankInfoState } from './usePayslipPayment';
import {
  formatPaymentAmount,
  formatVietQrDescription,
  isBankMatchedInVietnamBanks,
} from './payslipPaymentValidators';

export interface PaymentMethodSectionProps {
  isAdvanceMode: boolean;
  isBatchMode: boolean;
  payslip?: PayslipDetailedRecord | null;
  batchPayslips?: PayslipDetailedRecord[] | null;
  submitError: string | null;
  currentPayable: number;
  parsedAmount: number;
  totalAmount: number;
  remainingAfter: number;
  amountInput: string;
  onChangeAmountInput: (value: string) => void;
  paymentTime: string;
  onChangePaymentTime: (value: string) => void;
  method: 'VIETQR' | 'CASH';
  onChangeMethod: (value: 'VIETQR' | 'CASH') => void;
  isLoadingAccounts: boolean;
  filteredAccounts: CashAccount[];
  selectedAccountId: string;
  selectedAccount: CashAccount | null;
  onChangeSelectedAccountId: (value: string) => void;
  bankInfo: EmployeeBankInfoState | null;
  isLoadingBankInfo: boolean;
  manualBankCode: string;
  onChangeManualBankCode: (value: string) => void;
  notes: string;
  onChangeNotes: (value: string) => void;
}

export const PaymentMethodSection: React.FC<PaymentMethodSectionProps> = ({
  isAdvanceMode,
  isBatchMode,
  payslip,
  batchPayslips,
  submitError,
  currentPayable,
  parsedAmount,
  totalAmount,
  remainingAfter,
  amountInput,
  onChangeAmountInput,
  paymentTime,
  onChangePaymentTime,
  method,
  onChangeMethod,
  isLoadingAccounts,
  filteredAccounts,
  selectedAccountId,
  selectedAccount,
  onChangeSelectedAccountId,
  bankInfo,
  isLoadingBankInfo,
  manualBankCode,
  onChangeManualBankCode,
  notes,
  onChangeNotes,
}) => {
  return (
    <div
      className="emp-modal-body"
      style={{ padding: '18px 24px 20px', background: 'var(--bg-card, #FFFFFF)' }}
    >
      {submitError && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '10px 14px',
            background: 'var(--red-light, #FFF0F0)',
            border: '1px solid var(--red-border, #FFD6D6)',
            borderRadius: 8,
            color: 'var(--red-accent, #FF3B30)',
            fontSize: 13,
            marginBottom: 14,
          }}
        >
          <AlertCircle size={16} color="var(--red-accent, #FF3B30)" style={{ flexShrink: 0 }} />
          <span>{submitError}</span>
        </div>
      )}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 4fr) minmax(0, 6fr)',
          gap: 24,
          alignItems: 'start',
        }}
      >
        {/* Cột 1: Số tiền */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, fontSize: 13.5 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ color: '#334155', fontWeight: 600 }}>
              {isBatchMode ? 'Tổng cần trả:' : 'Còn cần trả:'}
            </span>
            <span style={{ color: '#0F172A', fontWeight: 600 }}>
              {formatPaymentAmount(currentPayable)}đ
            </span>
          </div>

          {!isBatchMode && (
            <>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 12,
                }}
              >
                <span style={{ color: '#334155', fontWeight: 600 }}>Số tiền:</span>
                <input
                  type="text"
                  inputMode="numeric"
                  className="emp-form-input"
                  style={{
                    width: 140,
                    textAlign: 'right',
                    padding: '6px 10px',
                    borderRadius: 6,
                    fontWeight: 600,
                    borderColor:
                      parsedAmount > currentPayable ? 'var(--red-accent, #FF3B30)' : undefined,
                  }}
                  placeholder="0"
                  value={amountInput}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/[^\d]/g, '');
                    onChangeAmountInput(digits ? Number(digits).toLocaleString('en-US') : '');
                  }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ color: '#334155', fontWeight: 600 }}>Còn lại sau chi:</span>
                <span style={{ color: '#0F172A', fontWeight: 500 }}>
                  {formatPaymentAmount(remainingAfter)}đ
                </span>
              </div>

              {parsedAmount > currentPayable && (
                <div
                  role="alert"
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 6,
                    padding: '8px 10px',
                    background: 'var(--red-light, #FFF0F0)',
                    border: '1px solid var(--red-border, #FFD6D6)',
                    borderRadius: 6,
                    color: 'var(--red-accent, #FF3B30)',
                    fontSize: 12,
                  }}
                >
                  <AlertCircle size={14} style={{ flexShrink: 0, marginTop: 1 }} />
                  <span>
                    Số tiền chi ({formatPaymentAmount(parsedAmount)}đ) đang vượt quá số tiền trong
                    phiếu lương ({formatPaymentAmount(currentPayable)}đ).
                  </span>
                </div>
              )}
            </>
          )}
        </div>

        {/* Cột 2: Thời gian, Phương thức, Nguồn quỹ */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13.5 }}>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '105px minmax(0, 1fr)',
              alignItems: 'center',
              gap: 10,
            }}
          >
            <span style={{ color: '#334155', fontWeight: 600 }}>Thời gian:</span>
            <input
              type="datetime-local"
              className="emp-form-input"
              value={paymentTime}
              onChange={(e) => onChangePaymentTime(e.target.value)}
              style={{
                width: '100%',
                minWidth: 0,
                padding: '6px 10px',
                borderRadius: 6,
                fontSize: 13,
                color: '#1E293B',
              }}
            />
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '105px minmax(0, 1fr)',
              alignItems: 'center',
              gap: 10,
            }}
          >
            <span style={{ color: '#334155', fontWeight: 600 }}>Phương thức:</span>
            <div>
              <select
                className="emp-form-input"
                style={{ width: '100%', minWidth: 0, padding: '6px 10px', borderRadius: 6, fontSize: 13 }}
                value={isBatchMode ? 'CASH' : method}
                disabled={isBatchMode}
                onChange={(e) => onChangeMethod(e.target.value as 'VIETQR' | 'CASH')}
              >
                {!isBatchMode && <option value="VIETQR">Chuyển khoản</option>}
                <option value="CASH">Tiền mặt</option>
              </select>
              {isBatchMode && (
                <div style={{ fontSize: 11.5, color: '#64748B', marginTop: 4 }}>
                  Thanh toán hàng loạt chỉ áp dụng cho Tiền mặt.
                </div>
              )}
            </div>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '105px minmax(0, 1fr)',
              alignItems: 'center',
              gap: 10,
            }}
          >
            <span style={{ color: '#334155', fontWeight: 600 }}>Nguồn quỹ:</span>
            {isLoadingAccounts ? (
              <span style={{ fontSize: 12, color: '#64748B' }}>Đang tải...</span>
            ) : filteredAccounts.length > 0 ? (
              <select
                className="emp-form-input"
                style={{
                  width: '100%',
                  minWidth: 0,
                  maxWidth: '100%',
                  padding: '6px 28px 6px 10px',
                  borderRadius: 6,
                  fontSize: 13,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
                title={
                  selectedAccount
                    ? `${selectedAccount.accountName} (${formatPaymentAmount(selectedAccount.currentBalance)}đ)`
                    : undefined
                }
                value={selectedAccountId}
                onChange={(e) => onChangeSelectedAccountId(e.target.value)}
              >
                {filteredAccounts.map((acc) => {
                  const fullLabel = `${acc.accountName} (${formatPaymentAmount(acc.currentBalance)}đ)`;
                  const shortName =
                    acc.accountName.length > 30
                      ? `${acc.accountName.slice(0, 30)}...`
                      : acc.accountName;
                  return (
                    <option key={acc.id} value={acc.id} title={fullLabel}>
                      {shortName} ({formatPaymentAmount(acc.currentBalance)}đ)
                    </option>
                  );
                })}
              </select>
            ) : (
              <span style={{ fontSize: 12, color: '#64748B' }}>
                {method === 'VIETQR'
                  ? 'Tài khoản ngân hàng mặc định'
                  : 'Két sắt chi nhánh mặc định'}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Bảng chi tiết từng nhân viên khi thanh toán hàng loạt */}
      {isBatchMode && batchPayslips && (
        <div
          data-testid="batch-payslip-breakdown"
          style={{
            marginTop: 14,
            border: '1px solid var(--border-subtle, #E5EDF8)',
            borderRadius: 8,
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              padding: '8px 12px',
              background: '#F8FAFC',
              borderBottom: '1px solid var(--border-subtle, #E5EDF8)',
              fontSize: 12.5,
              fontWeight: 700,
              color: '#334155',
              display: 'flex',
              justifyContent: 'space-between',
            }}
          >
            <span>Chi tiết số tiền chi từng nhân viên ({batchPayslips.length})</span>
            <span>Tổng: {formatPaymentAmount(currentPayable)}đ</span>
          </div>
          <div style={{ maxHeight: 190, overflowY: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
              <thead>
                <tr style={{ background: '#F8FAFC', color: '#64748B', textAlign: 'left' }}>
                  <th style={{ padding: '6px 12px', fontWeight: 600 }}>Mã NV</th>
                  <th style={{ padding: '6px 12px', fontWeight: 600 }}>Nhân viên</th>
                  <th style={{ padding: '6px 12px', fontWeight: 600 }}>Kỳ lương</th>
                  <th style={{ padding: '6px 12px', fontWeight: 600, textAlign: 'right' }}>
                    Số tiền chi
                  </th>
                </tr>
              </thead>
              <tbody>
                {batchPayslips.map((item) => (
                  <tr key={item.id} style={{ borderTop: '1px solid var(--border-subtle, #E5EDF8)' }}>
                    <td style={{ padding: '7px 12px', fontFamily: 'monospace', color: '#475569' }}>
                      {item.employeeCode}
                    </td>
                    <td style={{ padding: '7px 12px', fontWeight: 600, color: '#0F172A' }}>
                      {item.employeeName}
                    </td>
                    <td style={{ padding: '7px 12px', color: '#475569' }}>{item.periodMonth}</td>
                    <td
                      style={{
                        padding: '7px 12px',
                        textAlign: 'right',
                        fontWeight: 700,
                        color: '#0F766E',
                      }}
                    >
                      {formatPaymentAmount(item.netSalary)}đ
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VietQR Napas 247 (chuyển khoản đơn lẻ) */}
      {method === 'VIETQR' && !isBatchMode && payslip && (() => {
        const rawAccountNo = (bankInfo?.bankAccountNumber || payslip.bankAccountNumber || '').trim();
        const rawBankName = bankInfo?.bankName || payslip.bankName || '';
        const accountHolder =
          bankInfo?.bankAccountName || payslip.bankAccountName || payslip.employeeName || '';
        const isBankMatched = isBankMatchedInVietnamBanks(rawBankName);
        const effectiveBankName = manualBankCode || rawBankName;
        const transferDescription = formatVietQrDescription(
          isAdvanceMode
            ? `TAM UNG ${payslip.employeeCode || payslip.employeeName}`
            : `TRA LUONG ${payslip.payslipCode || payslip.employeeCode}`
        );

        if (isLoadingBankInfo) {
          return (
            <div
              style={{
                marginTop: 14,
                padding: '10px 12px',
                background: 'var(--blue-light, #F0FDFA)',
                border: '1px solid var(--blue-border, #99F6E4)',
                borderRadius: 8,
                fontSize: 12.5,
                color: 'var(--text-muted, #4B5563)',
              }}
            >
              Đang tải thông tin TK nhận...
            </div>
          );
        }

        if (!rawAccountNo) {
          return (
            <div
              style={{
                marginTop: 14,
                padding: '10px 12px',
                background: 'var(--orange-light, #FFF8EB)',
                border: '1px solid var(--orange-border, #FFE8CC)',
                borderRadius: 8,
                fontSize: 12.5,
                color: '#B45309',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <AlertCircle size={16} style={{ flexShrink: 0 }} />
              <span>
                Nhân viên chưa có số tài khoản ngân hàng — vui lòng cập nhật hồ sơ hoặc chuyển sang
                Tiền mặt.
              </span>
            </div>
          );
        }

        return (
          <div style={{ marginTop: 12 }}>
            {!isBankMatched && (
              <div
                style={{
                  padding: '8px 12px',
                  background: 'var(--orange-light, #FFF8EB)',
                  border: '1px solid var(--orange-border, #FFE8CC)',
                  borderRadius: 8,
                  fontSize: 12.5,
                  color: '#92400E',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  flexWrap: 'wrap',
                }}
              >
                <span>
                  Chưa tự nhận diện được ngân hàng{rawBankName ? ` "${rawBankName}"` : ''} — chọn
                  nhanh ngân hàng Napas 247:
                </span>
                <select
                  aria-label="Chọn ngân hàng Napas 247"
                  className="emp-form-input"
                  style={{ minWidth: 200, padding: '4px 8px', borderRadius: 6, fontSize: 12.5 }}
                  value={manualBankCode}
                  onChange={(e) => onChangeManualBankCode(e.target.value)}
                >
                  <option value="">-- Chọn ngân hàng --</option>
                  {VIETNAM_BANKS.map((bank) => (
                    <option key={bank.code} value={bank.code}>
                      {bank.shortName} ({bank.code} · {bank.bin})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <EmployeeVietQrCard
              bankName={effectiveBankName}
              accountNo={rawAccountNo}
              accountHolder={accountHolder}
              amount={parsedAmount}
              description={transferDescription}
              compact
            />
          </div>
        );
      })()}

      {/* Ghi chú */}
      <div style={{ marginTop: 14 }}>
        <textarea
          className="emp-form-input"
          maxLength={500}
          rows={3}
          placeholder="Ghi chú..."
          value={notes}
          onChange={(e) => onChangeNotes(e.target.value)}
          style={{
            width: '100%',
            resize: 'vertical',
            border: '1px solid var(--border-subtle, #E5EDF8)',
            borderRadius: 6,
            padding: '8px 12px',
            fontSize: 13,
            color: 'var(--text-main, #111827)',
            background: 'var(--bg-card, #FFFFFF)',
          }}
        />
      </div>

      {selectedAccount && selectedAccount.currentBalance < totalAmount && (
        <div
          style={{
            marginTop: 10,
            fontSize: 12,
            color: 'var(--orange-accent, #FF9500)',
            background: 'var(--orange-light, #FFF8EB)',
            border: '1px solid var(--orange-border, #FFE8CC)',
            borderRadius: 6,
            padding: '6px 10px',
          }}
        >
          Số dư tài khoản nguồn ({formatPaymentAmount(selectedAccount.currentBalance)}đ) đang thấp
          hơn số tiền cần chi ({formatPaymentAmount(totalAmount)}đ).
        </div>
      )}
    </div>
  );
};
