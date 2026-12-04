/**
 * Khối diễn giải chi tiết thông tin nhân viên, kỳ làm việc và 8 dòng công thức tính lương
 * (Lương chính, Làm thêm OT, Phụ cấp, Tổng thu nhập I, Giảm trừ/Tạm ứng II, Bảo hiểm III,
 * Lương thực nhận IV, Đã trả / Còn cần trả).
 */
import React from 'react';
import type { PayslipDetailedRecord } from '../../../types';
import { formatPayslipAmount } from './usePayslipDetail';

export interface PayslipBreakdownSectionProps {
  payslip: PayslipDetailedRecord;
  onOpenBaseSalaryModal: () => void;
}

export const PayslipBreakdownSection: React.FC<PayslipBreakdownSectionProps> = ({
  payslip,
  onOpenBaseSalaryModal,
}) => {
  const isPaid = payslip.status === 'PAID';
  const totalAllowanceAmount = payslip.totalAllowance ?? 0;

  const periodParts = (payslip.periodMonth || '').split('-');
  const periodYearNum = Number(periodParts[0]);
  const periodMonthNum = Number(periodParts[1]);
  const workPeriodRange =
    periodYearNum && periodMonthNum
      ? (() => {
          const lastDay = new Date(periodYearNum, periodMonthNum, 0).getDate();
          const mm = String(periodMonthNum).padStart(2, '0');
          return `01/${mm}/${periodYearNum} - ${String(lastDay).padStart(2, '0')}/${mm}/${periodYearNum}`;
        })()
      : '—';

  const statusText = isPaid ? 'Đã thanh toán' : 'Chưa thanh toán';
  const primarySalaryTypeLabel =
    payslip.salaryType === 'HOURLY'
      ? 'Theo giờ làm việc'
      : payslip.salaryType === 'SHIFT'
        ? 'Theo ca làm việc'
        : 'Theo ngày công chuẩn';

  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
        gap: '16px 56px',
      }}
    >
      {/* Cột trái: Thông tin nhân viên & kỳ lương */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 15, fontSize: 13.5 }}>
        <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr', gap: 12, alignItems: 'baseline' }}>
          <span style={{ color: '#475569' }}>{payslip.employeeCode} :</span>
          <strong style={{ color: '#0F172A' }}>{payslip.employeeName}</strong>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr', gap: 12, alignItems: 'baseline' }}>
          <span style={{ color: '#475569' }}>Chi nhánh :</span>
          <span style={{ color: '#1E293B' }}>{payslip.branchName || '—'}</span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr', gap: 12, alignItems: 'baseline' }}>
          <span style={{ color: '#475569' }}>Loại lương chính :</span>
          <span style={{ color: '#1E293B' }}>{primarySalaryTypeLabel}</span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr', gap: 12, alignItems: 'baseline' }}>
          <span style={{ color: '#475569' }}>Trạng thái :</span>
          <span
            style={{
              color: isPaid ? 'var(--green-money)' : 'var(--orange-accent)',
              fontWeight: 600,
            }}
          >
            {statusText}
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr', gap: 12, alignItems: 'baseline' }}>
          <span style={{ color: '#475569' }}>Kỳ làm việc :</span>
          <span style={{ color: '#1E293B' }}>{workPeriodRange}</span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr', gap: 12, alignItems: 'baseline' }}>
          <span style={{ color: '#475569' }}>
            {payslip.salaryType === 'HOURLY' ? 'Tổng giờ làm :' : 'Ngày công chuẩn :'}
          </span>
          <strong style={{ color: '#0F172A' }}>
            {payslip.salaryType === 'HOURLY'
              ? `${payslip.totalWorkHours || 0} giờ`
              : payslip.standardDays}
          </strong>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr', gap: 12, alignItems: 'baseline' }}>
          <span style={{ color: '#475569' }}>Công thực tế :</span>
          <span style={{ color: '#1E293B' }}>
            {payslip.salaryType !== 'HOURLY' ? `${payslip.workedDays} công · ` : ''}
            {payslip.totalWorkHours || 0} giờ
            {payslip.salaryType === 'SHIFT' ? ` · ${payslip.totalShifts || 0} ca` : ''}
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr', gap: 12, alignItems: 'baseline' }}>
          <span style={{ color: '#475569' }}>Làm thêm (OT) :</span>
          <span style={{ color: '#1E293B' }}>{payslip.otHours} giờ</span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr', gap: 12, alignItems: 'baseline' }}>
          <span style={{ color: '#475569' }}>Đi muộn :</span>
          <span
            style={{
              color: (payslip.totalLateMinutes || 0) > 0 ? '#DC2626' : '#1E293B',
              fontWeight: (payslip.totalLateMinutes || 0) > 0 ? 600 : 400,
            }}
          >
            {payslip.totalLateMinutes || 0} phút
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr', gap: 12, alignItems: 'baseline' }}>
          <span style={{ color: '#475569' }}>Về sớm :</span>
          <span
            style={{
              color: (payslip.totalEarlyLeaveMinutes || 0) > 0 ? '#DC2626' : '#1E293B',
              fontWeight: (payslip.totalEarlyLeaveMinutes || 0) > 0 ? 600 : 400,
            }}
          >
            {payslip.totalEarlyLeaveMinutes || 0} phút
          </span>
        </div>

        {payslip.salaryType !== 'HOURLY' && (payslip.unpaidLeaveDays || 0) > 0 && (
          <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr', gap: 12, alignItems: 'baseline' }}>
            <span style={{ color: '#475569' }}>Nghỉ không lương :</span>
            <span style={{ color: '#D97706', fontWeight: 600 }}>
              {payslip.unpaidLeaveDays} ngày
            </span>
          </div>
        )}

        {isPaid && (
          <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr', gap: 12, alignItems: 'baseline' }}>
            <span style={{ color: '#475569' }}>Phiếu chi :</span>
            <span style={{ color: 'var(--blue-primary, #0F766E)', fontWeight: 600, fontSize: 12.5 }}>
              {payslip.cashbookVoucherCode || 'PC-CHUA-TAO'} · {payslip.paidAt || '—'}
            </span>
          </div>
        )}
      </div>

      {/* Cột phải: Chi tiết thu nhập & khấu trừ */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 15, fontSize: 13.5 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <span style={{ color: '#475569' }}>Lương chính :</span>
          <button
            type="button"
            onClick={onOpenBaseSalaryModal}
            title="Xem chi tiết cách tính lương chính"
            style={{
              background: 'transparent',
              border: 'none',
              padding: 0,
              color: 'var(--blue-primary, #0F766E)',
              fontWeight: 600,
              fontSize: 'inherit',
              cursor: 'pointer',
              textDecoration: 'underline',
              textUnderlineOffset: 3,
            }}
          >
            {formatPayslipAmount(payslip.baseSalaryEarned)}
          </button>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <span style={{ color: '#475569' }}>Làm thêm :</span>
          <span style={{ color: 'var(--blue-primary, #0F766E)', fontWeight: 500 }}>
            {formatPayslipAmount(payslip.overtimePay)}
          </span>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <span style={{ color: '#475569' }}>Phụ cấp :</span>
          <span style={{ color: 'var(--blue-primary, #0F766E)', fontWeight: 500 }}>
            {formatPayslipAmount(totalAllowanceAmount)}
          </span>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', paddingTop: 2 }}>
          <strong style={{ color: '#0F172A' }}>Tổng thu nhập (I) :</strong>
          <strong style={{ color: '#0F172A' }}>{formatPayslipAmount(payslip.totalEarnings)}</strong>
        </div>

        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <span style={{ color: '#475569' }}>Giảm trừ / Tạm ứng (II) :</span>
            <span style={{ color: 'var(--blue-primary, #0F766E)', fontWeight: 500 }}>
              {formatPayslipAmount(payslip.advanceDeduction)}
            </span>
          </div>
          {payslip.remainingDebt !== undefined && payslip.remainingDebt > 0 && (
            <div style={{ fontSize: 11.5, color: '#B45309', marginTop: 2 }}>
              Dư nợ tạm ứng còn lại: {formatPayslipAmount(payslip.remainingDebt)}
            </div>
          )}
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <span style={{ color: '#475569' }}>Bảo hiểm bắt buộc (III) :</span>
          <span style={{ color: '#1E293B', fontWeight: 500 }}>
            {formatPayslipAmount(payslip.socialInsurance)}
          </span>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', paddingTop: 2 }}>
          <div>
            <div style={{ color: '#0F172A', fontWeight: 500 }}>Lương thực nhận (IV) :</div>
            <div style={{ fontSize: 11, color: '#64748B', marginTop: 2 }}>
              (IV) = (I) - (II) - (III)
            </div>
          </div>
          <span style={{ color: '#0F172A', fontWeight: 600 }}>
            {formatPayslipAmount(payslip.netSalary)}
          </span>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <span style={{ color: '#475569' }}>Đã trả nhân viên :</span>
          <span style={{ color: '#1E293B', fontWeight: 500 }}>
            {formatPayslipAmount(isPaid ? payslip.netSalary : 0)}
          </span>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <strong style={{ color: '#0F172A' }}>Còn cần trả :</strong>
          <strong style={{ color: '#0F172A' }}>
            {formatPayslipAmount(isPaid ? 0 : payslip.netSalary)}
          </strong>
        </div>
      </div>
    </div>
  );
};
