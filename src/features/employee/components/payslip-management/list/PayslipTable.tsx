/**
 * Bảng dữ liệu danh sách phiếu lương của `PayslipManagementPage`:
 * banner báo lỗi, overlay loading, trạng thái rỗng có CTA khởi tạo kỳ lương,
 * checkbox chọn thanh toán hàng loạt và liên kết mở chi tiết / thanh toán nhanh.
 */
import React from 'react';
import { Inbox, Building2, AlertCircle, Loader2 } from 'lucide-react';
import type { PayslipDetailedRecord } from '../../../types';

export interface PayslipTableProps {
  isOwnerOrAdmin: boolean;
  isLoading: boolean;
  errorMessage: string | null;
  payslips: PayslipDetailedRecord[];
  selectedIds: string[];
  periodMonth: string;
  currentMonthIso: string;
  monthLabel: string;
  onRetry: () => void;
  onSelectAll: (checked: boolean) => void;
  onToggleRow: (id: string) => void;
  onViewDetail: (id: string) => void;
  onPayRow: (item: PayslipDetailedRecord) => void;
  onResetToCurrentMonth: () => void;
  onOpenCreate: () => void;
}

const formatVND = (num?: number) => {
  if (num === undefined || num === null) return '0\u00A0₫';
  return `${Math.round(num).toLocaleString('vi-VN')}\u00A0₫`;
};

const formatDate = (dateStr?: string) => {
  if (!dateStr) return '—';
  const cleanDate = dateStr.split(' ')[0];
  const parts = cleanDate.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return cleanDate;
};

export const PayslipTable: React.FC<PayslipTableProps> = ({
  isOwnerOrAdmin,
  isLoading,
  errorMessage,
  payslips,
  selectedIds,
  periodMonth,
  currentMonthIso,
  monthLabel,
  onRetry,
  onSelectAll,
  onToggleRow,
  onViewDetail,
  onPayRow,
  onResetToCurrentMonth,
  onOpenCreate,
}) => {
  return (
    <>
      {errorMessage && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '12px 16px',
            background: '#FEF2F2',
            border: '1px solid #FCA5A5',
            borderRadius: 8,
            color: '#991B1B',
            fontSize: 13,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <AlertCircle size={18} color="#DC2626" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={onRetry}
            style={{
              background: '#DC2626',
              color: '#FFFFFF',
              border: 'none',
              padding: '4px 10px',
              borderRadius: 6,
              fontSize: 12,
              cursor: 'pointer',
              fontWeight: 600,
            }}
          >
            Thử lại
          </button>
        </div>
      )}

      <div
        className="emp-table-container"
        style={{ overflowX: 'auto', background: '#FFFFFF', position: 'relative' }}
      >
        {isLoading && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background: 'rgba(255, 255, 255, 0.75)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 10,
              gap: 8,
            }}
          >
            <Loader2 size={32} className="animate-spin" color="#0F766E" />
            <span style={{ fontSize: 13, color: '#0F766E', fontWeight: 600 }}>
              Đang tải danh sách bảng lương...
            </span>
          </div>
        )}

        <table className="emp-table" style={{ width: '100%', minWidth: 880 }}>
          <thead>
            <tr>
              {isOwnerOrAdmin && (
                <th style={{ width: 44, textAlign: 'center' }}>
                  <input
                    type="checkbox"
                    style={{ accentColor: '#0F766E' }}
                    checked={payslips.length > 0 && selectedIds.length === payslips.length}
                    onChange={(e) => onSelectAll(e.target.checked)}
                  />
                </th>
              )}
              <th style={{ width: 150, whiteSpace: 'nowrap' }}>Mã Payslip</th>
              <th style={{ minWidth: 200, whiteSpace: 'nowrap' }}>Nhân viên</th>
              <th style={{ width: 110, textAlign: 'center', whiteSpace: 'nowrap' }}>Kỳ lương</th>
              <th style={{ width: 120, textAlign: 'center', whiteSpace: 'nowrap' }}>Công / Giờ</th>
              <th style={{ width: 150, textAlign: 'right', whiteSpace: 'nowrap' }}>Tổng thu nhập</th>
              <th style={{ width: 180, textAlign: 'right', whiteSpace: 'nowrap' }}>
                Thực nhận (Net)
              </th>
              <th style={{ width: 180, textAlign: 'center', whiteSpace: 'nowrap' }}>Trạng thái</th>
              <th style={{ width: 140, textAlign: 'center', whiteSpace: 'nowrap' }}>Ngày trả</th>
            </tr>
          </thead>
          <tbody>
            {payslips.length === 0 && !isLoading ? (
              <tr>
                <td
                  colSpan={isOwnerOrAdmin ? 9 : 8}
                  style={{
                    textAlign: 'center',
                    padding: '50px 20px',
                    color: '#94A3B8',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 8 }}>
                    <Inbox size={36} color="#94A3B8" />
                  </div>
                  <div style={{ fontSize: 14, fontWeight: 600, color: '#334155' }}>
                    Chưa có phiếu lương nào cho kỳ {monthLabel}
                  </div>
                  <div style={{ fontSize: 12, marginTop: 4, color: '#64748B' }}>
                    Hệ thống chưa tìm thấy phiếu lương đã tính trong kỳ này.
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'center', gap: 10, marginTop: 14 }}>
                    {periodMonth !== currentMonthIso && (
                      <button
                        type="button"
                        className="emp-btn emp-btn-secondary"
                        onClick={onResetToCurrentMonth}
                        style={{ fontSize: 12, height: 32 }}
                      >
                        Chuyển về tháng hiện tại
                      </button>
                    )}
                    {isOwnerOrAdmin && (
                      <button
                        type="button"
                        className="emp-btn emp-btn-primary"
                        onClick={onOpenCreate}
                        style={{ fontSize: 12, height: 32 }}
                      >
                        + Khởi tạo bảng lương {monthLabel}
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ) : (
              payslips.map((item) => {
                const isSelected = selectedIds.includes(item.id);
                const isPaid = item.status === 'PAID';
                const initials = item.employeeName.split(' ').pop()?.charAt(0).toUpperCase() || 'E';

                return (
                  <tr
                    key={item.id}
                    onClick={() => onViewDetail(item.id)}
                    title="Nhấn để xem chi tiết phiếu lương"
                    style={{
                      background: isSelected ? '#F0FDFA' : undefined,
                      cursor: 'pointer',
                    }}
                  >
                    {isOwnerOrAdmin && (
                      <td
                        style={{ textAlign: 'center', width: 44 }}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          style={{ accentColor: '#0F766E' }}
                          checked={isSelected}
                          onChange={() => onToggleRow(item.id)}
                        />
                      </td>
                    )}
                    <td style={{ whiteSpace: 'nowrap', fontWeight: 600, color: '#0F766E' }}>
                      {item.payslipCode || `#${item.id.substring(0, 8)}`}
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div className="emp-avatar-cell" style={{ flexShrink: 0 }}>
                          {initials}
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <div
                            style={{
                              fontWeight: 600,
                              color: '#0F172A',
                              fontSize: 13.5,
                              lineHeight: 1.3,
                            }}
                          >
                            {item.employeeName}
                          </div>
                          <div
                            style={{
                              fontSize: 12,
                              color: '#64748B',
                              display: 'flex',
                              alignItems: 'center',
                              gap: 4,
                              marginTop: 2,
                              whiteSpace: 'nowrap',
                            }}
                            title={item.branchName}
                          >
                            <Building2 size={12} color="#94A3B8" style={{ flexShrink: 0 }} />
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {item.branchName}
                            </span>
                          </div>
                        </div>
                      </div>
                    </td>
                    <td style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>
                      <span
                        style={{
                          display: 'inline-block',
                          padding: '3px 8px',
                          borderRadius: 6,
                          background: '#F1F5F9',
                          color: '#334155',
                          fontWeight: 600,
                          fontSize: 12,
                        }}
                      >
                        {item.periodMonth.split('-').length === 2
                          ? `Tháng ${item.periodMonth.split('-')[1]}/${item.periodMonth.split('-')[0]}`
                          : item.periodMonth}
                      </span>
                    </td>
                    <td
                      style={{
                        textAlign: 'center',
                        whiteSpace: 'nowrap',
                        fontSize: 12.5,
                        color: '#334155',
                      }}
                    >
                      {item.salaryType === 'HOURLY' ? (
                        <span>
                          <strong>{item.totalWorkHours}</strong> giờ
                        </span>
                      ) : (
                        <span>
                          <strong>{item.workedDays}</strong> công
                        </span>
                      )}
                    </td>
                    <td
                      style={{
                        textAlign: 'right',
                        color: '#475569',
                        fontVariantNumeric: 'tabular-nums',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {formatVND(item.totalEarnings)}
                    </td>
                    <td
                      style={{
                        textAlign: 'right',
                        fontWeight: 800,
                        color: '#047857',
                        fontSize: 14,
                        fontVariantNumeric: 'tabular-nums',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {formatVND(item.netSalary)}
                    </td>
                    <td style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>
                      {isPaid ? (
                        <span
                          style={{
                            fontSize: 13,
                            fontWeight: 600,
                            color: 'var(--green-money)',
                          }}
                        >
                          Đã thanh toán
                        </span>
                      ) : isOwnerOrAdmin ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onPayRow(item);
                          }}
                          style={{
                            background: 'transparent',
                            border: 'none',
                            padding: 0,
                            margin: 0,
                            fontSize: 13,
                            fontWeight: 600,
                            color: 'var(--orange-accent)',
                            cursor: 'pointer',
                          }}
                          title="Chưa thanh toán — Nhấn để chi trả phiếu lương này"
                        >
                          Chưa thanh toán
                        </button>
                      ) : (
                        <span
                          style={{
                            fontSize: 13,
                            fontWeight: 600,
                            color: 'var(--orange-accent)',
                          }}
                        >
                          Chưa thanh toán
                        </span>
                      )}
                    </td>
                    <td
                      style={{
                        textAlign: 'center',
                        fontSize: 12,
                        color: '#64748B',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {formatDate(item.paidAt)}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </>
  );
};
