/**
 * Modal Chấm công AI FaceID (chế độ xác thực 1:1 theo tài khoản đang đăng nhập).
 * Hỗ trợ chọn nhiều ca trong ngày, tự động chọn ca đang InProgress/chưa chấm,
 * check-in/check-out kèm ảnh snapshot và nút chuyển nhanh vào màn hình POS.
 */
import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Camera, X, CheckCircle, AlertTriangle, LogIn, LogOut, Store } from 'lucide-react';
import { DISTANCE_THRESHOLD } from '../../../lib/faceIdService';
import {
  formatShortTime,
  getShiftStatusLabel,
  isShiftDisabled,
  useFaceIdCamera,
} from './useFaceIdCamera';
import { FaceIdCameraViewport } from './FaceIdCameraViewport';

export interface FaceIdAttendanceModalProps {
  isOpen: boolean;
  onClose: () => void;
  branchId: string;
  branchName?: string;
  onSuccess?: (type: 'in' | 'out', staffName: string) => void;
}

export const FaceIdAttendanceModal: React.FC<FaceIdAttendanceModalProps> = ({
  isOpen,
  onClose,
  branchId,
  branchName,
  onSuccess,
}) => {
  const navigate = useNavigate();
  const {
    user,
    videoRef,
    canvasRef,
    isLoadingModels,
    isLoadingStaff,
    currentUserData,
    todaySchedules,
    selectedScheduleId,
    activeShiftName,
    isSelectedShiftInProgress,
    isSelectedShiftDisabled,
    currentMatch,
    cameraError,
    initError,
    isSubmitting,
    actionSuccessMsg,
    actionErrorMsg,
    hasCheckedInForPos,
    startCamera,
    handleSelectSchedule,
    handleAttendance,
  } = useFaceIdCamera({ isOpen, onClose, branchId, onSuccess });

  if (!isOpen) return null;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        backgroundColor: 'rgba(15, 23, 42, 0.75)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
        backdropFilter: 'blur(4px)',
      }}
    >
      <div
        style={{
          backgroundColor: '#FFFFFF',
          borderRadius: 16,
          width: '100%',
          maxWidth: 680,
          maxHeight: 'calc(100dvh - 32px)',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {/* Header Modal */}
        <div
          style={{
            padding: '16px 20px',
            borderBottom: '1px solid #E2E8F0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'linear-gradient(to right, #F8FAFC, #FFFFFF)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 10,
                backgroundColor: '#ECFDF5',
                color: '#059669',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Camera size={20} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#0F172A' }}>
                Chấm công AI FaceID
              </h3>
              <p style={{ margin: 0, fontSize: 12, color: '#64748B' }}>
                Nhân viên:{' '}
                <b style={{ color: '#0F766E' }}>{currentUserData?.fullName || user?.fullName}</b>
                {currentUserData?.employeeCode ? ` (${currentUserData.employeeCode})` : ''}
                {branchName ? ` · Chi nhánh: ${branchName}` : ''} · Ngưỡng đo lường: &le;{' '}
                {DISTANCE_THRESHOLD}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              background: 'transparent',
              border: 'none',
              cursor: 'pointer',
              color: '#94A3B8',
              padding: 4,
            }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <div
          style={{
            padding: 20,
            backgroundColor: '#F8FAFC',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            overflowY: 'auto',
            flex: '1 1 auto',
            minHeight: 0,
          }}
        >
          {/* Chọn ca khi có >= 2 ca trong ngày */}
          {!isLoadingStaff && todaySchedules.length >= 2 && (
            <div
              style={{
                width: '100%',
                maxWidth: 560,
                marginBottom: 12,
                padding: '10px 14px',
                backgroundColor: '#FFFFFF',
                border: '1px solid #CBD5E1',
                borderRadius: 10,
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
                boxSizing: 'border-box',
              }}
            >
              <label
                htmlFor="faceid-shift-select"
                style={{ fontSize: 12.5, fontWeight: 700, color: '#0F172A' }}
              >
                Chọn ca chấm công ({todaySchedules.length} ca trong ngày)
              </label>
              <select
                id="faceid-shift-select"
                aria-label="Chọn ca làm việc"
                value={selectedScheduleId}
                onChange={(e) => handleSelectSchedule(e.target.value)}
                disabled={isSubmitting}
                style={{
                  width: '100%',
                  height: 36,
                  padding: '0 10px',
                  borderRadius: 8,
                  border: '1px solid #CBD5E1',
                  fontSize: 13,
                  fontWeight: 600,
                  color: '#0F172A',
                  backgroundColor: '#FFFFFF',
                  outline: 'none',
                }}
              >
                {todaySchedules.map((s) => (
                  <option key={s.id} value={s.id} disabled={isShiftDisabled(s)}>
                    {s.shiftName || s.shiftCode || 'Ca làm việc'} ({formatShortTime(s.plannedStartTime)} -{' '}
                    {formatShortTime(s.plannedEndTime)}) • {getShiftStatusLabel(s)}
                  </option>
                ))}
              </select>
            </div>
          )}

          {!isLoadingStaff && todaySchedules.length === 1 && (
            <div
              style={{
                width: '100%',
                maxWidth: 560,
                marginBottom: 12,
                padding: '8px 14px',
                backgroundColor: '#FFFFFF',
                border: '1px solid #E2E8F0',
                borderRadius: 10,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                fontSize: 12.5,
                color: '#334155',
                boxSizing: 'border-box',
              }}
            >
              <span>
                Ca làm việc:{' '}
                <b>{todaySchedules[0].shiftName || todaySchedules[0].shiftCode || 'Ca làm việc'}</b> (
                {formatShortTime(todaySchedules[0].plannedStartTime)} -{' '}
                {formatShortTime(todaySchedules[0].plannedEndTime)})
              </span>
              <span style={{ fontWeight: 700, color: '#0F766E' }}>
                {getShiftStatusLabel(todaySchedules[0])}
              </span>
            </div>
          )}

          <FaceIdCameraViewport
            videoRef={videoRef}
            canvasRef={canvasRef}
            isLoadingModels={isLoadingModels}
            isLoadingStaff={isLoadingStaff}
            initError={initError}
            cameraError={cameraError}
            currentMatch={currentMatch}
            currentUserData={currentUserData}
            activeShiftName={activeShiftName ?? undefined}
            onRetryCamera={startCamera}
          />

          {actionSuccessMsg && (
            <div
              style={{
                marginTop: 12,
                width: '100%',
                maxWidth: 560,
                padding: '10px 14px',
                borderRadius: 8,
                backgroundColor: '#ECFDF5',
                border: '1px solid #A7F3D0',
                color: '#065F46',
                fontSize: 13,
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <CheckCircle size={18} color="#059669" />
              <span>{actionSuccessMsg}</span>
            </div>
          )}

          {actionErrorMsg && (
            <div
              style={{
                marginTop: 12,
                width: '100%',
                maxWidth: 560,
                padding: '10px 14px',
                borderRadius: 8,
                backgroundColor: '#FEF2F2',
                border: '1px solid #FECACA',
                color: '#991B1B',
                fontSize: 13,
                fontWeight: 500,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <AlertTriangle size={18} color="#DC2626" />
              <span>{actionErrorMsg}</span>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div
          style={{
            padding: '16px 20px',
            backgroundColor: '#FFFFFF',
            borderTop: '1px solid #E2E8F0',
            display: 'flex',
            gap: 12,
            justifyContent: 'flex-end',
          }}
        >
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            style={{
              padding: '10px 18px',
              borderRadius: 8,
              border: '1px solid #CBD5E1',
              backgroundColor: '#FFFFFF',
              color: '#475569',
              fontSize: 13,
              fontWeight: 600,
              cursor: isSubmitting ? 'not-allowed' : 'pointer',
            }}
          >
            Đóng
          </button>

          {(hasCheckedInForPos || isSelectedShiftInProgress) && (
            <button
              type="button"
              onClick={() => {
                onClose();
                navigate('/employee/pos');
              }}
              style={{
                padding: '10px 20px',
                borderRadius: 8,
                border: 'none',
                backgroundColor: '#D97706',
                color: '#FFFFFF',
                fontSize: 13,
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                cursor: 'pointer',
                boxShadow: '0 2px 6px rgba(217, 119, 6, 0.35)',
              }}
            >
              <Store size={16} />
              <span>Vào màn hình Bán hàng POS</span>
            </button>
          )}

          {!isSelectedShiftInProgress && !hasCheckedInForPos && !isSelectedShiftDisabled && (
            <button
              type="button"
              onClick={() => handleAttendance('in')}
              disabled={isSubmitting || Boolean(initError)}
              style={{
                padding: '10px 22px',
                borderRadius: 8,
                border: 'none',
                backgroundColor: initError ? '#94A3B8' : '#0F766E',
                color: '#FFFFFF',
                fontSize: 13,
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                cursor: isSubmitting || initError ? 'not-allowed' : 'pointer',
                boxShadow: '0 2px 4px rgba(15, 118, 110, 0.25)',
              }}
            >
              <LogIn size={16} />
              {isSubmitting ? 'Đang xác nhận...' : 'Xác nhận vào ca'}
            </button>
          )}

          {(isSelectedShiftInProgress || hasCheckedInForPos) && !isSelectedShiftDisabled && (
            <button
              type="button"
              onClick={() => handleAttendance('out')}
              disabled={isSubmitting || Boolean(initError)}
              style={{
                padding: '10px 22px',
                borderRadius: 8,
                border: 'none',
                backgroundColor: initError ? '#94A3B8' : '#EA580C',
                color: '#FFFFFF',
                fontSize: 13,
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                cursor: isSubmitting || initError ? 'not-allowed' : 'pointer',
                boxShadow: '0 2px 4px rgba(234, 88, 12, 0.25)',
              }}
            >
              <LogOut size={16} />
              {isSubmitting ? 'Đang xác nhận...' : 'Xác nhận ra ca'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
