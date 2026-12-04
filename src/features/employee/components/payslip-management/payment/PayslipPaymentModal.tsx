/**
 * Modal thanh toán phiếu lương (đơn lẻ / hàng loạt) và tạm ứng lương (`PayslipPaymentModal`):
 * Lắp ghép hook `usePayslipPayment`, form `PaymentMethodSection` và `ConfirmModal` cảnh báo khóa kỳ lương.
 */
import React from 'react';
import { Loader2 } from 'lucide-react';
import type { PayslipDetailedRecord } from '../../../types';
import { ConfirmModal } from '../../../../../components/common';
import { formatPaymentAmount } from './payslipPaymentValidators';
import { usePayslipPayment } from './usePayslipPayment';
import { PaymentMethodSection } from './PaymentMethodSection';

export interface PayslipPaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  mode?: 'pay' | 'advance';
  payslip?: PayslipDetailedRecord | null;
  batchPayslips?: PayslipDetailedRecord[] | null;
  onPaymentSuccess?: (mode: 'pay' | 'advance') => void;
  onConfirmPayment?: (payslipId: string, paymentMethod: 'VIETQR' | 'CASH', notes?: string) => void;
}

export const PayslipPaymentModal: React.FC<PayslipPaymentModalProps> = ({
  isOpen,
  onClose,
  mode = 'pay',
  payslip,
  batchPayslips,
  onPaymentSuccess,
  onConfirmPayment,
}) => {
  const vm = usePayslipPayment({
    isOpen,
    mode,
    payslip,
    batchPayslips,
    onClose,
    onPaymentSuccess,
    onConfirmPayment,
  });

  if (!isOpen || (!payslip && !vm.isBatchMode)) return null;

  const modalTitle =
    vm.isAdvanceMode && payslip
      ? `Tạo phiếu tạm ứng lương cho ${payslip.employeeName} (${payslip.employeeCode})`
      : vm.isBatchMode && batchPayslips
        ? `Thanh toán lương hàng loạt (${batchPayslips.length} nhân viên)`
        : `Thanh toán lương cho ${payslip?.employeeName || ''} (${payslip?.employeeCode || ''})`;

  return (
    <div className="emp-modal-overlay">
      <div className="emp-modal-card" style={{ maxWidth: 880, width: '100%' }}>
        {/* Header */}
        <div
          className="emp-modal-header"
          style={{
            padding: '16px 24px 12px',
            borderBottom: 'none',
            background: 'var(--bg-card, #FFFFFF)',
          }}
        >
          <div style={{ width: '100%' }}>
            <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: 'var(--text-main, #111827)' }}>
              {modalTitle}
            </h3>
            <div style={{ fontSize: 13, color: 'var(--text-muted, #4B5563)', marginTop: 10 }}>
              {vm.isBatchMode && batchPayslips ? (
                <span>
                  Chi trả đồng loạt cho{' '}
                  <strong style={{ color: 'var(--blue-primary, #0F766E)' }}>
                    {batchPayslips.length} nhân viên
                  </strong>
                </span>
              ) : payslip ? (
                <span>
                  <strong style={{ color: 'var(--blue-primary, #0F766E)', fontWeight: 600 }}>
                    {payslip.employeeName}
                  </strong>
                  <span style={{ margin: '0 8px', color: 'var(--border-subtle, #E5EDF8)' }}>|</span>
                  <span>Chi nhánh: {payslip.branchName || '—'}</span>
                  <span style={{ margin: '0 8px', color: 'var(--border-subtle, #E5EDF8)' }}>|</span>
                  <span>Kỳ lương: {payslip.periodMonth}</span>
                </span>
              ) : null}
            </div>
          </div>

          <button
            type="button"
            className="emp-modal-close-btn"
            onClick={onClose}
            disabled={vm.isSubmitting}
          >
            &times;
          </button>
        </div>

        <div style={{ borderTop: '1px solid var(--border-subtle, #E5EDF8)' }} />

        {/* Body & Footer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            vm.handleSubmit();
          }}
        >
          <PaymentMethodSection
            isAdvanceMode={vm.isAdvanceMode}
            isBatchMode={vm.isBatchMode}
            payslip={payslip}
            batchPayslips={batchPayslips}
            submitError={vm.submitError}
            currentPayable={vm.currentPayable}
            parsedAmount={vm.parsedAmount}
            totalAmount={vm.totalAmount}
            remainingAfter={vm.remainingAfter}
            amountInput={vm.amountInput}
            onChangeAmountInput={vm.setAmountInput}
            paymentTime={vm.paymentTime}
            onChangePaymentTime={vm.setPaymentTime}
            method={vm.method}
            onChangeMethod={vm.setMethod}
            isLoadingAccounts={vm.isLoadingAccounts}
            filteredAccounts={vm.filteredAccounts}
            selectedAccountId={vm.selectedAccountId}
            selectedAccount={vm.selectedAccount}
            onChangeSelectedAccountId={vm.setSelectedAccountId}
            bankInfo={vm.bankInfo}
            isLoadingBankInfo={vm.isLoadingBankInfo}
            manualBankCode={vm.manualBankCode}
            onChangeManualBankCode={vm.setManualBankCode}
            notes={vm.notes}
            onChangeNotes={vm.setNotes}
          />

          <div
            className="emp-modal-footer"
            style={{
              padding: '12px 24px',
              background: 'var(--bg-card, #FFFFFF)',
              borderTop: '1px solid var(--border-subtle, #E5EDF8)',
              display: 'flex',
              justifyContent: 'flex-end',
              gap: 10,
            }}
          >
            <button
              type="button"
              className="emp-btn emp-btn-secondary"
              onClick={onClose}
              disabled={vm.isSubmitting}
            >
              Bỏ qua
            </button>
            <button
              type="submit"
              className="emp-btn emp-btn-primary"
              disabled={vm.isSubmitting}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                background: 'var(--blue-primary, #0F766E)',
                borderColor: 'var(--blue-primary, #0F766E)',
              }}
            >
              {vm.isSubmitting && <Loader2 size={15} className="animate-spin" />}
              <span>{vm.isSubmitting ? 'Đang xử lý...' : 'Tạo phiếu chi'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* ConfirmDialog cảnh báo khóa kỳ lương */}
      <ConfirmModal
        isOpen={vm.showPayConfirmModal}
        onClose={() => {
          if (!vm.isSubmitting) vm.setShowPayConfirmModal(false);
        }}
        onConfirm={vm.executePayment}
        variant="warning"
        title={
          vm.isBatchMode && batchPayslips
            ? `Xác nhận thanh toán lương (${batchPayslips.length} nhân viên)`
            : 'Xác nhận thanh toán lương'
        }
        confirmText="Xác nhận thanh toán"
        cancelText="Quay lại"
        loadingText="Đang thanh toán..."
        isLoading={vm.isSubmitting}
        message={
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, textAlign: 'left' }}>
            <p style={{ margin: 0 }}>
              {vm.isBatchMode && batchPayslips ? (
                <>
                  Bạn sắp thanh toán lương cho <strong>{batchPayslips.length} nhân viên</strong> với
                  tổng số tiền <strong>{formatPaymentAmount(vm.totalAmount)}đ</strong>.
                </>
              ) : (
                <>
                  Bạn sắp thanh toán lương cho nhân viên <strong>{payslip?.employeeName}</strong>{' '}
                  (kỳ <strong>{payslip?.periodMonth}</strong>) với số tiền{' '}
                  <strong>{formatPaymentAmount(vm.totalAmount)}đ</strong>.
                </>
              )}
            </p>
            <div
              style={{
                padding: '10px 12px',
                borderRadius: 8,
                background: '#FFFBEB',
                border: '1px solid #FDE68A',
                color: '#92400E',
                fontSize: 13,
                lineHeight: 1.5,
              }}
            >
              <strong>Lưu ý quan trọng:</strong> Sau khi thanh toán, hệ thống sẽ{' '}
              <strong>khóa toàn bộ</strong> các thao tác trong tháng lương đó của nhân viên:
              <ul style={{ margin: '6px 0 0 18px', padding: 0 }}>
                <li>Chấm công (FaceID, tự chấm công, chấm công thủ công)</li>
                <li>Gửi và duyệt phiếu yêu cầu (nghỉ phép, bổ sung công, đổi ca...)</li>
                <li>Tạo mới và chỉnh sửa lịch làm việc trong tháng</li>
              </ul>
            </div>
          </div>
        }
      />
    </div>
  );
};
