/**
 * Thẻ hiển thị chi tiết một phiếu yêu cầu phê duyệt ca làm việc (nhân viên, ca làm, loại đơn,
 * nội dung chi tiết, phản hồi duyệt, ảnh minh chứng và nút Duyệt / Từ chối).
 */
import React from 'react';
import {
  ScheduleRequestType,
  ScheduleRequestTypeLabels,
  ScheduleApprovalStatus,
  LeaveTypeLabels,
  type ScheduleApprovalRequestDto,
} from '../../../types/scheduleApprovalTypes';
import { safeFormatTime } from '../shared/approvalRequestMeta';

export interface ApprovalRequestCardProps {
  request: ScheduleApprovalRequestDto;
  onAction: (req: ScheduleApprovalRequestDto, approve: boolean) => void;
}

export const ApprovalRequestCard: React.FC<ApprovalRequestCardProps> = ({ request: r, onAction }) => {
  return (
    <div
      style={{
        border: '1px solid #E2E8F0',
        borderRadius: 10,
        padding: '12px 16px',
        background: '#FFFFFF',
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 2 }}>
            <span style={{ fontWeight: 700, fontSize: 14, color: '#0F172A' }}>
              {r.employeeName}
            </span>
            <span style={{ fontSize: 12, color: '#64748B' }}>({r.employeeCode})</span>
            <span
              style={{
                fontSize: 11,
                fontWeight: 600,
                padding: '2px 8px',
                borderRadius: 6,
                background: '#EFF6FF',
                color: '#2563EB',
              }}
            >
              {ScheduleRequestTypeLabels[r.requestType] || r.requestType}
            </span>
          </div>
          <div style={{ fontSize: 12, color: '#64748B' }}>
            Ca: <b style={{ color: '#334155' }}>{r.shiftName}</b> (
            {safeFormatTime(r.plannedStartTime)} - {safeFormatTime(r.plannedEndTime)}) • Ngày:{' '}
            {r.workDate?.slice(0, 10)}
          </div>
        </div>

        {r.status === ScheduleApprovalStatus.Pending && (
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              onClick={() => onAction(r, false)}
              style={{
                padding: '6px 12px',
                borderRadius: 6,
                border: '1px solid #FCA5A5',
                background: '#FEF2F2',
                color: '#DC2626',
                fontSize: 12,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Từ chối
            </button>
            <button
              type="button"
              onClick={() => onAction(r, true)}
              style={{
                padding: '6px 14px',
                borderRadius: 6,
                border: 'none',
                background: '#0F766E',
                color: '#FFFFFF',
                fontSize: 12,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Duyệt
            </button>
          </div>
        )}
      </div>

      {/* Chi tiết nội dung */}
      <div
        style={{
          borderTop: '1px solid #F1F5F9',
          paddingTop: 8,
          fontSize: 12,
          color: '#334155',
          display: 'flex',
          flexDirection: 'column',
          gap: 4,
        }}
      >
        <div>
          <span style={{ fontWeight: 600, color: '#64748B' }}>Lý do: </span>
          {r.reason}
        </div>

        {r.requestType === ScheduleRequestType.LeaveRequest && (
          <div style={{ color: '#475569' }}>
            <span style={{ fontWeight: 600, color: '#64748B' }}>Loại nghỉ: </span>
            {r.leaveType ? LeaveTypeLabels[r.leaveType] : 'Xin nghỉ'}
            {r.isPaidLeave ? ' (Có lương)' : ' (Không lương)'}
          </div>
        )}

        {r.requestType === ScheduleRequestType.Overtime && (
          <div style={{ color: '#2563EB', fontWeight: 500 }}>
            Số phút đề xuất OT: <b>{r.requestedOvertimeMinutes} phút</b>
            {r.approvedOvertimeMinutes !== null && r.approvedOvertimeMinutes !== undefined && (
              <span style={{ color: '#16A34A', marginLeft: 8 }}>
                (Đã duyệt: {r.approvedOvertimeMinutes} phút)
              </span>
            )}
          </div>
        )}

        {r.requestType === ScheduleRequestType.CheckInIncident && (
          <div style={{ color: '#D97706', fontWeight: 500 }}>
            Giờ có mặt thực tế: <b>{r.requestedCheckInTime?.slice(11, 16) || 'N/A'}</b> - Ra:{' '}
            <b>{r.requestedCheckOutTime?.slice(11, 16) || 'N/A'}</b>
          </div>
        )}

        {r.requestType === ScheduleRequestType.CheckOutIncident && (
          <div style={{ color: '#D97706', fontWeight: 500 }}>
            Giờ ra thực tế đề xuất: <b>{r.requestedCheckOutTime?.slice(11, 16) || 'N/A'}</b>
          </div>
        )}

        {r.reviewNote && (
          <div
            style={{
              marginTop: 4,
              padding: '6px 10px',
              background: '#F8FAFC',
              border: '1px solid #E2E8F0',
              borderRadius: 6,
              color: '#334155',
            }}
          >
            <span style={{ fontWeight: 600, color: '#0F766E' }}>Phản hồi duyệt: </span>
            {r.reviewNote}
          </div>
        )}

        {r.evidenceImageUrls && r.evidenceImageUrls.length > 0 && (
          <div style={{ marginTop: 6 }}>
            <span style={{ color: '#64748B', display: 'block', marginBottom: 4 }}>
              Ảnh minh chứng ({r.evidenceImageUrls.length}):
            </span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {r.evidenceImageUrls.map((url, i) => (
                <a
                  key={i}
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Bấm để xem ảnh lớn"
                  style={{ display: 'inline-block' }}
                >
                  <img
                    src={url}
                    alt={`Ảnh ${i + 1}`}
                    style={{
                      width: 44,
                      height: 44,
                      objectFit: 'cover',
                      borderRadius: 6,
                      border: '1px solid #CBD5E1',
                    }}
                  />
                </a>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
