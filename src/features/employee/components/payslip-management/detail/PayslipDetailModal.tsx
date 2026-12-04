/**
 * Modal xem chi tiết phiếu lương cá nhân (`PayslipDetailModal`):
 * Lắp ghép hook `usePayslipDetail`, 3 tab (`PayslipBreakdownSection`, `PayslipAttendanceTab`,
 * `PayslipHistoryTab`), sub-modal `PayslipBaseSalaryDialog` và các nút In / Tạm ứng / Thanh toán.
 */
import React from 'react';
import { Printer, CreditCard, Loader2, AlertCircle, Banknote } from 'lucide-react';
import type { PayslipDetailedRecord } from '../../../types';
import { printPayslipForm } from '../printPayslipForm';
import { usePayslipDetail, type PayslipDetailTab } from './usePayslipDetail';
import { PayslipBreakdownSection } from './PayslipBreakdownSection';
import { PayslipAttendanceTab } from './PayslipAttendanceTab';
import { PayslipHistoryTab } from './PayslipHistoryTab';
import { PayslipBaseSalaryDialog } from './PayslipBaseSalaryDialog';

export interface PayslipDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  payslipId?: string | null;
  payslip?: PayslipDetailedRecord | null;
  canManage?: boolean;
  onAdvance?: (payslip: PayslipDetailedRecord) => void;
  onPayNow: (payslip: PayslipDetailedRecord) => void;
}

const TABS: Array<{ key: PayslipDetailTab; label: string }> = [
  { key: 'payment', label: 'Thanh toán' },
  { key: 'attendance', label: 'Chấm công chi tiết' },
  { key: 'history', label: 'Lịch sử thanh toán' },
];

export const PayslipDetailModal: React.FC<PayslipDetailModalProps> = ({
  isOpen,
  onClose,
  payslipId,
  payslip: initialPayslip,
  canManage = true,
  onAdvance,
  onPayNow,
}) => {
  const vm = usePayslipDetail({
    isOpen,
    payslipId,
    initialPayslip,
    canManage,
  });

  if (!isOpen) return null;

  const { effectivePayslip } = vm;
  const isPaid = effectivePayslip?.status === 'PAID';

  return (
    <div className="emp-modal-overlay">
      <div className="emp-modal-card" style={{ maxWidth: 860, width: '100%' }}>
        {/* Header */}
        <div
          className="emp-modal-header"
          style={{
            padding: '16px 24px',
            borderBottom: '1px solid #E2E8F0',
            background: '#FFFFFF',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: '#0F172A' }}>
              Phiếu lương cá nhân{' '}
              {effectivePayslip
                ? effectivePayslip.payslipCode || `#${effectivePayslip.id.substring(0, 8)}`
                : ''}
            </h3>
          </div>
          <button type="button" className="emp-modal-close-btn" onClick={onClose}>
            &times;
          </button>
        </div>

        {/* Tabs */}
        <div
          style={{
            display: 'flex',
            gap: 24,
            padding: '0 24px',
            borderBottom: '1px solid #E2E8F0',
            background: '#FFFFFF',
          }}
        >
          {TABS.map((tab) => {
            const isActive = vm.activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => vm.setActiveTab(tab.key)}
                style={{
                  padding: '11px 2px',
                  background: 'transparent',
                  border: 'none',
                  borderBottom: isActive
                    ? '2px solid var(--blue-primary, #0F766E)'
                    : '2px solid transparent',
                  color: isActive
                    ? 'var(--blue-primary, #0F766E)'
                    : 'var(--text-muted, #4B5563)',
                  fontWeight: isActive ? 600 : 500,
                  fontSize: 13.5,
                  cursor: 'pointer',
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="emp-modal-body" style={{ padding: '22px 26px', background: '#FFFFFF' }}>
          {vm.isLoading ? (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '50px 20px',
                gap: 10,
              }}
            >
              <Loader2 size={32} className="animate-spin" color="#0F766E" />
              <span style={{ fontSize: 13, color: '#64748B' }}>Đang tải...</span>
            </div>
          ) : vm.errorMessage ? (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '12px 14px',
                background: '#FEF2F2',
                border: '1px solid #FCA5A5',
                borderRadius: 8,
                color: '#991B1B',
                fontSize: 13,
              }}
            >
              <AlertCircle size={17} color="#DC2626" />
              <span>{vm.errorMessage}</span>
            </div>
          ) : !effectivePayslip ? null : vm.activeTab === 'history' ? (
            <PayslipHistoryTab
              transactions={vm.paymentHistory}
              isLoading={vm.isLoadingHistory}
              errorMessage={vm.historyError}
            />
          ) : vm.activeTab === 'attendance' ? (
            <PayslipAttendanceTab
              periodMonth={effectivePayslip.periodMonth}
              schedules={vm.schedules}
              isLoading={vm.isLoadingSchedules}
              errorMessage={vm.scheduleError}
            />
          ) : (
            <PayslipBreakdownSection
              payslip={effectivePayslip}
              onOpenBaseSalaryModal={() => vm.setShowBaseSalaryModal(true)}
            />
          )}
        </div>

        {/* Footer */}
        <div
          className="emp-modal-footer"
          style={{ padding: '12px 22px', background: '#FFFFFF', borderTop: '1px solid #E2E8F0' }}
        >
          <button
            type="button"
            className="emp-btn emp-btn-secondary"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }}
            onClick={() => effectivePayslip && printPayslipForm(effectivePayslip)}
            disabled={!effectivePayslip || vm.isLoading}
          >
            <Printer size={15} />
            <span>In</span>
          </button>

          {!isPaid && effectivePayslip && canManage && onAdvance && (
            <button
              type="button"
              className="emp-btn emp-btn-secondary"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '8px 14px',
                fontSize: 13,
                color: '#B45309',
                borderColor: '#FCD34D',
                background: '#FFFBEB',
              }}
              onClick={() => onAdvance(effectivePayslip)}
            >
              <Banknote size={15} />
              <span>Tạm ứng</span>
            </button>
          )}

          {!isPaid && effectivePayslip && (
            <button
              type="button"
              className="emp-btn emp-btn-primary"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '8px 16px',
                fontSize: 13,
              }}
              onClick={() => onPayNow(effectivePayslip)}
            >
              <CreditCard size={15} />
              <span>Thanh toán</span>
            </button>
          )}

          <button
            type="button"
            className="emp-btn emp-btn-secondary"
            style={{ fontSize: 13 }}
            onClick={onClose}
          >
            Đóng
          </button>
        </div>
      </div>

      {/* Sub-modal chi tiết Lương chính */}
      <PayslipBaseSalaryDialog
        isOpen={vm.showBaseSalaryModal}
        payslip={effectivePayslip}
        schedules={vm.schedules}
        onClose={() => vm.setShowBaseSalaryModal(false)}
      />
    </div>
  );
};
