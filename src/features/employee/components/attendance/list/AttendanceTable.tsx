/**
 * Bảng ma trận chấm công theo Ca làm việc × 7 ngày trong tuần, kèm menu thao tác nổi
 * (phân biệt quyền Chủ cửa hàng và Nhân viên) và thanh chú thích 5 trạng thái chấm công.
 */
import React from 'react';
import {
  Check,
  Clock,
  RefreshCw,
  AlertCircle,
  Eye,
  Edit3,
  History,
  LogIn,
  LogOut,
} from 'lucide-react';
import type { AttendanceRecord } from '../../../types';
import { ScheduleRequestType } from '../../../types/scheduleApprovalTypes';
import type { WeekDayHeader } from '../../work-schedule/list/weekDateUtils';
import type { ShiftRowItem } from './attendancePageUtils';

export interface AttendanceMenuPosition {
  top?: number;
  bottom?: number;
  left?: number;
  right?: number;
}

export interface AttendanceTableProps {
  isStoreOwnerOrAdmin: boolean;
  isEmployeeRole: boolean;
  isLoading: boolean;
  errorMessage: string | null;
  searchEmployee: string;
  weekLabel: string;
  daysHeader: WeekDayHeader[];
  shifts: ShiftRowItem[];
  filteredRecords: AttendanceRecord[];
  openMenuScheduleId: string | null;
  menuPosition: AttendanceMenuPosition | null;
  onToggleMenu: (
    scheduleId: string,
    position: AttendanceMenuPosition | null
  ) => void;
  onClearSearch: () => void;
  onRetry: () => void;
  onOpenDetail: (record: AttendanceRecord, mode: 'view' | 'edit') => void;
  onOpenCreateRequest: (record: AttendanceRecord, type: ScheduleRequestType) => void;
  onOpenHistory: (record: AttendanceRecord) => void;
}

const MENU_ITEM_STYLE: React.CSSProperties = {
  width: '100%',
  padding: '8px 12px',
  fontSize: 12.5,
  cursor: 'pointer',
  color: '#1E293B',
  background: 'none',
  border: 'none',
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  textAlign: 'left',
  transition: 'background 0.12s ease',
};

const LEGEND_ITEMS = [
  { color: '#2563EB', label: 'Đúng giờ' },
  { color: '#A855F7', label: 'Đi muộn / Về sớm' },
  { color: '#EF4444', label: 'Chấm công thiếu' },
  { color: '#F97316', label: 'Chưa chấm công' },
  { color: '#94A3B8', label: 'Nghỉ làm' },
];

const renderStatusPill = (att: AttendanceRecord) => {
  if (att.status === 'ontime') {
    return (
      <span style={{ fontSize: 11, color: '#2563EB', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
        <span style={{ width: 13, height: 13, borderRadius: '50%', background: '#2563EB', color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
          <Check size={9} strokeWidth={3} />
        </span>
        <span>Đúng giờ</span>
      </span>
    );
  }
  if (att.status === 'late' || att.status === 'early') {
    return (
      <span style={{ fontSize: 11, color: '#9333EA', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
        <span style={{ width: 13, height: 13, borderRadius: '50%', background: '#A855F7', color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
          <Check size={9} strokeWidth={3} />
        </span>
        <span>{att.status === 'late' ? `Muộn ${att.lateMinutes}p` : 'Về sớm'}</span>
      </span>
    );
  }
  if (att.status === 'missing') {
    return (
      <span style={{ fontSize: 11, color: '#DC2626', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
        <span style={{ width: 13, height: 13, borderRadius: '50%', background: '#EF4444', color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
          <Check size={9} strokeWidth={3} />
        </span>
        <span>Chấm công thiếu</span>
      </span>
    );
  }
  if (att.status === 'not_checked') {
    return (
      <span style={{ fontSize: 11, color: '#EA580C', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
        <span style={{ width: 13, height: 13, borderRadius: '50%', background: '#F97316', color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
          <Check size={9} strokeWidth={3} />
        </span>
        <span>Chưa chấm công</span>
      </span>
    );
  }
  if (att.status === 'absent') {
    return (
      <span style={{ fontSize: 11, color: '#64748B', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
        <span style={{ width: 13, height: 13, borderRadius: '50%', background: '#94A3B8', color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
          <Check size={9} strokeWidth={3} />
        </span>
        <span>
          {att.approvalType === 'PAID_LEAVE'
            ? 'Nghỉ có lương'
            : att.approvalType === 'UNPAID_LEAVE'
              ? 'Nghỉ không lương'
              : 'Nghỉ làm'}
        </span>
      </span>
    );
  }
  return null;
};

export const AttendanceTable: React.FC<AttendanceTableProps> = ({
  isStoreOwnerOrAdmin,
  isEmployeeRole,
  isLoading,
  errorMessage,
  searchEmployee,
  weekLabel,
  daysHeader,
  shifts,
  filteredRecords,
  openMenuScheduleId,
  menuPosition,
  onToggleMenu,
  onClearSearch,
  onRetry,
  onOpenDetail,
  onOpenCreateRequest,
  onOpenHistory,
}) => {
  const isOwnerView = isStoreOwnerOrAdmin || !isEmployeeRole;

  return (
    <>
      {/* Thông báo lỗi nếu có */}
      {errorMessage && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: '#FEF2F2',
            border: '1px solid #FECACA',
            borderRadius: 8,
            padding: '12px 16px',
            marginBottom: 16,
            color: '#B91C1C',
            fontSize: 13,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <AlertCircle size={18} />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            className="emp-btn emp-btn-secondary"
            style={{ fontSize: 12, padding: '4px 10px' }}
            onClick={onRetry}
          >
            Thử lại
          </button>
        </div>
      )}

      {/* Ma trận bảng chấm công theo ca và ngày */}
      <div className="emp-table-container" style={{ overflowX: 'auto' }}>
        {isLoading ? (
          <div style={{ padding: 48, textAlign: 'center', color: '#64748B' }}>
            <RefreshCw
              size={28}
              className="emp-spin"
              style={{ margin: '0 auto 12px', display: 'block', color: '#0F766E' }}
            />
            <div style={{ fontWeight: 600 }}>Đang tải dữ liệu điểm danh thực tế từ máy chủ...</div>
          </div>
        ) : (shifts.length === 0 && filteredRecords.length === 0) ||
          (Boolean(searchEmployee.trim()) && filteredRecords.length === 0) ? (
          <div style={{ padding: 48, textAlign: 'center', color: '#64748B' }}>
            <Clock size={36} style={{ margin: '0 auto 12px', display: 'block', color: '#CBD5E1' }} />
            <div style={{ fontWeight: 700, fontSize: 15, color: '#0F172A' }}>
              {searchEmployee.trim()
                ? 'Không tìm thấy nhân viên phù hợp'
                : 'Không có dữ liệu ca làm việc hoặc chấm công'}
            </div>
            <p style={{ fontSize: 13, color: '#64748B', marginTop: 4 }}>
              {searchEmployee.trim()
                ? `Không có kết quả nào khớp với "${searchEmployee.trim()}".`
                : `Không tìm thấy ca làm việc nào trong tuần này (${weekLabel}). Hãy phân ca trước tại mục "Lịch làm việc".`}
            </p>
            <button
              type="button"
              className="emp-btn emp-btn-secondary"
              style={{ marginTop: 12 }}
              onClick={searchEmployee.trim() ? onClearSearch : onRetry}
            >
              {searchEmployee.trim() ? 'Xóa tìm kiếm' : 'Tải lại trang'}
            </button>
          </div>
        ) : (
          <table className="emp-table" style={{ tableLayout: 'fixed', width: '100%', minWidth: 1100 }}>
            <colgroup>
              <col style={{ width: 200 }} />
              {daysHeader.map((d) => (
                <col key={d.key} style={{ width: 'calc((100% - 200px) / 7)' }} />
              ))}
            </colgroup>
            <thead>
              <tr>
                <th style={{ width: 200, textAlign: 'left' }}>Ca làm việc</th>
                {daysHeader.map((d) => (
                  <th
                    key={d.key}
                    style={{
                      width: 'calc((100% - 200px) / 7)',
                      textAlign: 'center',
                      background: d.isToday ? '#E0F2FE' : undefined,
                      color: d.isToday ? '#0369A1' : undefined,
                    }}
                  >
                    <div>{d.label}</div>
                    <div style={{ fontSize: 15, fontWeight: 700 }}>{d.date}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shifts.map((sh, shiftIndex) => (
                <tr key={sh.id} style={{ minHeight: 90 }}>
                  <td style={{ verticalAlign: 'top', padding: 12 }}>
                    <div style={{ fontWeight: 700, color: '#0F172A' }}>{sh.name}</div>
                    <div style={{ fontSize: 12, color: '#64748B', marginTop: 4 }}>
                      {sh.startTime} - {sh.endTime}
                    </div>
                  </td>

                  {daysHeader.map((day, dayIndex) => {
                    const isRightAligned = dayIndex >= 4;
                    const dayRecords = filteredRecords.filter((r) => {
                      const matchDay = r.workDateIso
                        ? r.workDateIso === day.dateIso
                        : r.dayOfWeek === day.key;
                      const matchShift =
                        (r.shiftConfigId &&
                          (r.shiftConfigId === sh.id || sh.ids?.includes(r.shiftConfigId))) ||
                        (r.shiftCode && sh.codes?.includes(r.shiftCode.trim().toLowerCase())) ||
                        (r.shiftCode &&
                          sh.code &&
                          r.shiftCode.trim().toLowerCase() === sh.code.trim().toLowerCase()) ||
                        (r.shiftName &&
                          sh.name &&
                          r.shiftName.trim().toLowerCase() === sh.name.trim().toLowerCase()) ||
                        r.shiftId === sh.id;
                      return matchDay && matchShift;
                    });

                    return (
                      <td
                        key={day.key}
                        style={{
                          verticalAlign: 'top',
                          padding: 8,
                          background: day.isToday ? '#F0F9FF' : undefined,
                        }}
                      >
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                          {dayRecords.map((att) => {
                            const isMenuOpen = openMenuScheduleId === att.id;
                            return (
                              <div key={att.id} style={{ position: 'relative', width: '100%' }}>
                                <div
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (isMenuOpen) {
                                      onToggleMenu(att.id, null);
                                      return;
                                    }
                                    const rect = e.currentTarget.getBoundingClientRect();
                                    const estimatedMenuHeight = isOwnerView ? 130 : 230;
                                    const isLastRow =
                                      shifts.length > 1 && shiftIndex === shifts.length - 1;
                                    const openUpward =
                                      (isLastRow ||
                                        window.innerHeight - rect.bottom <
                                          estimatedMenuHeight + 16) &&
                                      rect.top > estimatedMenuHeight;
                                    onToggleMenu(att.id, {
                                      top: openUpward ? undefined : rect.bottom + 4,
                                      bottom: openUpward
                                        ? window.innerHeight - rect.top + 4
                                        : undefined,
                                      left: isRightAligned ? undefined : Math.max(8, rect.left),
                                      right: isRightAligned
                                        ? Math.max(8, window.innerWidth - rect.right)
                                        : undefined,
                                    });
                                  }}
                                  style={{
                                    background: '#FFFFFF',
                                    border: '1px solid #E2E8F0',
                                    borderRadius: 8,
                                    padding: '6px 8px',
                                    cursor: 'pointer',
                                    boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
                                    transition: 'all 0.15s ease',
                                  }}
                                  title={
                                    isOwnerView
                                      ? 'Bấm để xem chi tiết hoặc cập nhật chấm công thủ công'
                                      : 'Bấm để xem chi tiết hoặc gửi yêu cầu'
                                  }
                                >
                                  <div style={{ fontWeight: 600, fontSize: 12, color: '#0F172A' }}>
                                    {att.employeeName}
                                  </div>
                                  <div style={{ fontSize: 11, color: '#64748B', marginTop: 2 }}>
                                    {att.checkInTime
                                      ? `${att.checkInTime} - ${att.checkOutTime || '...'}`
                                      : att.approvalType === 'PAID_LEAVE'
                                        ? 'Nghỉ phép có lương'
                                        : att.approvalType === 'UNPAID_LEAVE'
                                          ? 'Nghỉ không lương'
                                          : 'Chưa check-in'}
                                  </div>
                                  <div style={{ marginTop: 4 }}>{renderStatusPill(att)}</div>
                                </div>

                                {isMenuOpen && menuPosition && (
                                  <div
                                    style={{
                                      position: 'fixed',
                                      top: menuPosition.top,
                                      bottom: menuPosition.bottom,
                                      left: menuPosition.left,
                                      right: menuPosition.right,
                                      zIndex: 9999,
                                      background: '#FFFFFF',
                                      boxShadow:
                                        '0 10px 25px -5px rgba(15, 23, 42, 0.15), 0 8px 10px -6px rgba(15, 23, 42, 0.1)',
                                      borderRadius: 8,
                                      border: '1px solid #E2E8F0',
                                      minWidth: 220,
                                      overflow: 'hidden',
                                      textAlign: 'left',
                                    }}
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <div
                                      style={{
                                        padding: '8px 12px',
                                        background: '#F8FAFC',
                                        borderBottom: '1px solid #F1F5F9',
                                        fontSize: 11,
                                        fontWeight: 600,
                                        color: '#475569',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                      }}
                                    >
                                      <span
                                        style={{
                                          maxWidth: 130,
                                          overflow: 'hidden',
                                          textOverflow: 'ellipsis',
                                          whiteSpace: 'nowrap',
                                        }}
                                      >
                                        {att.employeeName}
                                      </span>
                                      <span style={{ color: '#0F766E', fontWeight: 700 }}>
                                        {att.checkInTime || sh.startTime}
                                      </span>
                                    </div>

                                    {isOwnerView ? (
                                      <div style={{ padding: '4px 0' }}>
                                        <button
                                          type="button"
                                          style={MENU_ITEM_STYLE}
                                          onMouseEnter={(e) =>
                                            (e.currentTarget.style.background = '#F0FDFA')
                                          }
                                          onMouseLeave={(e) =>
                                            (e.currentTarget.style.background = 'transparent')
                                          }
                                          onClick={() => onOpenDetail(att, 'view')}
                                        >
                                          <Eye size={14} color="#0F766E" />
                                          <span>Xem chi tiết chấm công</span>
                                        </button>

                                        <button
                                          type="button"
                                          style={MENU_ITEM_STYLE}
                                          onMouseEnter={(e) =>
                                            (e.currentTarget.style.background = '#F0FDFA')
                                          }
                                          onMouseLeave={(e) =>
                                            (e.currentTarget.style.background = 'transparent')
                                          }
                                          onClick={() => onOpenDetail(att, 'edit')}
                                        >
                                          <Edit3 size={14} color="#2563EB" />
                                          <span>Cập nhật chấm công thủ công</span>
                                        </button>
                                      </div>
                                    ) : (
                                      <div style={{ padding: '4px 0' }}>
                                        <button
                                          type="button"
                                          style={MENU_ITEM_STYLE}
                                          onMouseEnter={(e) =>
                                            (e.currentTarget.style.background = '#F0FDFA')
                                          }
                                          onMouseLeave={(e) =>
                                            (e.currentTarget.style.background = 'transparent')
                                          }
                                          onClick={() => onOpenDetail(att, 'view')}
                                        >
                                          <Eye size={14} color="#0F766E" />
                                          <span>Xem chi tiết chấm công</span>
                                        </button>

                                        <button
                                          type="button"
                                          style={MENU_ITEM_STYLE}
                                          onMouseEnter={(e) =>
                                            (e.currentTarget.style.background = '#F0FDFA')
                                          }
                                          onMouseLeave={(e) =>
                                            (e.currentTarget.style.background = 'transparent')
                                          }
                                          onClick={() => {
                                            onToggleMenu(att.id, null);
                                            onOpenCreateRequest(
                                              att,
                                              ScheduleRequestType.CheckInIncident
                                            );
                                          }}
                                        >
                                          <LogIn size={14} color="#0F766E" />
                                          <span>Sự cố Check-in (Vào ca)</span>
                                        </button>

                                        <button
                                          type="button"
                                          style={MENU_ITEM_STYLE}
                                          onMouseEnter={(e) =>
                                            (e.currentTarget.style.background = '#F0FDFA')
                                          }
                                          onMouseLeave={(e) =>
                                            (e.currentTarget.style.background = 'transparent')
                                          }
                                          onClick={() => {
                                            onToggleMenu(att.id, null);
                                            onOpenCreateRequest(
                                              att,
                                              ScheduleRequestType.CheckOutIncident
                                            );
                                          }}
                                        >
                                          <LogOut size={14} color="#D97706" />
                                          <span>Sự cố Check-out (Ra ca)</span>
                                        </button>

                                        <button
                                          type="button"
                                          style={MENU_ITEM_STYLE}
                                          onMouseEnter={(e) =>
                                            (e.currentTarget.style.background = '#F0FDFA')
                                          }
                                          onMouseLeave={(e) =>
                                            (e.currentTarget.style.background = 'transparent')
                                          }
                                          onClick={() => {
                                            onToggleMenu(att.id, null);
                                            onOpenCreateRequest(att, ScheduleRequestType.Overtime);
                                          }}
                                        >
                                          <Clock size={14} color="#2563EB" />
                                          <span>Làm thêm giờ (OT)</span>
                                        </button>

                                        <div
                                          style={{ height: 1, background: '#F1F5F9', margin: '4px 0' }}
                                        />

                                        <button
                                          type="button"
                                          style={MENU_ITEM_STYLE}
                                          onMouseEnter={(e) =>
                                            (e.currentTarget.style.background = '#F0FDFA')
                                          }
                                          onMouseLeave={(e) =>
                                            (e.currentTarget.style.background = 'transparent')
                                          }
                                          onClick={() => onOpenHistory(att)}
                                        >
                                          <History size={14} color="#64748B" />
                                          <span>Lịch sử các yêu cầu của ca</span>
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })}

                          {dayRecords.length === 0 && (
                            <div
                              style={{
                                fontSize: 11,
                                color: '#CBD5E1',
                                textAlign: 'center',
                                padding: 8,
                              }}
                            >
                              -
                            </div>
                          )}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Chú thích trạng thái chấm công */}
      <div style={{ display: 'flex', justifyContent: 'center', marginTop: 16 }}>
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 28,
            background: '#FFFFFF',
            border: '1px solid #E2E8F0',
            borderRadius: 9999,
            padding: '8px 24px',
            boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
            fontSize: 13,
            color: '#334155',
            flexWrap: 'wrap',
          }}
        >
          {LEGEND_ITEMS.map((item) => (
            <div key={item.label} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span
                style={{
                  width: 17,
                  height: 17,
                  borderRadius: '50%',
                  background: item.color,
                  color: '#FFFFFF',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Check size={11} strokeWidth={3} />
              </span>
              <span style={{ fontWeight: 500 }}>{item.label}</span>
            </div>
          ))}
        </div>
      </div>
    </>
  );
};
