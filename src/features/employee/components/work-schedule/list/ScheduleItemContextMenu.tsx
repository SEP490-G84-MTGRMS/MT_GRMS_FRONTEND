/**
 * Menu ngữ cảnh nổi khi click vào một thẻ ca làm việc trên bảng lịch (cả chế độ theo nhân viên và theo ca).
 * Cung cấp các hành động: Xin nghỉ ca, Đổi ca, Sự cố Check-in/Check-out, OT, Lịch sử yêu cầu, Cập nhật ca.
 */
import React from 'react';
import {
  CalendarX,
  ArrowLeftRight,
  Clock,
  History,
  Edit3,
  LogIn,
  LogOut,
} from 'lucide-react';
import type { ScheduleAssignment } from '../../../types';
import { ScheduleRequestType } from '../../../types/scheduleApprovalTypes';

export interface ScheduleMenuPosition {
  top?: number;
  bottom?: number;
  left?: number;
  right?: number;
}

interface ScheduleItemContextMenuProps {
  item: ScheduleAssignment;
  headerTitle: string;
  headerTime?: string;
  position: ScheduleMenuPosition;
  isEmployeeRole: boolean;
  isMyShift: boolean;
  onClose: () => void;
  onCreateRequest: (item: ScheduleAssignment, type: ScheduleRequestType) => void;
  onOpenHistory: (item: ScheduleAssignment) => void;
  onEditAssignment: (item: ScheduleAssignment) => void;
}

const MENU_BUTTON_STYLE: React.CSSProperties = {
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

export const ScheduleItemContextMenu: React.FC<ScheduleItemContextMenuProps> = ({
  item,
  headerTitle,
  headerTime,
  position,
  isEmployeeRole,
  isMyShift,
  onClose,
  onCreateRequest,
  onOpenHistory,
  onEditAssignment,
}) => {
  const handleHoverIn = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.style.background = '#F0FDFA';
  };
  const handleHoverOut = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.style.background = 'transparent';
  };

  const triggerRequest = (type: ScheduleRequestType) => {
    onClose();
    onCreateRequest(item, type);
  };

  return (
    <div
      style={{
        position: 'fixed',
        top: position.top,
        bottom: position.bottom,
        left: position.left,
        right: position.right,
        zIndex: 9999,
        background: '#FFFFFF',
        boxShadow:
          '0 10px 25px -5px rgba(15, 23, 42, 0.15), 0 8px 10px -6px rgba(15, 23, 42, 0.1)',
        borderRadius: 8,
        border: '1px solid #E2E8F0',
        minWidth: 205,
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
        <span style={{ maxWidth: 120, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {headerTitle}
        </span>
        {headerTime && <span style={{ color: '#0F766E', fontWeight: 700 }}>{headerTime}</span>}
      </div>

      <div style={{ padding: '4px 0' }}>
        {isMyShift ? (
          <>
            <button
              type="button"
              style={MENU_BUTTON_STYLE}
              onMouseEnter={handleHoverIn}
              onMouseLeave={handleHoverOut}
              onClick={() => triggerRequest(ScheduleRequestType.LeaveRequest)}
            >
              <CalendarX size={14} color="#0F766E" />
              <span>Xin nghỉ ca</span>
            </button>

            <button
              type="button"
              style={MENU_BUTTON_STYLE}
              onMouseEnter={handleHoverIn}
              onMouseLeave={handleHoverOut}
              onClick={() => triggerRequest(ScheduleRequestType.ShiftSwap)}
            >
              <ArrowLeftRight size={14} color="#0F766E" />
              <span>Xin đổi ca làm việc</span>
            </button>

            <button
              type="button"
              style={MENU_BUTTON_STYLE}
              onMouseEnter={handleHoverIn}
              onMouseLeave={handleHoverOut}
              onClick={() => triggerRequest(ScheduleRequestType.CheckInIncident)}
            >
              <LogIn size={14} color="#0F766E" />
              <span>Sự cố Check-in (Vào ca)</span>
            </button>

            <button
              type="button"
              style={MENU_BUTTON_STYLE}
              onMouseEnter={handleHoverIn}
              onMouseLeave={handleHoverOut}
              onClick={() => triggerRequest(ScheduleRequestType.CheckOutIncident)}
            >
              <LogOut size={14} color="#D97706" />
              <span>Sự cố Check-out (Ra ca)</span>
            </button>

            <button
              type="button"
              style={MENU_BUTTON_STYLE}
              onMouseEnter={handleHoverIn}
              onMouseLeave={handleHoverOut}
              onClick={() => triggerRequest(ScheduleRequestType.Overtime)}
            >
              <Clock size={14} color="#2563EB" />
              <span>Làm thêm giờ (OT)</span>
            </button>
          </>
        ) : (
          <button
            type="button"
            style={MENU_BUTTON_STYLE}
            onMouseEnter={handleHoverIn}
            onMouseLeave={handleHoverOut}
            onClick={() => triggerRequest(ScheduleRequestType.ShiftSwap)}
            title={`Đổi ca với ${item.employeeName}`}
          >
            <ArrowLeftRight size={14} color="#0F766E" />
            <span>Đổi ca với {item.employeeName?.split(' ').pop()}</span>
          </button>
        )}

        <div style={{ height: 1, background: '#F1F5F9', margin: '4px 0' }} />

        <button
          type="button"
          style={MENU_BUTTON_STYLE}
          onMouseEnter={handleHoverIn}
          onMouseLeave={handleHoverOut}
          onClick={() => {
            onClose();
            onOpenHistory(item);
          }}
        >
          <History size={14} color="#64748B" />
          <span>Lịch sử các yêu cầu</span>
        </button>

        {!isEmployeeRole && (
          <>
            <div style={{ height: 1, background: '#F1F5F9', margin: '4px 0' }} />
            <button
              type="button"
              style={MENU_BUTTON_STYLE}
              onMouseEnter={handleHoverIn}
              onMouseLeave={handleHoverOut}
              onClick={() => {
                onClose();
                onEditAssignment(item);
              }}
            >
              <Edit3 size={14} color="#0F766E" />
              <span>Cập nhật ca làm</span>
            </button>
          </>
        )}
      </div>
    </div>
  );
};
