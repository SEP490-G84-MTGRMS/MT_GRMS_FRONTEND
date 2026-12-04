/**
 * Khung camera trực tiếp của Kiosk chấm công AI FaceID: hiển thị video + canvas vẽ khung nhận diện,
 * lớp phủ trạng thái tải/lỗi camera và badge kết quả so khớp Euclidean trực tiếp.
 */
import React from 'react';
import { AlertTriangle, RefreshCw, UserCheck, ShieldAlert } from 'lucide-react';
import type { StaffFaceData, MatchResult } from '../../../lib/faceIdService';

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
    <div
      style={{
        position: 'relative',
        width: '100%',
        maxWidth: 560,
        aspectRatio: '4 / 3',
        backgroundColor: '#0F172A',
        borderRadius: 12,
        overflow: 'hidden',
        boxShadow: 'inset 0 2px 4px rgba(0,0,0,0.3)',
      }}
    >
      <video
        ref={videoRef}
        playsInline
        muted
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          transform: 'scaleX(-1)',
        }}
      />

      <canvas
        ref={canvasRef}
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: '100%',
          height: '100%',
          pointerEvents: 'none',
          transform: 'scaleX(-1)',
        }}
      />

      {(isLoadingModels || isLoadingStaff) && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.85)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#FFFFFF',
            gap: 12,
            padding: 20,
            textAlign: 'center',
          }}
        >
          <RefreshCw size={32} className="spin-icon" style={{ animation: 'spin 1s linear infinite' }} />
          <span style={{ fontSize: 13, fontWeight: 500 }}>
            {isLoadingModels
              ? 'Đang nạp mô hình AI Face-API...'
              : 'Đang chuẩn bị dữ liệu nhận diện...'}
          </span>
        </div>
      )}

      {initError && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.95)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#F87171',
            padding: 24,
            textAlign: 'center',
            gap: 12,
          }}
        >
          <ShieldAlert size={40} color="#EF4444" />
          <span style={{ fontSize: 14, fontWeight: 600, color: '#FFFFFF' }}>
            Không thể truy cập chấm công FaceID
          </span>
          <span style={{ fontSize: 13, color: '#FECACA', maxWidth: 440 }}>{initError}</span>
        </div>
      )}

      {!initError && cameraError && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.9)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#F87171',
            padding: 20,
            textAlign: 'center',
            gap: 10,
          }}
        >
          <AlertTriangle size={36} />
          <span style={{ fontSize: 13, fontWeight: 500 }}>{cameraError}</span>
          <button
            type="button"
            onClick={onRetryCamera}
            style={{
              marginTop: 8,
              padding: '6px 14px',
              borderRadius: 6,
              backgroundColor: '#DC2626',
              color: '#FFFFFF',
              border: 'none',
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Thử lại Camera
          </button>
        </div>
      )}

      {/* Khớp chính chủ */}
      {currentMatch && currentMatch.isMatched && currentUserData && (
        <div
          style={{
            position: 'absolute',
            bottom: 12,
            left: 12,
            right: 12,
            backgroundColor: 'rgba(6, 78, 59, 0.92)',
            backdropFilter: 'blur(4px)',
            color: '#FFFFFF',
            padding: '10px 14px',
            borderRadius: 10,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            boxShadow: '0 4px 6px rgba(0,0,0,0.2)',
            border: '1px solid #10B981',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <UserCheck size={22} color="#34D399" />
            <div>
              <div style={{ fontSize: 13, fontWeight: 700 }}>
                {currentUserData.fullName}
                <span style={{ marginLeft: 6, fontSize: 11, color: '#A7F3D0', fontWeight: 500 }}>
                  ({currentUserData.employeeCode})
                </span>
              </div>
              <div style={{ fontSize: 11, color: '#D1FAE5' }}>
                {activeShiftName ? `Ca: ${activeShiftName}` : 'Đã xác thực danh tính'}
              </div>
            </div>
          </div>
          <div
            style={{
              backgroundColor: '#059669',
              padding: '4px 10px',
              borderRadius: 14,
              fontSize: 11,
              fontWeight: 700,
            }}
          >
            Khoảng cách: {currentMatch.distance.toFixed(2)}
          </div>
        </div>
      )}

      {/* Không khớp */}
      {currentMatch && !currentMatch.isMatched && currentUserData && (
        <div
          style={{
            position: 'absolute',
            bottom: 12,
            left: 12,
            right: 12,
            backgroundColor: 'rgba(153, 27, 27, 0.92)',
            backdropFilter: 'blur(4px)',
            color: '#FFFFFF',
            padding: '10px 14px',
            borderRadius: 10,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            boxShadow: '0 4px 6px rgba(0,0,0,0.2)',
            border: '1px solid #EF4444',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <AlertTriangle size={22} color="#FCA5A5" />
            <div>
              <div style={{ fontSize: 13, fontWeight: 700, color: '#FEE2E2' }}>
                Khuôn mặt không trùng khớp với nhân viên {currentUserData.fullName}
              </div>
              <div style={{ fontSize: 11, color: '#FECACA' }}>
                Vui lòng nhìn thẳng vào camera và thử lại
              </div>
            </div>
          </div>
          <div
            style={{
              backgroundColor: '#DC2626',
              padding: '4px 10px',
              borderRadius: 14,
              fontSize: 11,
              fontWeight: 700,
            }}
          >
            Khoảng cách: {currentMatch.distance.toFixed(2)}
          </div>
        </div>
      )}
    </div>
  );
};
