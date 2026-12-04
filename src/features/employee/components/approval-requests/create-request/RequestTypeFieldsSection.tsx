/**
 * Khu vực render các ô nhập đặc thù theo từng loại phiếu yêu cầu:
 * Nghỉ phép, Đổi ca, Sự cố Check-in, Sự cố Check-out và Làm thêm giờ (OT).
 */
import React from 'react';
import {
  ScheduleRequestType,
  LeaveType,
  LeaveTypeLabels,
} from '../../../types/scheduleApprovalTypes';
import { safeFormatTime } from '../shared/approvalRequestMeta';
import type { ScheduleSelectionItem } from './scheduleRequestValidators';

export interface RequestTypeFieldsSectionProps {
  requestType: ScheduleRequestType;
  selectedSchedule: ScheduleSelectionItem | null;
  leaveType: LeaveType;
  isPaidLeaveRequested: boolean;
  checkInTime: string;
  checkOutTime: string;
  overtimeMinutes: number;
  overtimeError: string | null;
  onChangeLeaveType: (value: LeaveType) => void;
  onChangeIsPaidLeaveRequested: (value: boolean) => void;
  onChangeCheckInTime: (value: string) => void;
  onChangeCheckOutTime: (value: string) => void;
  onChangeOvertimeMinutes: (value: number) => void;
}

export const RequestTypeFieldsSection: React.FC<RequestTypeFieldsSectionProps> = ({
  requestType,
  selectedSchedule,
  leaveType,
  isPaidLeaveRequested,
  checkInTime,
  checkOutTime,
  overtimeMinutes,
  overtimeError,
  onChangeLeaveType,
  onChangeIsPaidLeaveRequested,
  onChangeCheckInTime,
  onChangeCheckOutTime,
  onChangeOvertimeMinutes,
}) => {
  if (requestType === ScheduleRequestType.LeaveRequest) {
    return (
      <div
        style={{
          padding: 12,
          background: '#F8FAFC',
          borderRadius: 8,
          border: '1px solid #E2E8F0',
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
        }}
      >
        <div>
          <label
            style={{
              fontSize: 12,
              fontWeight: 600,
              color: '#334155',
              display: 'block',
              marginBottom: 4,
            }}
          >
            Hình thức nghỉ
          </label>
          <select
            className="emp-form-select"
            value={leaveType}
            onChange={(e) => onChangeLeaveType(e.target.value as LeaveType)}
            style={{ width: '100%', height: 38, fontSize: 13, background: '#FFFFFF' }}
          >
            {Object.entries(LeaveTypeLabels).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </div>

        <label
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            fontSize: 13,
            color: '#334155',
            cursor: 'pointer',
            userSelect: 'none',
          }}
        >
          <input
            type="checkbox"
            checked={isPaidLeaveRequested}
            onChange={(e) => onChangeIsPaidLeaveRequested(e.target.checked)}
            style={{
              width: 16,
              height: 16,
              accentColor: '#0F766E',
              cursor: 'pointer',
            }}
          />
          <span>Đề xuất tính hưởng lương (nếu còn ngày phép năm)</span>
        </label>
      </div>
    );
  }

  if (requestType === ScheduleRequestType.ShiftSwap) {
    return (
      <div
        style={{
          padding: '10px 12px',
          background: '#F0FDFA',
          borderRadius: 8,
          border: '1px solid #CCFBF1',
          fontSize: 12.5,
          color: '#115E59',
          lineHeight: 1.5,
        }}
      >
        Vui lòng ghi rõ <b>thông tin ca muốn đổi</b> (ngày/ca mong muốn hoặc người đổi cùng nếu có) và{' '}
        <b>lý do</b> ở ô bên dưới để Chủ cửa hàng xem xét phê duyệt và sắp xếp lại lịch làm việc.
      </div>
    );
  }

  if (requestType === ScheduleRequestType.CheckInIncident) {
    return (
      <div
        style={{
          padding: 12,
          background: '#F8FAFC',
          borderRadius: 8,
          border: '1px solid #E2E8F0',
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span style={{ fontSize: 12, fontWeight: 600, color: '#334155' }}>
            Giờ vào ca thực tế đề xuất
          </span>
          <button
            type="button"
            onClick={() => {
              if (selectedSchedule?.plannedStartTime) {
                onChangeCheckInTime(safeFormatTime(selectedSchedule.plannedStartTime, '08:00'));
              }
            }}
            style={{
              border: 'none',
              background: 'transparent',
              color: '#0F766E',
              fontSize: 11,
              fontWeight: 600,
              cursor: 'pointer',
              textDecoration: 'underline',
            }}
          >
            Theo giờ ca chuẩn
          </button>
        </div>

        <div>
          <input
            type="time"
            className="emp-form-input"
            value={checkInTime}
            onChange={(e) => onChangeCheckInTime(e.target.value)}
            style={{ width: '100%', height: 38, fontSize: 13, background: '#FFFFFF' }}
            required
          />
        </div>

        <div
          style={{
            padding: '8px 10px',
            background: '#ECFDF5',
            borderRadius: 6,
            border: '1px solid #A7F3D0',
            fontSize: 12,
            color: '#065F46',
            display: 'flex',
            alignItems: 'center',
            gap: 6,
          }}
        >
          <span>💡</span>
          <span>
            <strong>Mở ca ngay:</strong> Gửi đơn báo sự cố Check-in thành công sẽ tự động kích hoạt
            giờ vào ca để bạn có thể mở ca bán hàng POS ngay lập tức. Chủ cửa hàng sẽ đối soát ảnh
            minh chứng sau.
          </span>
        </div>
      </div>
    );
  }

  if (requestType === ScheduleRequestType.CheckOutIncident) {
    return (
      <div
        style={{
          padding: 12,
          background: '#F8FAFC',
          borderRadius: 8,
          border: '1px solid #E2E8F0',
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span style={{ fontSize: 12, fontWeight: 600, color: '#334155' }}>
            Giờ ra ca thực tế đề xuất
          </span>
          <button
            type="button"
            onClick={() => {
              if (selectedSchedule?.plannedEndTime) {
                onChangeCheckOutTime(safeFormatTime(selectedSchedule.plannedEndTime, '17:00'));
              }
            }}
            style={{
              border: 'none',
              background: 'transparent',
              color: '#0F766E',
              fontSize: 11,
              fontWeight: 600,
              cursor: 'pointer',
              textDecoration: 'underline',
            }}
          >
            Theo giờ ca chuẩn
          </button>
        </div>

        <div>
          <input
            type="time"
            className="emp-form-input"
            value={checkOutTime}
            onChange={(e) => onChangeCheckOutTime(e.target.value)}
            style={{ width: '100%', height: 38, fontSize: 13, background: '#FFFFFF' }}
            required
          />
        </div>

        <div
          style={{
            padding: '8px 10px',
            background: '#EFF6FF',
            borderRadius: 6,
            border: '1px solid #BFDBFE',
            fontSize: 12,
            color: '#1E40AF',
            display: 'flex',
            alignItems: 'center',
            gap: 6,
          }}
        >
          <span>ℹ️</span>
          <span>
            <strong>Báo sự cố Check-out:</strong> Áp dụng khi bạn đã đóng ca POS nhưng không thể
            quét FaceID ra về hoặc quên chấm công ra. Đơn sẽ được gửi cho Chủ duyệt để chốt giờ làm
            thực tế.
          </span>
        </div>
      </div>
    );
  }

  if (requestType === ScheduleRequestType.Overtime) {
    return (
      <div
        style={{
          padding: 12,
          background: '#F8FAFC',
          borderRadius: 8,
          border: '1px solid #E2E8F0',
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <label style={{ fontSize: 12, fontWeight: 600, color: '#334155' }}>
            Số phút tăng ca đề xuất
          </label>
          <span style={{ fontSize: 12, fontWeight: 600, color: '#0F766E' }}>
            {(overtimeMinutes / 60).toFixed(1)} giờ
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <input
            type="number"
            min={15}
            max={480}
            step={15}
            className="emp-form-input"
            value={overtimeMinutes}
            onChange={(e) => onChangeOvertimeMinutes(parseInt(e.target.value, 10) || 0)}
            style={{
              width: 110,
              height: 38,
              fontSize: 13,
              background: '#FFFFFF',
              borderColor: overtimeError ? '#EF4444' : undefined,
            }}
            required
          />
          <span style={{ fontSize: 13, color: '#64748B' }}>phút</span>

          <div style={{ display: 'flex', gap: 6, marginLeft: 'auto' }}>
            {[30, 60, 90, 120].map((mins) => (
              <button
                key={mins}
                type="button"
                onClick={() => onChangeOvertimeMinutes(mins)}
                style={{
                  border: overtimeMinutes === mins ? '1px solid #0F766E' : '1px solid #CBD5E1',
                  background: overtimeMinutes === mins ? '#F0FDFA' : '#FFFFFF',
                  color: overtimeMinutes === mins ? '#0F766E' : '#475569',
                  fontWeight: 600,
                  fontSize: 11,
                  padding: '4px 8px',
                  borderRadius: 6,
                  cursor: 'pointer',
                }}
              >
                +{mins}p
              </button>
            ))}
          </div>
        </div>
        {overtimeError && (
          <div style={{ fontSize: 12, color: '#DC2626', marginTop: 4 }}>• {overtimeError}</div>
        )}
      </div>
    );
  }

  return null;
};
