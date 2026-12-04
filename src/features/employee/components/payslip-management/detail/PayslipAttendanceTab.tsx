/**
 * Tab "Chấm công chi tiết" trong `PayslipDetailModal`: hiển thị từng ca làm việc trong kỳ lương
 * (giờ vào/ra, giờ công thực tế, phút OT, phút đi muộn/về sớm và trạng thái).
 */
import React from 'react';
import { Loader2 } from 'lucide-react';
import type { ScheduleResponse } from '../../../api/scheduleApi';

export interface PayslipAttendanceTabProps {
  periodMonth: string;
  schedules: ScheduleResponse[];
  isLoading: boolean;
  errorMessage: string | null;
}

const fmtTime = (t?: string | null) => {
  if (!t) return '—';
  if (t.includes('T')) return t.split('T')[1].substring(0, 5);
  if (t.includes(' ')) return t.split(' ')[1].substring(0, 5);
  return t.substring(0, 5);
};

const SCHEDULE_STATUS_MAP: Record<string, { label: string; color: string }> = {
  Completed: { label: 'Hoàn thành', color: '#059669' },
  CheckedIn: { label: 'Đang làm', color: 'var(--blue-primary, #0F766E)' },
  InProgress: { label: 'Đang làm', color: 'var(--blue-primary, #0F766E)' },
  Absent: { label: 'Vắng mặt', color: '#DC2626' },
  LeaveApproved: { label: 'Nghỉ phép', color: '#D97706' },
  OnLeave: { label: 'Nghỉ phép', color: '#D97706' },
  Scheduled: { label: 'Đã xếp ca', color: '#64748B' },
};

export const PayslipAttendanceTab: React.FC<PayslipAttendanceTabProps> = ({
  periodMonth,
  schedules,
  isLoading,
  errorMessage,
}) => {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {isLoading ? (
        <div
          style={{
            display: 'flex',
            justifyContent: 'center',
            padding: '40px 0',
            gap: 8,
            color: '#64748B',
            fontSize: 13,
          }}
        >
          <Loader2 size={20} className="animate-spin" color="#0F766E" />
          <span>Đang tải dữ liệu chấm công...</span>
        </div>
      ) : errorMessage ? (
        <div
          style={{
            padding: '12px 14px',
            background: '#FEF2F2',
            border: '1px solid #FCA5A5',
            borderRadius: 8,
            color: '#991B1B',
            fontSize: 13,
          }}
        >
          {errorMessage}
        </div>
      ) : schedules.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '36px 16px', color: '#64748B', fontSize: 13 }}>
          Không có dữ liệu ca làm việc nào trong kỳ {periodMonth}.
        </div>
      ) : (
        <div style={{ overflowX: 'auto', border: '1px solid #E2E8F0', borderRadius: 8 }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
            <thead>
              <tr
                style={{
                  background: '#F8FAFC',
                  borderBottom: '1px solid #E2E8F0',
                  color: '#475569',
                  textAlign: 'left',
                }}
              >
                <th style={{ padding: '9px 12px', fontWeight: 600 }}>Ngày</th>
                <th style={{ padding: '9px 12px', fontWeight: 600 }}>Ca làm việc</th>
                <th style={{ padding: '9px 12px', fontWeight: 600 }}>Vào / Ra</th>
                <th style={{ padding: '9px 12px', fontWeight: 600, textAlign: 'right' }}>Giờ công</th>
                <th style={{ padding: '9px 12px', fontWeight: 600, textAlign: 'right' }}>OT (phút)</th>
                <th style={{ padding: '9px 12px', fontWeight: 600, textAlign: 'right' }}>Muộn / Sớm</th>
                <th style={{ padding: '9px 12px', fontWeight: 600 }}>Trạng thái</th>
              </tr>
            </thead>
            <tbody>
              {schedules.map((s) => {
                const st = SCHEDULE_STATUS_MAP[s.status] || { label: s.status, color: '#475569' };
                return (
                  <tr key={s.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                    <td style={{ padding: '8px 12px', color: '#0F172A', whiteSpace: 'nowrap' }}>
                      {s.workDate.split('T')[0].split('-').reverse().join('/')}
                    </td>
                    <td style={{ padding: '8px 12px', color: '#1E293B' }}>
                      <div style={{ fontWeight: 500 }}>{s.shiftName}</div>
                      <div style={{ fontSize: 11, color: '#64748B' }}>
                        {fmtTime(s.plannedStartTime)} - {fmtTime(s.plannedEndTime)}
                      </div>
                    </td>
                    <td style={{ padding: '8px 12px', color: '#334155', whiteSpace: 'nowrap' }}>
                      {fmtTime(s.checkInTime)} → {fmtTime(s.checkOutTime)}
                    </td>
                    <td style={{ padding: '8px 12px', textAlign: 'right', fontWeight: 600, color: '#0F172A' }}>
                      {s.actualWorkHours ?? 0}h
                    </td>
                    <td
                      style={{
                        padding: '8px 12px',
                        textAlign: 'right',
                        color: s.overtimeMinutes > 0 ? '#0F766E' : '#64748B',
                      }}
                    >
                      {s.overtimeMinutes || 0}
                    </td>
                    <td
                      style={{
                        padding: '8px 12px',
                        textAlign: 'right',
                        color: s.lateMinutes > 0 || s.earlyLeaveMinutes > 0 ? '#DC2626' : '#64748B',
                      }}
                    >
                      {s.lateMinutes || 0}p / {s.earlyLeaveMinutes || 0}p
                    </td>
                    <td style={{ padding: '8px 12px', fontWeight: 600, color: st.color }}>
                      {st.label}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
