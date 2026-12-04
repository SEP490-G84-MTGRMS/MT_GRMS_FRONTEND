/**
 * Khung camera trực tiếp của Kiosk chấm công AI FaceID: hiển thị video + canvas vẽ khung nhận diện,
 * lớp phủ trạng thái tải/lỗi camera và badge kết quả so khớp Euclidean trực tiếp.
 */
import React from 'react';
import { AlertTriangle, RefreshCw, UserCheck, ShieldAlert } from 'lucide-react';
import type { StaffFaceData, MatchResult } from '../../../lib/faceIdService';
import './FaceIdCameraViewport.css';

interface FaceIdCameraViewportProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  isLoadingModels: boolean;
  isLoadingStaff: boolean;
  initError: string | null;
  cameraError: string | null;
  currentMatch: MatchResult | null;
  currentUserData: StaffFaceData | null;
  activeShiftName?: string;
  onRetryCamera: () => void;
}

export const FaceIdCameraViewport: React.FC<FaceIdCameraViewportProps> = ({
  videoRef,
  canvasRef,
  isLoadingModels,
  isLoadingStaff,
  initError,
  cameraError,
  currentMatch,
  currentUserData,
  activeShiftName,
  onRetryCamera,
}) => {
  return (
    <div className="fidv-viewport">
      <video ref={videoRef} playsInline muted className="fidv-video" />

      <canvas ref={canvasRef} className="fidv-canvas" />

      {(isLoadingModels || isLoadingStaff) && (
        <div className="fidv-overlay fidv-overlay--loading">
          <RefreshCw size={32} className="spin-icon fidv-spin-icon" />
          <span className="fidv-loading-text">
            {isLoadingModels
              ? 'Đang nạp mô hình AI Face-API...'
              : 'Đang chuẩn bị dữ liệu nhận diện...'}
          </span>
        </div>
      )}

      {initError && (
        <div className="fidv-overlay fidv-overlay--init-error">
          <ShieldAlert size={40} color="#EF4444" />
          <span className="fidv-init-error-title">
            Không thể truy cập chấm công FaceID
          </span>
          <span className="fidv-init-error-detail">{initError}</span>
        </div>
      )}

      {!initError && cameraError && (
        <div className="fidv-overlay fidv-overlay--camera-error">
          <AlertTriangle size={36} />
          <span className="fidv-camera-error-text">{cameraError}</span>
          <button type="button" onClick={onRetryCamera} className="fidv-retry-btn">
            Thử lại Camera
          </button>
        </div>
      )}

      {/* Khớp chính chủ */}
      {currentMatch && currentMatch.isMatched && currentUserData && (
        <div className="fidv-match-banner fidv-match-banner--matched">
          <div className="fidv-match-info">
            <UserCheck size={22} color="#34D399" />
            <div>
              <div className="fidv-match-name">
                {currentUserData.fullName}
                <span className="fidv-match-code">
                  ({currentUserData.employeeCode})
                </span>
              </div>
              <div className="fidv-match-sub">
                {activeShiftName ? `Ca: ${activeShiftName}` : 'Đã xác thực danh tính'}
              </div>
            </div>
          </div>
          <div className="fidv-distance-badge fidv-distance-badge--matched">
            Khoảng cách: {currentMatch.distance.toFixed(2)}
          </div>
        </div>
      )}

      {/* Không khớp */}
      {currentMatch && !currentMatch.isMatched && currentUserData && (
        <div className="fidv-match-banner fidv-match-banner--mismatch">
          <div className="fidv-match-info">
            <AlertTriangle size={22} color="#FCA5A5" />
            <div>
              <div className="fidv-match-name fidv-match-name--mismatch">
                Khuôn mặt không trùng khớp với nhân viên {currentUserData.fullName}
              </div>
              <div className="fidv-match-sub fidv-match-sub--mismatch">
                Vui lòng nhìn thẳng vào camera và thử lại
              </div>
            </div>
          </div>
          <div className="fidv-distance-badge fidv-distance-badge--mismatch">
            Khoảng cách: {currentMatch.distance.toFixed(2)}
          </div>
        </div>
      )}
    </div>
  );
};
