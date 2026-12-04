/**
 * Giao diện xem chi tiết ca làm việc & kết quả chấm công dành riêng cho nhân viên (`isReadOnly = true`).
 * Hiển thị giờ kế hoạch, đối soát vào/ra thực tế, ảnh snapshot FaceID (kèm phóng to),
 * tổng giờ tính lương và ghi chú quản lý.
 */
import React, { useState, useEffect } from 'react';
import {
  Building2,
  X,
  Loader2,
  Camera,
  LogIn,
  LogOut,
  Calendar,
  FileText,
  UserCheck,
  Maximize2,
} from 'lucide-react';
import type { AttendanceRecord } from '../../../types';
import { scheduleApi, type ScheduleResponse } from '../../../api/scheduleApi';
import type { ScheduleRequestType } from '../../../types/scheduleApprovalTypes';
import { extractHHmm, getStaffAttendanceBadge } from './attendanceDetailUtils';

interface StaffAttendanceDetailViewProps {
  record: AttendanceRecord;
  onClose: () => void;
  onRequestIncident?: (record: AttendanceRecord, type: ScheduleRequestType) => void;
}

const renderMethodBadge = (method?: string | null) => {
  if (method === 'FACE_ID') {
    return (
      <span
        style={{
          fontSize: 11,
          fontWeight: 600,
          padding: '2px 8px',
          borderRadius: 12,
          backgroundColor: '#ECFDF5',
          color: '#065F46',
          display: 'inline-flex',
          alignItems: 'center',
          gap: 4,
        }}
      >
        <Camera size={12} />
        FaceID
      </span>
    );
  }
  if (method === 'MANUAL') {
    return (
      <span
        style={{
          fontSize: 11,
          fontWeight: 600,
          padding: '2px 8px',
          borderRadius: 12,
          backgroundColor: '#EFF6FF',
          color: '#1E40AF',
          display: 'inline-flex',
          alignItems: 'center',
          gap: 4,
        }}
      >
        <UserCheck size={12} />
        Chủ chấm
      </span>
    );
  }
  return <span style={{ fontSize: 11, color: '#64748B' }}>Thủ công</span>;
};

export const StaffAttendanceDetailView: React.FC<StaffAttendanceDetailViewProps> = ({
  record,
  onClose,
}) => {
  const [scheduleDetail, setScheduleDetail] = useState<ScheduleResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [previewImage, setPreviewImage] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;
    const fetchDetail = async () => {
      if (!record.id) {
        setIsLoading(false);
        return;
      }
      try {
        const detail = await scheduleApi.getScheduleById(record.id);
        if (isMounted) setScheduleDetail(detail);
      } catch (err) {
        console.warn('Lỗi lấy chi tiết lịch làm việc:', err);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    fetchDetail();
    return () => {
      isMounted = false;
    };
  }, [record.id]);

  const planStart = extractHHmm(scheduleDetail?.plannedStartTime || record.plannedStartTime);
  const planEnd = extractHHmm(scheduleDetail?.plannedEndTime || record.plannedEndTime);
  const duration = scheduleDetail?.durationHours ?? record.workHours ?? 8;

  const actualIn = scheduleDetail?.checkInTime
    ? extractHHmm(scheduleDetail.checkInTime)
    : record.checkInTime
      ? extractHHmm(record.checkInTime)
      : null;

  const actualOut = scheduleDetail?.checkOutTime
    ? extractHHmm(scheduleDetail.checkOutTime)
    : record.checkOutTime
      ? extractHHmm(record.checkOutTime)
      : null;

  const lateMins = scheduleDetail?.lateMinutes ?? record.lateMinutes ?? 0;
  const earlyMins = scheduleDetail?.earlyLeaveMinutes ?? 0;
  const overtimeMins = scheduleDetail?.overtimeMinutes ?? 0;
  const actualHours = scheduleDetail?.actualWorkHours ?? record.workHours ?? 0;

  const hasApprovedOt =
    (scheduleDetail?.approvalType === 'OVERTIME' || scheduleDetail?.approvalStatus === 'Approved') &&
    overtimeMins > 0;

  const badge = getStaffAttendanceBadge({
    approvalType: scheduleDetail?.approvalType || record.approvalType,
    checkInMethod: scheduleDetail?.checkInMethod || record.checkInMethod,
    statusStr: (scheduleDetail?.status || record.status || '').toLowerCase(),
    lateMins,
    earlyMins,
    actualIn,
    actualOut,
  });

  return (
    <div
      className="emp-modal-overlay"
      style={{ zIndex: 1100, padding: 16, boxSizing: 'border-box', overflow: 'hidden' }}
    >
      <div
        className="emp-modal-card"
        style={{
          width: '100%',
          maxWidth: 'min(760px, 100%)',
          height: 'auto',
          minHeight: 'min(540px, calc(100dvh - 32px))',
          maxHeight: 'calc(100dvh - 32px)',
          borderRadius: 16,
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          boxSizing: 'border-box',
        }}
      >
        {/* Header */}
        <div
          className="emp-modal-header"
          style={{
            background: 'linear-gradient(to right, #F8FAFC, #FFFFFF)',
            padding: '16px 20px',
            borderBottom: '1px solid #E2E8F0',
            flexShrink: 0,
            alignItems: 'flex-start',
            gap: 12,
          }}
        >
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: '#0F172A' }}>
                Chi tiết ca làm việc & Chấm công
              </h3>
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 700,
                  padding: '3px 10px',
                  borderRadius: 20,
                  backgroundColor: badge.bg,
                  color: badge.color,
                  border: `1px solid ${badge.border}`,
                  whiteSpace: 'nowrap',
                }}
              >
                {badge.label}
              </span>
            </div>
            <div
              style={{
                fontSize: 12.5,
                color: '#64748B',
                marginTop: 4,
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                flexWrap: 'wrap',
                overflowWrap: 'anywhere',
              }}
            >
              <span>
                <b>{record.employeeName}</b> ({record.employeeCode})
              </span>
              <span style={{ color: '#CBD5E1' }}>•</span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#0F766E', fontWeight: 600 }}>
                <Building2 size={13} style={{ flexShrink: 0 }} />
                {record.branchName || record.gpsLocation || 'Chi nhánh'}
              </span>
            </div>
          </div>
          <button
            type="button"
            className="emp-modal-close-btn"
            onClick={onClose}
            title="Đóng"
            style={{ flexShrink: 0 }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <div
          className="emp-modal-body"
          style={{
            padding: '18px 20px',
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
            flex: '1 1 auto',
            minHeight: 0,
            overflowY: 'auto',
            overflowX: 'hidden',
          }}
        >
          {isLoading ? (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '40px 0', gap: 10, color: '#64748B' }}>
              <Loader2 size={24} className="emp-spin" />
              <span style={{ fontSize: 13 }}>Đang tải dữ liệu ca làm việc...</span>
            </div>
          ) : (
            <>
              {/* Kế hoạch ca */}
              <div
                style={{
                  background: '#F8FAFC',
                  borderRadius: 12,
                  padding: '14px 16px',
                  border: '1px solid #E2E8F0',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 12,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0, flex: '1 1 200px' }}>
                  <div
                    style={{
                      width: 42,
                      height: 42,
                      borderRadius: 10,
                      backgroundColor: '#E0F2FE',
                      color: '#0284C7',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <Calendar size={20} />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 14, fontWeight: 700, color: '#0F172A', overflowWrap: 'anywhere' }}>
                      {record.shiftName || 'Ca làm việc'} {record.shiftCode ? `(${record.shiftCode})` : ''}
                    </div>
                    <div style={{ fontSize: 12, color: '#64748B', marginTop: 2 }}>
                      Ngày:{' '}
                      <b style={{ color: '#334155' }}>
                        Thứ {record.dayOfWeek ? record.dayOfWeek.replace('T', '') : '2'}, {record.dateStr}
                      </b>
                    </div>
                  </div>
                </div>

                <div style={{ textAlign: 'right', flexShrink: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: '#0F766E' }}>
                    {planStart} - {planEnd}
                  </div>
                  <div style={{ fontSize: 11, color: '#64748B', marginTop: 2 }}>
                    Định mức: {duration} giờ
                  </div>
                </div>
              </div>

              {/* Đối soát Vào ca / Ra ca */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
                {/* Cột VÀO CA */}
                <div
                  style={{
                    border: '1px solid #E2E8F0',
                    borderRadius: 12,
                    padding: '14px 16px',
                    background: '#FFFFFF',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                    minWidth: 0,
                    boxSizing: 'border-box',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 700, color: '#0F172A' }}>
                      <LogIn size={16} color="#059669" />
                      <span>Vào ca</span>
                    </div>
                    <span style={{ fontSize: 11, color: '#94A3B8' }}>Dự kiến: {planStart}</span>
                  </div>

                  <div>
                    <div style={{ fontSize: 22, fontWeight: 800, color: actualIn ? '#0F172A' : '#94A3B8' }}>
                      {actualIn || '--:--'}
                    </div>
                    {actualIn ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4, flexWrap: 'wrap' }}>
                        {renderMethodBadge(scheduleDetail?.checkInMethod)}
                        {lateMins > 0 ? (
                          <span style={{ fontSize: 11, fontWeight: 600, color: '#DC2626' }}>
                            (Đi muộn {lateMins}p)
                          </span>
                        ) : (
                          <span style={{ fontSize: 11, fontWeight: 600, color: '#059669' }}>
                            (Đúng giờ)
                          </span>
                        )}
                      </div>
                    ) : (
                      <div style={{ fontSize: 11, color: '#94A3B8', marginTop: 4 }}>Chưa ghi nhận điểm danh vào</div>
                    )}
                  </div>

                  {scheduleDetail?.checkInFaceImageUrl && (
                    <div style={{ marginTop: 4 }}>
                      <div style={{ fontSize: 11, color: '#64748B', marginBottom: 4 }}>Ảnh chụp lúc vào:</div>
                      <div
                        style={{
                          position: 'relative',
                          width: '100%',
                          height: 70,
                          borderRadius: 8,
                          overflow: 'hidden',
                          border: '1px solid #E2E8F0',
                          cursor: 'pointer',
                        }}
                        onClick={() => setPreviewImage(scheduleDetail.checkInFaceImageUrl!)}
                        title="Bấm để xem ảnh lớn"
                      >
                        <img
                          src={scheduleDetail.checkInFaceImageUrl}
                          alt="Snapshot Check-in"
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                        <div
                          style={{
                            position: 'absolute',
                            inset: 0,
                            backgroundColor: 'rgba(0,0,0,0.25)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: '#FFFFFF',
                            opacity: 0.9,
                          }}
                        >
                          <Maximize2 size={16} />
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Cột RA CA */}
                <div
                  style={{
                    border: '1px solid #E2E8F0',
                    borderRadius: 12,
                    padding: '14px 16px',
                    background: '#FFFFFF',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                    minWidth: 0,
                    boxSizing: 'border-box',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 700, color: '#0F172A' }}>
                      <LogOut size={16} color="#0284C7" />
                      <span>Ra ca</span>
                    </div>
                    <span style={{ fontSize: 11, color: '#94A3B8' }}>Dự kiến: {planEnd}</span>
                  </div>

                  <div>
                    <div style={{ fontSize: 22, fontWeight: 800, color: actualOut ? '#0F172A' : '#94A3B8' }}>
                      {actualOut || '--:--'}
                    </div>
                    {actualOut ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4, flexWrap: 'wrap' }}>
                        {renderMethodBadge(scheduleDetail?.checkOutMethod)}
                        {earlyMins > 0 ? (
                          <span style={{ fontSize: 11, fontWeight: 600, color: '#DC2626' }}>
                            (Về sớm {earlyMins}p)
                          </span>
                        ) : hasApprovedOt ? (
                          <span style={{ fontSize: 11, fontWeight: 600, color: '#0F766E' }}>
                            (Tăng ca {overtimeMins}p - Đã duyệt)
                          </span>
                        ) : actualOut && planEnd && actualOut > planEnd ? (
                          <span style={{ fontSize: 11, fontWeight: 600, color: '#D97706' }}>
                            (Sau giờ ca - Chưa duyệt OT)
                          </span>
                        ) : (
                          <span style={{ fontSize: 11, fontWeight: 600, color: '#059669' }}>
                            (Hoàn tất ca)
                          </span>
                        )}
                      </div>
                    ) : (
                      <div style={{ fontSize: 11, color: '#94A3B8', marginTop: 4 }}>Chưa ghi nhận điểm danh ra</div>
                    )}
                  </div>

                  {scheduleDetail?.checkOutFaceImageUrl && (
                    <div style={{ marginTop: 4 }}>
                      <div style={{ fontSize: 11, color: '#64748B', marginBottom: 4 }}>Ảnh chụp lúc ra:</div>
                      <div
                        style={{
                          position: 'relative',
                          width: '100%',
                          height: 70,
                          borderRadius: 8,
                          overflow: 'hidden',
                          border: '1px solid #E2E8F0',
                          cursor: 'pointer',
                        }}
                        onClick={() => setPreviewImage(scheduleDetail.checkOutFaceImageUrl!)}
                        title="Bấm để xem ảnh lớn"
                      >
                        <img
                          src={scheduleDetail.checkOutFaceImageUrl}
                          alt="Snapshot Check-out"
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                        <div
                          style={{
                            position: 'absolute',
                            inset: 0,
                            backgroundColor: 'rgba(0,0,0,0.25)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: '#FFFFFF',
                            opacity: 0.9,
                          }}
                        >
                          <Maximize2 size={16} />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Thống kê giờ công thực tế */}
              <div
                style={{
                  background: '#F0FDFA',
                  borderRadius: 12,
                  padding: '14px 16px',
                  border: '1px solid #CCFBF1',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 12,
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 12, color: '#0F766E', fontWeight: 600 }}>TỔNG GIỜ LÀM TÍNH LƯƠNG</div>
                  <div style={{ fontSize: 20, fontWeight: 800, color: '#0F766E', marginTop: 2, display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
                    <span>{actualHours.toFixed(2)} giờ</span>
                  </div>
                </div>

                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: 12, color: '#64748B' }}>
                    Định mức: <b>{duration} giờ</b>
                  </div>
                  {hasApprovedOt ? (
                    <div style={{ fontSize: 11, color: '#059669', fontWeight: 600, marginTop: 2 }}>
                      +{overtimeMins} phút làm thêm giờ (Đã duyệt OT)
                    </div>
                  ) : actualOut && planEnd && actualOut > planEnd ? (
                    <div style={{ fontSize: 11, color: '#D97706', fontWeight: 600, marginTop: 2 }}>
                      Chưa có đơn duyệt OT (Không tính giờ làm thêm)
                    </div>
                  ) : null}
                </div>
              </div>

              {(record.note || scheduleDetail?.approvalReason) && (
                <div
                  style={{
                    backgroundColor: '#F8FAFC',
                    borderRadius: 8,
                    padding: '10px 14px',
                    border: '1px solid #E2E8F0',
                    fontSize: 12.5,
                    color: '#475569',
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 8,
                  }}
                >
                  <FileText size={16} color="#64748B" style={{ flexShrink: 0, marginTop: 2 }} />
                  <div style={{ minWidth: 0, flex: 1, overflowWrap: 'anywhere' }}>
                    <b>Ghi chú:</b> {scheduleDetail?.approvalReason || record.note}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div
          className="emp-modal-footer"
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            alignItems: 'center',
            padding: '14px 20px',
            background: '#F8FAFC',
            borderTop: '1px solid #E2E8F0',
            flexShrink: 0,
            flexWrap: 'wrap',
            gap: 10,
          }}
        >
          <button
            type="button"
            className="emp-btn emp-btn-secondary"
            onClick={onClose}
            style={{ fontSize: 13, minWidth: 90 }}
          >
            Đóng
          </button>
        </div>

        {/* Modal phóng to ảnh Snapshot */}
        {previewImage && (
          <div
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 1300,
              backgroundColor: 'rgba(15, 23, 42, 0.85)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 20,
            }}
            onClick={() => setPreviewImage(null)}
          >
            <div style={{ position: 'relative', maxWidth: 640, width: '100%' }} onClick={(e) => e.stopPropagation()}>
              <img
                src={previewImage}
                alt="Phóng to ảnh điểm danh"
                style={{ width: '100%', borderRadius: 12, boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)' }}
              />
              <button
                type="button"
                onClick={() => setPreviewImage(null)}
                style={{
                  position: 'absolute',
                  top: 10,
                  right: 10,
                  width: 32,
                  height: 32,
                  borderRadius: 16,
                  backgroundColor: 'rgba(0,0,0,0.6)',
                  color: '#FFFFFF',
                  border: 'none',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <X size={18} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
