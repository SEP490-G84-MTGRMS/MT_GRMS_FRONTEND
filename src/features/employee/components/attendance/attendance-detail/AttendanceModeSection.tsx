/**
 * Khu vực thiết lập chế độ chấm công thủ công 3 tiêu chí (`Đi làm`, `Nghỉ phép hưởng lương`,
 * `Nghỉ không lương`) kèm giải thích chế độ nghỉ và ô nhập giờ Vào / Ra.
 */
import React from 'react';
import { Clock, Info } from 'lucide-react';
import type { AttendanceModeType } from './attendanceDetailUtils';

interface AttendanceModeSectionProps {
  attendanceType: AttendanceModeType;
  durationHours: number;
  hasCheckIn: boolean;
  checkInTime: string;
  hasCheckOut: boolean;
  checkOutTime: string;
  onChangeType: (type: AttendanceModeType) => void;
  onToggleCheckIn: (checked: boolean) => void;
  onChangeCheckInTime: (value: string) => void;
  onToggleCheckOut: (checked: boolean) => void;
  onChangeCheckOutTime: (value: string) => void;
  onShowInfo: (title: string, message: string) => void;
}

export const AttendanceModeSection: React.FC<AttendanceModeSectionProps> = ({
  attendanceType,
  durationHours,
  hasCheckIn,
  checkInTime,
  hasCheckOut,
  checkOutTime,
  onChangeType,
  onToggleCheckIn,
  onChangeCheckInTime,
  onToggleCheckOut,
  onChangeCheckOutTime,
  onShowInfo,
}) => {
  return (
    <div
      style={{
        background: '#FFFFFF',
        border: '1px solid #E2E8F0',
        borderRadius: 10,
        padding: '16px 20px',
      }}
    >
      <div style={{ fontWeight: 700, fontSize: 14, color: '#0F172A', marginBottom: 12 }}>
        Thiết lập chấm công
      </div>

      {/* Radio Group */}
      <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap', marginBottom: 16 }}>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
          <input
            type="radio"
            name="attType"
            checked={attendanceType === 'working'}
            onChange={() => onChangeType('working')}
            style={{ accentColor: '#0F766E' }}
          />
          <span>Đi làm</span>
        </label>

        <label
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            fontSize: 13,
            fontWeight: attendanceType === 'paid_leave' ? 600 : 400,
            color: attendanceType === 'paid_leave' ? '#0F766E' : '#475569',
            cursor: 'pointer',
          }}
        >
          <input
            type="radio"
            name="attType"
            checked={attendanceType === 'paid_leave'}
            onChange={() => onChangeType('paid_leave')}
            style={{ accentColor: '#0F766E' }}
          />
          <span>Nghỉ phép hưởng lương</span>
          <span
            title="Xem giải thích chế độ Nghỉ phép hưởng lương"
            style={{ display: 'inline-flex', cursor: 'pointer' }}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onShowInfo(
                'Nghỉ phép hưởng lương',
                'Nhân viên nghỉ ca này nhưng vẫn được tính đủ số giờ làm việc định mức của ca để tính lương (không yêu cầu chấm công Vào/Ra).'
              );
            }}
          >
            <Info size={14} color="#0F766E" />
          </span>
        </label>

        <label
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            fontSize: 13,
            fontWeight: attendanceType === 'unpaid_leave' ? 600 : 400,
            color: attendanceType === 'unpaid_leave' ? '#DC2626' : '#475569',
            cursor: 'pointer',
          }}
        >
          <input
            type="radio"
            name="attType"
            checked={attendanceType === 'unpaid_leave'}
            onChange={() => onChangeType('unpaid_leave')}
            style={{ accentColor: '#0F766E' }}
          />
          <span>Nghỉ không lương</span>
          <span
            title="Xem giải thích chế độ Nghỉ không lương"
            style={{ display: 'inline-flex', cursor: 'pointer' }}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onShowInfo(
                'Nghỉ không lương',
                'Ca làm việc được đánh dấu nghỉ không hưởng lương, số giờ công thực tế được tính là 0 giờ và chuyển trạng thái ca sang Đã hủy.'
              );
            }}
          >
            <Info size={14} color="#64748B" />
          </span>
        </label>
      </div>

      {attendanceType === 'paid_leave' && (
        <div
          style={{
            background: '#EFF6FF',
            border: '1px solid #BFDBFE',
            borderRadius: 8,
            padding: '10px 14px',
            fontSize: 12.5,
            color: '#1E40AF',
            display: 'flex',
            alignItems: 'flex-start',
            gap: 8,
            lineHeight: 1.5,
          }}
        >
          <Info size={15} color="#2563EB" style={{ flexShrink: 0, marginTop: 2 }} />
          <span>
            Ca này sẽ được ghi nhận là <b>Nghỉ phép hưởng lương</b>: không cần dữ liệu check-in/out và
            vẫn được tính đủ <b>{durationHours} giờ</b> công định mức.
          </span>
        </div>
      )}

      {attendanceType === 'unpaid_leave' && (
        <div
          style={{
            background: '#FEF2F2',
            border: '1px solid #FECACA',
            borderRadius: 8,
            padding: '10px 14px',
            fontSize: 12.5,
            color: '#991B1B',
            display: 'flex',
            alignItems: 'flex-start',
            gap: 8,
            lineHeight: 1.5,
          }}
        >
          <Info size={15} color="#DC2626" style={{ flexShrink: 0, marginTop: 2 }} />
          <span>
            Ca này sẽ được ghi nhận là <b>Nghỉ không lương</b>: xóa giờ vào/ra và tính{' '}
            <b>0 giờ</b> công khi tổng hợp bảng lương.
          </span>
        </div>
      )}

      {attendanceType === 'working' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, paddingTop: 4 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                width: 80,
                fontSize: 13,
                fontWeight: 600,
                color: '#0F172A',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={hasCheckIn}
                onChange={(e) => onToggleCheckIn(e.target.checked)}
                style={{ accentColor: '#0F766E' }}
              />
              <span>Vào</span>
            </label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <input
                type="time"
                className="emp-form-input"
                value={checkInTime}
                onChange={(e) => onChangeCheckInTime(e.target.value)}
                disabled={!hasCheckIn}
                style={{ width: 130, height: 34, fontSize: 13 }}
              />
              <Clock size={15} color="#64748B" />
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                width: 80,
                fontSize: 13,
                fontWeight: 600,
                color: '#0F172A',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={hasCheckOut}
                onChange={(e) => onToggleCheckOut(e.target.checked)}
                style={{ accentColor: '#0F766E' }}
              />
              <span>Ra</span>
            </label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <input
                type="time"
                className="emp-form-input"
                value={checkOutTime}
                onChange={(e) => onChangeCheckOutTime(e.target.value)}
                disabled={!hasCheckOut}
                style={{ width: 130, height: 34, fontSize: 13 }}
              />
              <Clock size={15} color="#64748B" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
