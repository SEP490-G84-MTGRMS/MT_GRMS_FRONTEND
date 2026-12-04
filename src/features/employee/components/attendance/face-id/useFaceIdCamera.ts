/**
 * Custom hook quản lý vòng đời camera WebRTC, tải mô hình Face-API 1:1 cho tài khoản hiện tại,
 * vòng lặp `requestAnimationFrame` nhận diện khuôn mặt và luồng chấm công Vào ca / Ra ca bằng FaceID.
 */
import { useEffect, useRef, useState, useCallback } from 'react';
import {
  loadFaceApiModels,
  buildLabeledFaceDescriptors,
  createFaceMatcher,
  detectAndDrawMatches,
  captureCompressedSnapshot,
  DISTANCE_THRESHOLD,
  type StaffFaceData,
  type MatchResult,
} from '../../../lib/faceIdService';
import { scheduleApi, type ScheduleResponse } from '../../../api/scheduleApi';
import { employeeApi } from '../../../api/employeeApi';
import { formatLocalDateIso, getVietnamToday } from '../../../lib/vietnamTime';
import { useAuthStore } from '../../../../../stores/useAuthStore';

export const formatShortTime = (timeStr?: string | null): string =>
  timeStr ? timeStr.substring(0, 5) : '--:--';

export const isShiftDisabled = (s: ScheduleResponse): boolean =>
  s.status === 'Completed' || s.status === 'OnLeave' || s.status === 'Cancelled';

export const getShiftStatusLabel = (s: ScheduleResponse): string => {
  if (s.status === 'Completed') return 'Đã hoàn thành';
  if (s.status === 'OnLeave') return 'Nghỉ phép';
  if (s.status === 'Cancelled') return 'Đã hủy';
  if (s.status === 'InProgress' || (Boolean(s.checkInTime) && !s.checkOutTime)) return 'Đang trong ca';
  return 'Chưa chấm công';
};

export const pickBestScheduleId = (shifts: ScheduleResponse[]): string => {
  if (shifts.length === 0) return '';
  const inProgress = shifts.find(
    (s) => !isShiftDisabled(s) && (s.status === 'InProgress' || (Boolean(s.checkInTime) && !s.checkOutTime))
  );
  if (inProgress) return inProgress.id;

  const nextAvailable = shifts.find((s) => !isShiftDisabled(s));
  if (nextAvailable) return nextAvailable.id;

  return shifts[0].id;
};

export interface UseFaceIdCameraParams {
  isOpen: boolean;
  onClose: () => void;
  branchId: string;
  onSuccess?: (type: 'in' | 'out', staffName: string) => void;
}

export function useFaceIdCamera({ isOpen, onClose, branchId, onSuccess }: UseFaceIdCameraParams) {
  const { user } = useAuthStore();
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const animationFrameRef = useRef<number | null>(null);

  const [isLoadingModels, setIsLoadingModels] = useState(true);
  const [isLoadingStaff, setIsLoadingStaff] = useState(true);
  const [currentUserData, setCurrentUserData] = useState<StaffFaceData | null>(null);
  const [todaySchedules, setTodaySchedules] = useState<ScheduleResponse[]>([]);
  const [selectedScheduleId, setSelectedScheduleId] = useState<string>('');
  const [faceMatcher, setFaceMatcher] = useState<any | null>(null);

  const [currentMatch, setCurrentMatch] = useState<MatchResult | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [initError, setInitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [actionSuccessMsg, setActionSuccessMsg] = useState<string | null>(null);
  const [actionErrorMsg, setActionErrorMsg] = useState<string | null>(null);
  const [hasCheckedInForPos, setHasCheckedInForPos] = useState(false);

/** Dừng vòng lặp `requestAnimationFrame` và giải phóng toàn bộ track webcam WebRTC */
  const stopCamera = useCallback(() => {
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  /** Xin quyền truy cập camera trước (`facingMode: 'user'`, 640×480) và phát luồng video lên `videoRef` */
  const startCamera = useCallback(async () => {
    setCameraError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 },
          facingMode: 'user',
        },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
    } catch (err) {
      console.error('Không thể mở camera:', err);
      setCameraError(
        'Không thể truy cập camera. Vui lòng cấp quyền truy cập camera trên thiết bị để thực hiện chấm công FaceID.'
      );
    }
  }, []);

  // 1. Tải models và nạp vector khuôn mặt 1:1 cho tài khoản đang đăng nhập
  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      setCurrentMatch(null);
      setCurrentUserData(null);
      setTodaySchedules([]);
      setSelectedScheduleId('');
      setHasCheckedInForPos(false);
      setActionSuccessMsg(null);
      setActionErrorMsg(null);
      setInitError(null);
      return;
    }

    if (!user) {
      setInitError(
        'Yêu cầu đăng nhập: Bạn cần đăng nhập vào tài khoản cá nhân để thực hiện chấm công FaceID.'
      );
      setIsLoadingModels(false);
      setIsLoadingStaff(false);
      return;
    }

    let isMounted = true;

    async function init() {
      setIsLoadingModels(true);
      setIsLoadingStaff(true);
      setInitError(null);
      setActionSuccessMsg(null);
      setActionErrorMsg(null);

      try {
        await loadFaceApiModels();
        if (!isMounted) return;
        setIsLoadingModels(false);

        const vnToday = getVietnamToday();
        const todayIso = formatLocalDateIso(vnToday);
        const yesterdayIso = formatLocalDateIso(
          new Date(vnToday.getFullYear(), vnToday.getMonth(), vnToday.getDate() - 1)
        );

        const [profile, branchStaffList, rawMySchedules] = await Promise.all([
          employeeApi.getMyProfile().catch(() => null),
          branchId ? scheduleApi.getTodayStaffDescriptors(branchId).catch(() => []) : Promise.resolve([]),
          scheduleApi.getRawMySchedules(yesterdayIso, todayIso).catch(() => []),
        ]);

        if (!isMounted) return;

        const relevantSchedules = (rawMySchedules || [])
          .filter((s) => {
            if (s.status === 'Cancelled') return false;
            if (branchId && s.branchId !== branchId) return false;
            const workIso = (s.workDate || '').slice(0, 10);
            if (workIso === todayIso) return true;
            if (workIso === yesterdayIso) {
              return s.status === 'InProgress' || (Boolean(s.checkInTime) && !s.checkOutTime);
            }
            return false;
          })
          .sort((a, b) => {
            const dCmp = (a.workDate || '').localeCompare(b.workDate || '');
            if (dCmp !== 0) return dCmp;
            return (a.plannedStartTime || '').localeCompare(b.plannedStartTime || '');
          });

        const bestId = pickBestScheduleId(relevantSchedules);
        const bestSchedule = relevantSchedules.find((s) => s.id === bestId) || null;
        setTodaySchedules(relevantSchedules);
        setSelectedScheduleId(bestId);

        const myScheduleInfo = branchStaffList.find(
          (s: any) =>
            (profile && s.employeeId === profile.id) ||
            s.employeeCode === profile?.employeeCode ||
            s.fullName === user?.fullName
        );

        const employeeId = profile?.id || bestSchedule?.employeeId || myScheduleInfo?.employeeId;
        const employeeCode = profile?.employeeCode || myScheduleInfo?.employeeCode || 'NV';
        const fullName = profile?.fullName || myScheduleInfo?.fullName || user?.fullName || 'Nhân viên';
        const faceDescriptor = profile?.faceDescriptor || myScheduleInfo?.faceDescriptor;

        if (!faceDescriptor) {
          setInitError(
            `Tài khoản của bạn (${fullName}) chưa đăng ký dữ liệu khuôn mặt FaceID. Vui lòng liên hệ quản lý để cài đặt khuôn mặt trước khi điểm danh.`
          );
          setIsLoadingStaff(false);
          return;
        }

        const staffData: StaffFaceData = {
          employeeId: employeeId || '',
          employeeCode,
          fullName,
          faceDescriptor,
          faceImageUrls: profile?.faceImageUrls || myScheduleInfo?.faceImageUrls,
          scheduleId: bestSchedule?.id || myScheduleInfo?.scheduleId,
          shiftCode: bestSchedule?.shiftCode || myScheduleInfo?.shiftCode,
          shiftName: bestSchedule?.shiftName || myScheduleInfo?.shiftName,
          plannedStartTime: bestSchedule?.plannedStartTime || myScheduleInfo?.plannedStartTime,
          plannedEndTime: bestSchedule?.plannedEndTime || myScheduleInfo?.plannedEndTime,
          checkInTime: bestSchedule?.checkInTime ?? myScheduleInfo?.checkInTime,
          checkOutTime: bestSchedule?.checkOutTime ?? myScheduleInfo?.checkOutTime,
          status: bestSchedule?.status || myScheduleInfo?.status,
        };

        setCurrentUserData(staffData);
        setIsLoadingStaff(false);

        const labeled = buildLabeledFaceDescriptors([staffData]);
        if (labeled.length === 0) {
          setInitError('Dữ liệu khuôn mặt của tài khoản không hợp lệ. Vui lòng đăng ký lại.');
          return;
        }

        setFaceMatcher(createFaceMatcher(labeled, DISTANCE_THRESHOLD));
        await startCamera();
      } catch (err: any) {
        if (!isMounted) return;
        console.error('Lỗi khởi tạo FaceID 1:1:', err);
        setInitError(err?.message || 'Lỗi tải mô hình nhận diện khuôn mặt.');
        setIsLoadingModels(false);
        setIsLoadingStaff(false);
      }
    }

    init();

    return () => {
      isMounted = false;
      stopCamera();
    };
  }, [isOpen, branchId, user, startCamera, stopCamera]);

  // 2. Vòng lặp nhận diện 1:1 & vẽ bounding box
  useEffect(() => {
    if (
      !isOpen ||
      isLoadingModels ||
      isLoadingStaff ||
      !videoRef.current ||
      !canvasRef.current ||
      !faceMatcher ||
      !currentUserData
    ) {
      return;
    }

    let active = true;

    async function loop() {
      if (!active) return;
      if (videoRef.current && canvasRef.current && faceMatcher && currentUserData) {
        try {
          const { bestMatch } = await detectAndDrawMatches(
            videoRef.current,
            canvasRef.current,
            faceMatcher,
            {
              fullName: currentUserData.fullName,
              employeeCode: currentUserData.employeeCode,
              employeeId: currentUserData.employeeId,
            }
          );
          if (active) setCurrentMatch(bestMatch);
        } catch {
          // Bỏ qua lỗi frame đơn lẻ
        }
      }
      if (active) {
        animationFrameRef.current = requestAnimationFrame(loop);
      }
    }

    animationFrameRef.current = requestAnimationFrame(loop);

    return () => {
      active = false;
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
    };
  }, [isOpen, isLoadingModels, isLoadingStaff, faceMatcher, currentUserData]);

  const selectedSchedule = todaySchedules.find((s) => s.id === selectedScheduleId) || null;
  const activeScheduleId = selectedSchedule?.id || currentUserData?.scheduleId || '';
  const activeShiftName = selectedSchedule?.shiftName || currentUserData?.shiftName;
  const isSelectedShiftInProgress = Boolean(
    selectedSchedule
      ? selectedSchedule.status === 'InProgress' ||
          (Boolean(selectedSchedule.checkInTime) && !selectedSchedule.checkOutTime)
      : Boolean(currentUserData?.checkInTime) && !currentUserData?.checkOutTime
  );
  const isSelectedShiftDisabled = selectedSchedule ? isShiftDisabled(selectedSchedule) : false;

  /** Chuyển ca làm việc được chọn để điểm danh (khi nhân viên có từ 2 ca trong ngày) và xóa thông báo cũ */
  const handleSelectSchedule = (scheduleId: string) => {
    setSelectedScheduleId(scheduleId);
    setActionErrorMsg(null);
    setActionSuccessMsg(null);
    setHasCheckedInForPos(false);
  };

  /**
   * Kiểm tra khớp khuôn mặt 1:1 (`distance <= DISTANCE_THRESHOLD`), chụp ảnh nén base64
   * và gọi `checkInFaceId` / `checkOutFaceId`, đồng thời phát sự kiện `pos-attendance-updated`.
   */
  const handleAttendance = async (type: 'in' | 'out') => {
    setActionErrorMsg(null);
    setActionSuccessMsg(null);

    if (!currentUserData) {
      setActionErrorMsg('Chưa tải được thông tin tài khoản nhân viên. Vui lòng thử lại.');
      return;
    }
    if (!videoRef.current) {
      setActionErrorMsg('Camera chưa sẵn sàng. Vui lòng thử lại.');
      return;
    }
    if (!currentMatch || !currentMatch.isMatched || currentMatch.distance > DISTANCE_THRESHOLD) {
      const distInfo =
        currentMatch?.distance !== undefined
          ? ` (Khoảng cách: ${currentMatch.distance.toFixed(2)})`
          : '';
      setActionErrorMsg(
        `Khuôn mặt trước camera không trùng khớp với nhân viên ${currentUserData.fullName}${distInfo}. Vui lòng nhìn thẳng vào camera và thử lại.`
      );
      return;
    }
    if (!activeScheduleId) {
      setActionErrorMsg(
        `Nhân viên ${currentUserData.fullName} không có ca làm việc nào được phân công hôm nay tại chi nhánh này.`
      );
      return;
    }
    if (isSelectedShiftDisabled) {
      setActionErrorMsg('Ca làm việc đã chọn đã hoàn thành hoặc đang nghỉ phép. Vui lòng chọn ca khác.');
      return;
    }
    if (type === 'out' && !isSelectedShiftInProgress && !hasCheckedInForPos) {
      setActionErrorMsg('Bạn chưa chấm công vào ca này nên không thể chấm công ra ca.');
      return;
    }

    try {
      setIsSubmitting(true);
      const snapshot = captureCompressedSnapshot(videoRef.current);
      const faceDistance = Number(currentMatch.distance.toFixed(4));

      if (type === 'in') {
        const updated = await scheduleApi.checkInFaceId({
          scheduleId: activeScheduleId,
          employeeId: currentUserData.employeeId,
          faceMatchScore: faceDistance,
          snapshotBase64: snapshot,
        });

        setTodaySchedules((prev) =>
          prev.map((s) =>
            s.id === activeScheduleId
              ? {
                  ...s,
                  status: updated.status || 'InProgress',
                  checkInTime: updated.checkInTime || new Date().toISOString(),
                }
              : s
          )
        );
        setActionSuccessMsg(
          `Điểm danh VÀO CA thành công: ${currentUserData.fullName}${activeShiftName ? ` - ${activeShiftName}` : ''} (Khoảng cách: ${currentMatch.distance.toFixed(2)})`
        );
        setHasCheckedInForPos(true);
        window.dispatchEvent(new CustomEvent('pos-attendance-updated'));
        if (onSuccess) onSuccess('in', currentUserData.fullName);
      } else {
        const updated = await scheduleApi.checkOutFaceId({
          scheduleId: activeScheduleId,
          employeeId: currentUserData.employeeId,
          faceMatchScore: faceDistance,
          snapshotBase64: snapshot,
        });

        setTodaySchedules((prev) =>
          prev.map((s) =>
            s.id === activeScheduleId
              ? {
                  ...s,
                  status: updated.status || 'Completed',
                  checkOutTime: updated.checkOutTime || new Date().toISOString(),
                }
              : s
          )
        );
        setActionSuccessMsg(
          `Điểm danh RA CA thành công: ${currentUserData.fullName}${activeShiftName ? ` - ${activeShiftName}` : ''} (Khoảng cách: ${currentMatch.distance.toFixed(2)})`
        );
        setHasCheckedInForPos(false);
        window.dispatchEvent(new CustomEvent('pos-attendance-updated'));
        if (onSuccess) onSuccess('out', currentUserData.fullName);
        setTimeout(() => {
          onClose();
        }, 2500);
      }
    } catch (err: any) {
      console.error(`Lỗi chấm công ${type}:`, err);
      setActionErrorMsg(err?.response?.data?.message || err?.message || 'Chấm công thất bại. Vui lòng thử lại.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return {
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
  };
}
