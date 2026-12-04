/**
 * Custom hook quản lý toàn bộ luồng dữ liệu cho `AttendanceConfigModal`:
 * tải chính sách chấm công theo chi nhánh, chỉnh sửa bậc quy đổi giờ -> công,
 * validate realtime, lưu Upsert và sao chép chính sách sang nhiều chi nhánh khác.
 */
import { useState, useEffect, useCallback, useMemo } from 'react';
import type { Branch } from '../../../types';
import {
  attendancePolicyApi,
  type WorkHourConversionRule,
  type UpsertAttendancePolicyRequest,
} from '../../../api/attendancePolicyApi';
import { matchesAnyVietnameseSearch } from '../../../lib/vietnamTime';
import {
  DEFAULT_ATTENDANCE_CONFIG,
  addTieredRule,
  mapPolicyResponseToConfig,
  normalizeTieredRules,
  removeTieredRule,
  updateTieredRule,
  type AttendanceConfig,
} from './attendancePolicyRules';
import {
  getFirstPolicyConfigError,
  sanitizeThresholdMinutes,
  validateBranchId,
  validateConversionRules,
  validateCopyPolicyTargets,
  validateEarlyLeaveThresholdMinutes,
  validateLateThresholdMinutes,
  validateStandardDayHours,
} from './attendancePolicyValidators';

export interface UseAttendancePolicyFormParams {
  isOpen: boolean;
  onClose: () => void;
  branches: Branch[];
  initialBranchId?: string;
  onSaveSuccess?: (branchId: string, savedConfig: AttendanceConfig) => void;
}

export interface CopyFeedbackState {
  type: 'success' | 'error';
  message: string;
}

export function useAttendancePolicyForm({
  isOpen,
  onClose,
  branches,
  initialBranchId,
  onSaveSuccess,
}: UseAttendancePolicyFormParams) {
  const [selectedBranchId, setSelectedBranchId] = useState<string>('');
  const [currentConfig, setCurrentConfig] = useState<AttendanceConfig>(DEFAULT_ATTENDANCE_CONFIG);
  const [rules, setRules] = useState<WorkHourConversionRule[]>(DEFAULT_ATTENDANCE_CONFIG.conversionRules);

  // Trạng thái async
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [isCopying, setIsCopying] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Validation state
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [hasSubmitted, setHasSubmitted] = useState(false);

  // Sub-modal sao chép
  const [showCopyModal, setShowCopyModal] = useState(false);
  const [targetBranchIds, setTargetBranchIds] = useState<string[]>([]);
  const [copySearch, setCopySearch] = useState('');
  const [copyFeedback, setCopyFeedback] = useState<CopyFeedbackState | null>(null);

  /** Đánh dấu trường đã tương tác để hiển thị lỗi inline */
  const markTouched = (field: string) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
  };

  /** Tải chính sách chấm công của chi nhánh từ Backend (`GET /api/attendance-policies/branch/{branchId}`) */
  const fetchBranchPolicy = useCallback(async (branchId: string) => {
    if (!branchId) return;
    try {
      setIsLoading(true);
      setErrorMessage(null);
      const dto = await attendancePolicyApi.getByBranch(branchId);
      const mappedConfig = mapPolicyResponseToConfig(dto);

      setCurrentConfig(mappedConfig);
      setRules(mappedConfig.conversionRules);
      setTouched({});
      setHasSubmitted(false);
    } catch (err: any) {
      console.error('Lỗi tải cấu hình chấm công chi nhánh:', err);
      setErrorMessage(
        err?.response?.data?.message || err?.message || 'Không thể tải cấu hình chấm công từ máy chủ.'
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen && branches.length > 0) {
      const defaultBranchId =
        initialBranchId && branches.some((b) => b.id === initialBranchId)
          ? initialBranchId
          : branches[0]?.id || '';

      setSelectedBranchId(defaultBranchId);
      setShowCopyModal(false);
      setCopyFeedback(null);
      setErrorMessage(null);
      setTouched({});
      setHasSubmitted(false);
      fetchBranchPolicy(defaultBranchId);
    }
  }, [isOpen, initialBranchId, branches, fetchBranchPolicy]);

  // Realtime errors
  const branchError = useMemo(() => validateBranchId(selectedBranchId), [selectedBranchId]);
  const standardDayHoursError = useMemo(
    () => validateStandardDayHours(currentConfig.standardDayHours),
    [currentConfig.standardDayHours]
  );
  const lateThresholdError = useMemo(
    () =>
      validateLateThresholdMinutes(
        currentConfig.enableLateThreshold,
        currentConfig.lateThresholdMinutes
      ),
    [currentConfig.enableLateThreshold, currentConfig.lateThresholdMinutes]
  );
  const earlyLeaveThresholdError = useMemo(
    () =>
      validateEarlyLeaveThresholdMinutes(
        currentConfig.enableEarlyLeaveThreshold,
        currentConfig.earlyLeaveThresholdMinutes
      ),
    [currentConfig.enableEarlyLeaveThreshold, currentConfig.earlyLeaveThresholdMinutes]
  );
  const rulesValidation = useMemo(
    () => validateConversionRules(currentConfig.isConvertHoursToDays, rules),
    [currentConfig.isConvertHoursToDays, rules]
  );

  /** Đóng gói state form hiện tại thành payload `UpsertAttendancePolicyRequest` chuẩn gửi lên Backend */
  const buildUpsertPayload = (): UpsertAttendancePolicyRequest => {
    const hasValidRules = !validateConversionRules(true, rules).error;
    return {
      standardDayHours: currentConfig.standardDayHours,
      isConvertHoursToDays: currentConfig.isConvertHoursToDays,
      conversionRulesJson: currentConfig.isConvertHoursToDays || hasValidRules ? JSON.stringify(rules) : null,
      enableLateThreshold: currentConfig.enableLateThreshold,
      lateThresholdMinutes: currentConfig.enableLateThreshold
        ? currentConfig.lateThresholdMinutes
        : sanitizeThresholdMinutes(currentConfig.lateThresholdMinutes),
      enableEarlyLeaveThreshold: currentConfig.enableEarlyLeaveThreshold,
      earlyLeaveThresholdMinutes: currentConfig.enableEarlyLeaveThreshold
        ? currentConfig.earlyLeaveThresholdMinutes
        : sanitizeThresholdMinutes(currentConfig.earlyLeaveThresholdMinutes),
    };
  };

  /** Chuyển chi nhánh đang cấu hình và nạp lại chính sách tương ứng từ Backend */
  const handleSwitchBranch = (nextBranchId: string) => {
    setSelectedBranchId(nextBranchId);
    fetchBranchPolicy(nextBranchId);
  };

  /** Bật/tắt chế độ quy đổi giờ làm sang ngày công (đảm bảo luôn có tối thiểu 2 bậc chuẩn hóa) */
  const handleToggleConvertHoursToDays = (checked: boolean) => {
    setCurrentConfig((prev) => ({
      ...prev,
      isConvertHoursToDays: checked,
    }));
    if (checked && rules.length < 2) {
      setRules((prev) => normalizeTieredRules(prev));
    }
  };

  /** Thêm một bậc quy đổi giờ → ngày công mới ở cuối danh sách */
  const handleAddRule = () => {
    setRules((prev) => addTieredRule(prev));
    if (!touched.rules) markTouched('rules');
  };

  /** Xóa một bậc quy đổi theo `id` (chỉ áp dụng từ Mức 3 trở đi) và chuẩn hóa lại bậc liền trước */
  const handleRemoveRule = (id: string) => {
    setRules((prev) => removeTieredRule(prev, id));
    if (!touched.rules) markTouched('rules');
  };

  /** Cập nhật giá trị của một bậc quy đổi và tự đồng bộ mốc `Từ` của bậc kế tiếp */
  const handleUpdateRule = (id: string, updates: Partial<WorkHourConversionRule>) => {
    setRules((prev) => updateTieredRule(prev, id, updates));
    if (!touched.rules) markTouched('rules');
  };

  /** Mở sub-modal sao chép chính sách và mặc định chọn toàn bộ các chi nhánh khác */
  const handleOpenCopyModal = () => {
    const otherBranchIds = branches.filter((b) => b.id !== selectedBranchId).map((b) => b.id);
    setTargetBranchIds(otherBranchIds);
    setCopySearch('');
    setCopyFeedback(null);
    setShowCopyModal(true);
  };

  /** Bật/tắt chọn một chi nhánh đích trong sub-modal sao chép */
  const handleToggleTargetBranch = (branchId: string) => {
    setTargetBranchIds((prev) =>
      prev.includes(branchId) ? prev.filter((id) => id !== branchId) : [...prev, branchId]
    );
  };

  /** Chọn hoặc bỏ chọn tất cả các chi nhánh đích khớp từ khóa tìm kiếm trong sub-modal sao chép */
  const handleToggleSelectAllCopyTargets = () => {
    const filteredOtherIds = branches
      .filter((b) => b.id !== selectedBranchId)
      .filter((b) => matchesAnyVietnameseSearch([b.name], copySearch))
      .map((b) => b.id);
    const isAllSelected =
      filteredOtherIds.length > 0 && filteredOtherIds.every((id) => targetBranchIds.includes(id));

    if (isAllSelected) {
      setTargetBranchIds((prev) => prev.filter((id) => !filteredOtherIds.includes(id)));
    } else {
      setTargetBranchIds((prev) => Array.from(new Set([...prev, ...filteredOtherIds])));
    }
  };

  /**
   * Validate cấu hình nguồn và danh sách chi nhánh đích, lưu `upsertPolicy` chi nhánh nguồn trước
   * rồi gọi `POST /api/attendance-policies/copy` để đồng bộ sang các chi nhánh đã chọn.
   */
  const handleConfirmCopy = async () => {
    const targetErr = validateCopyPolicyTargets(selectedBranchId, targetBranchIds);
    if (targetErr) {
      setCopyFeedback({ type: 'error', message: targetErr });
      return;
    }

    const validationErr = getFirstPolicyConfigError(selectedBranchId, currentConfig, rules);
    if (validationErr) {
      setCopyFeedback({ type: 'error', message: validationErr });
      return;
    }

    try {
      setIsCopying(true);
      setCopyFeedback(null);

      // 1. Lưu cấu hình hiện tại của chi nhánh nguồn trước khi sao chép
      await attendancePolicyApi.upsertPolicy(selectedBranchId, buildUpsertPayload());

      // 2. Gọi API sao chép sang các chi nhánh đích
      const res = await attendancePolicyApi.copyPolicy({
        sourceBranchId: selectedBranchId,
        targetBranchIds,
      });

      setCopyFeedback({
        type: 'success',
        message:
          res.message || `Đã sao chép cấu hình sang ${targetBranchIds.length} chi nhánh thành công!`,
      });
      setTimeout(() => {
        setShowCopyModal(false);
        setCopyFeedback(null);
      }, 1200);
    } catch (err: any) {
      console.error('Lỗi sao chép cấu hình:', err);
      setCopyFeedback({
        type: 'error',
        message: err?.response?.data?.message || err?.message || 'Có lỗi xảy ra khi sao chép cấu hình.',
      });
    } finally {
      setIsCopying(false);
    }
  };

  /** Validate toàn bộ thông số chính sách chấm công và lưu lên Backend (`PUT /api/attendance-policies/branch/{branchId}`) */
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setHasSubmitted(true);
    setErrorMessage(null);

    const validationErr = getFirstPolicyConfigError(selectedBranchId, currentConfig, rules);
    if (validationErr) {
      setErrorMessage(validationErr);
      return;
    }

    try {
      setIsSubmitting(true);
      setErrorMessage(null);

      await attendancePolicyApi.upsertPolicy(selectedBranchId, buildUpsertPayload());

      const finalCurrentConfig: AttendanceConfig = {
        ...currentConfig,
        conversionRules: rules,
      };

      if (onSaveSuccess) {
        onSaveSuccess(selectedBranchId, finalCurrentConfig);
      }
      onClose();
    } catch (err: any) {
      console.error('Lỗi lưu cấu hình chấm công:', err);
      setErrorMessage(
        err?.response?.data?.message ||
          err?.message ||
          'Không thể lưu cấu hình chấm công lên máy chủ.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const currentBranchName = branches.find((b) => b.id === selectedBranchId)?.name || 'Chi nhánh';

  return {
    selectedBranchId,
    currentBranchName,
    currentConfig,
    setCurrentConfig,
    rules,
    isLoading,
    isSubmitting,
    isCopying,
    errorMessage,
    touched,
    hasSubmitted,
    markTouched,
    errors: {
      branch: branchError,
      standardDayHours: standardDayHoursError,
      lateThreshold: lateThresholdError,
      earlyLeaveThreshold: earlyLeaveThresholdError,
      rules: rulesValidation.error,
    },
    showCopyModal,
    setShowCopyModal,
    targetBranchIds,
    copySearch,
    setCopySearch,
    copyFeedback,
    handleSwitchBranch,
    handleToggleConvertHoursToDays,
    handleAddRule,
    handleRemoveRule,
    handleUpdateRule,
    handleOpenCopyModal,
    handleToggleTargetBranch,
    handleToggleSelectAllCopyTargets,
    handleConfirmCopy,
    handleSubmit,
  };
}
