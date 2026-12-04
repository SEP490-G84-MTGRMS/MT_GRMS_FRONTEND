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
import './FaceIdAttendanceModal.css';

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
    <div className="fidm-overlay">
      <div className="fidm-dialog">
        {/* Header Modal */}
        <div className="fidm-header">
          <div className="fidm-header-left">
            <div className="fidm-header-icon">
              <Camera size={20} />
            </div>
            <div>
              <h3 className="fidm-title">Chấm công AI FaceID</h3>
              <p className="fidm-subtitle">
                Nhân viên:{' '}
                <b className="fidm-staff-name">{currentUserData?.fullName || user?.fullName}</b>
                {currentUserData?.employeeCode ? ` (${currentUserData.employeeCode})` : ''}
                {branchName ? ` · Chi nhánh: ${branchName}` : ''} · Ngưỡng đo lường: &le;{' '}
                {DISTANCE_THRESHOLD}
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="fidm-close-btn">
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <div className="fidm-body">
          {/* Chọn ca khi có >= 2 ca trong ngày */}
          {!isLoadingStaff && todaySchedules.length >= 2 && (
            <div className="fidm-shift-picker">
              <label htmlFor="faceid-shift-select" className="fidm-shift-label">
                Chọn ca chấm công ({todaySchedules.length} ca trong ngày)
              </label>
              <select
                id="faceid-shift-select"
                aria-label="Chọn ca làm việc"
                value={selectedScheduleId}
                onChange={(e) => handleSelectSchedule(e.target.value)}
                disabled={isSubmitting}
                className="fidm-shift-select"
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
            <div className="fidm-single-shift">
              <span>
                Ca làm việc:{' '}
                <b>{todaySchedules[0].shiftName || todaySchedules[0].shiftCode || 'Ca làm việc'}</b> (
                {formatShortTime(todaySchedules[0].plannedStartTime)} -{' '}
                {formatShortTime(todaySchedules[0].plannedEndTime)})
              </span>
              <span className="fidm-shift-status">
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
            <div className="fidm-alert fidm-alert--success">
              <CheckCircle size={18} color="#059669" />
              <span>{actionSuccessMsg}</span>
            </div>
          )}

          {actionErrorMsg && (
            <div className="fidm-alert fidm-alert--error">
              <AlertTriangle size={18} color="#DC2626" />
              <span>{actionErrorMsg}</span>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="fidm-footer">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="fidm-btn fidm-btn--cancel"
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
              className="fidm-btn fidm-btn--pos"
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
              className={`fidm-btn fidm-btn--checkin${initError ? ' fidm-btn--blocked' : ''}`}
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
              className={`fidm-btn fidm-btn--checkout${initError ? ' fidm-btn--blocked' : ''}`}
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
