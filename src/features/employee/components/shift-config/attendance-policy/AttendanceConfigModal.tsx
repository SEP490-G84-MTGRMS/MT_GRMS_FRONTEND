/**
 * Modal Thiết lập chính sách chấm công theo từng chi nhánh:
 * - Tải & lưu cấu hình số giờ ngày công chuẩn (`standardDayHours`).
 * - Thiết lập bậc thang quy đổi giờ làm thực tế -> số ngày công (`conversionRules`).
 * - Cài đặt ngưỡng dung sai đi muộn / về sớm (0–240 phút).
 * - Sub-modal sao chép toàn bộ chính sách sang nhiều chi nhánh đích cùng lúc.
 *
 * Dùng chung cho `ShiftConfigPage` và `CreatePayslipModal`.
 */
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  X,
  Settings,
  Building2,
  Copy,
  RotateCw,
  AlertTriangle,
  Info,
  Plus,
  Trash2,
  Check,
} from 'lucide-react';
import type { Branch } from '../../../types';
import {
  attendancePolicyApi,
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
  type AttendanceConfigsByBranch,
  type WorkHourConversionRule,
} from './attendancePolicyRules';
import {
  getFirstPolicyConfigError,
  getRuleItemErrors,
  sanitizeThresholdMinutes,
  validateConversionRules,
  validateCopyPolicyTargets,
  validateEarlyLeaveThresholdMinutes,
  validateLateThresholdMinutes,
  validateStandardDayHours,
} from './attendancePolicyValidators';
import '../../../css/components/AttendanceConfigModal.css';

/** Re-export các kiểu dữ liệu chính sách chấm công để giữ nguyên public API của modal */
export type { WorkHourConversionRule, AttendanceConfig, AttendanceConfigsByBranch };

/**
 * Props đầu vào của `AttendanceConfigModal`.
 */
export interface AttendanceConfigModalProps {
  /** Cờ điều khiển hiển thị / ẩn modal */
  isOpen: boolean;
  /** Callback đóng modal khi bấm nút đóng, Hủy bỏ hoặc click backdrop */
  onClose: () => void;
  /** Danh sách chi nhánh khả dụng để chọn cấu hình và sao chép */
  branches: Branch[];
  /** Mã chi nhánh mặc định mở sẵn khi modal hiển thị (nếu hợp lệ trong `branches`) */
  initialBranchId?: string;
  /** Callback thông báo cho component cha sau khi lưu chính sách chi nhánh thành công */
  onSaveSuccess?: (branchId: string, savedConfig: AttendanceConfig) => void;
}

/**
 * Trạng thái phản hồi kết quả thao tác sao chép chính sách trong sub-modal.
 */
interface CopyFeedbackState {
  type: 'success' | 'error';
  message: string;
}

/**
 * Component modal hoàn chỉnh để quản lý chính sách chấm công theo từng chi nhánh,
 * tích hợp toàn bộ state form, validation realtime, gọi API upsert/copy và sub-modal sao chép.
 */
export const AttendanceConfigModal: React.FC<AttendanceConfigModalProps> = ({
  isOpen,
  onClose,
  branches,
  initialBranchId,
  onSaveSuccess,
}) => {
  // === 1. STATE DỮ LIỆU CHÍNH SÁCH THEO CHI NHÁNH ===
  /** Mã chi nhánh hiện đang được chọn để xem/chỉnh sửa cấu hình */
  const [selectedBranchId, setSelectedBranchId] = useState<string>('');
  /** Thông số chính sách chấm công hiện tại của chi nhánh đang thao tác */
  const [currentConfig, setCurrentConfig] = useState<AttendanceConfig>(DEFAULT_ATTENDANCE_CONFIG);
  /** Danh sách bậc thang quy đổi giờ làm -> số ngày công đang chỉnh sửa */
  const [rules, setRules] = useState<WorkHourConversionRule[]>(DEFAULT_ATTENDANCE_CONFIG.conversionRules);

  // === 2. STATE TRẠNG THÁI ASYNC & LỖI TỔNG ===
  /** Cờ đang gọi API tải cấu hình chấm công của chi nhánh */
  const [isLoading, setIsLoading] = useState<boolean>(false);
  /** Cờ đang gửi yêu cầu lưu cấu hình (`upsertPolicy`) */
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  /** Cờ đang thực thi luồng sao chép cấu hình sang các chi nhánh đích */
  const [isCopying, setIsCopying] = useState<boolean>(false);
  /** Thông báo lỗi chung hiển thị ở đầu form (lỗi tải API hoặc lỗi submit) */
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // === 3. STATE VALIDATION FORM ===
  /** Bản đồ đánh dấu các trường đã được người dùng tương tác để bật lỗi inline */
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  /** Cờ đánh dấu người dùng đã bấm Lưu ít nhất 1 lần (hiển thị toàn bộ lỗi nếu có) */
  const [hasSubmitted, setHasSubmitted] = useState(false);

  // === 4. STATE SUB-MODAL SAO CHÉP ĐA CHI NHÁNH ===
  /** Cờ hiển thị lớp sub-modal chọn chi nhánh đích để sao chép chính sách */
  const [showCopyModal, setShowCopyModal] = useState(false);
  /** Danh sách `branchId` đích đang được tick chọn trong sub-modal sao chép */
  const [targetBranchIds, setTargetBranchIds] = useState<string[]>([]);
  /** Từ khóa tìm nhanh chi nhánh đích trong sub-modal sao chép (tối đa 50 ký tự) */
  const [copySearch, setCopySearch] = useState('');
  /** Thông báo thành công hoặc thất bại hiển thị trong sub-modal sau khi bấm Sao chép */
  const [copyFeedback, setCopyFeedback] = useState<CopyFeedbackState | null>(null);

  /**
   * Đánh dấu một trường dữ liệu đã được người dùng tương tác để kích hoạt hiển thị lỗi inline.
   */
  const markTouched = (field: string) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
  };

  /**
   * Tải chính sách chấm công của chi nhánh từ Backend (`GET /api/attendance-policies/branch/{branchId}`),
   * map sang state form và reset toàn bộ trạng thái validation.
   */
  const fetchBranchPolicy = useCallback(async (branchId: string) => {
    if (!branchId) return;
    try {
      // Bước 1: Gọi API lấy cấu hình chính sách chấm công của chi nhánh đang chọn
      setIsLoading(true);
      setErrorMessage(null);
      const dto = await attendancePolicyApi.getByBranch(branchId);
      const mappedConfig = mapPolicyResponseToConfig(dto);

      // Bước 2: Cập nhật dữ liệu cấu hình/bậc quy đổi vào state form và reset cờ validation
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

  /**
   * Effect khởi tạo mỗi khi modal mở hoặc đổi chi nhánh mặc định:
   * xác định chi nhánh ban đầu, reset sub-modal/lỗi và gọi API nạp chính sách tương ứng.
   */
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

  // === 5. VALIDATION REALTIME ===
  /** Lỗi realtime của ô Số giờ của 1 ngày công chuẩn */
  const standardDayHoursError = useMemo(
    () => validateStandardDayHours(currentConfig.standardDayHours),
    [currentConfig.standardDayHours]
  );

  /** Lỗi realtime của ngưỡng số phút đi muộn tối đa */
  const lateThresholdError = useMemo(
    () =>
      validateLateThresholdMinutes(
        currentConfig.enableLateThreshold,
        currentConfig.lateThresholdMinutes
      ),
    [currentConfig.enableLateThreshold, currentConfig.lateThresholdMinutes]
  );

  /** Lỗi realtime của ngưỡng số phút về sớm tối đa */
  const earlyLeaveThresholdError = useMemo(
    () =>
      validateEarlyLeaveThresholdMinutes(
        currentConfig.enableEarlyLeaveThreshold,
        currentConfig.earlyLeaveThresholdMinutes
      ),
    [currentConfig.enableEarlyLeaveThreshold, currentConfig.earlyLeaveThresholdMinutes]
  );

  /** Kết quả validate realtime toàn bộ danh sách bậc quy đổi giờ làm -> ngày công */
  const rulesValidation = useMemo(
    () => validateConversionRules(currentConfig.isConvertHoursToDays, rules),
    [currentConfig.isConvertHoursToDays, rules]
  );

  /** Danh sách các chi nhánh khác khớp từ khóa tìm kiếm (hỗ trợ tiếng Việt không dấu) trong sub-modal sao chép */
  const filteredOtherBranches = useMemo(
    () =>
      branches
        .filter((b) => b.id !== selectedBranchId)
        .filter((b) => matchesAnyVietnameseSearch([b.name], copySearch)),
    [branches, selectedBranchId, copySearch]
  );

  // === 6. HANDLERS XỬ LÝ NGHIỆP VỤ ===
  /**
   * Đóng gói state form hiện tại thành payload `UpsertAttendancePolicyRequest` chuẩn gửi lên Backend.
   * Tự động chuẩn hóa phút dung sai về `[0..240]` khi checkbox tương ứng đang tắt.
   */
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

  /** Bật/tắt chế độ quy đổi giờ làm sang ngày công (đảm bảo luôn có tối thiểu 2 bậc chuẩn hóa khi bật) */
  const handleToggleConvertHoursToDays = (checked: boolean) => {
    setCurrentConfig((prev) => ({
      ...prev,
      isConvertHoursToDays: checked,
    }));
    if (checked && rules.length < 2) {
      setRules((prev) => normalizeTieredRules(prev));
    }
  };

  /** Thêm một bậc quy đổi giờ -> ngày công mới ở cuối danh sách */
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

  /** Chọn hoặc bỏ chọn tất cả các chi nhánh đích đang khớp từ khóa tìm kiếm trong sub-modal sao chép */
  const handleToggleSelectAllCopyTargets = () => {
    const filteredOtherIds = filteredOtherBranches.map((b) => b.id);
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
    // Bước 1: Kiểm tra hợp lệ danh sách chi nhánh đích và toàn bộ cấu hình của chi nhánh nguồn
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

      // Bước 2: Lưu cấu hình hiện tại của chi nhánh nguồn trước khi thực hiện sao chép
      await attendancePolicyApi.upsertPolicy(selectedBranchId, buildUpsertPayload());

      // Bước 3: Gọi API sao chép chính sách sang các chi nhánh đích và tự đóng sub-modal sau khi báo thành công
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

  /**
   * Validate toàn bộ thông số chính sách chấm công và lưu lên Backend
   * (`PUT /api/attendance-policies/branch/{branchId}`), sau đó gọi `onSaveSuccess` và đóng modal.
   */
  const handleSubmit = async (e: React.FormEvent) => {
    // Bước 1: Chặn reload trang và kiểm tra hợp lệ toàn bộ thông số chính sách chấm công
    e.preventDefault();
    setHasSubmitted(true);
    setErrorMessage(null);

    const validationErr = getFirstPolicyConfigError(selectedBranchId, currentConfig, rules);
    if (validationErr) {
      setErrorMessage(validationErr);
      return;
    }

    try {
      // Bước 2: Gửi yêu cầu upsert chính sách chấm công chi nhánh lên Backend
      setIsSubmitting(true);
      setErrorMessage(null);

      await attendancePolicyApi.upsertPolicy(selectedBranchId, buildUpsertPayload());

      // Bước 3: Đóng gói cấu hình cuối cùng, thông báo cho component cha và đóng modal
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

  if (!isOpen) return null;

  // === 7. GIÁ TRỊ HIỂN THỊ DẪN XUẤT CHO UI ===
  const currentBranchName = branches.find((b) => b.id === selectedBranchId)?.name || 'Chi nhánh';
  const showStandardDayHoursError = Boolean(
    (touched.standardDayHours || hasSubmitted) && standardDayHoursError
  );
  const showRulesError = Boolean(touched.rules || hasSubmitted);
  const showLateThresholdError = Boolean(
    (touched.lateThreshold || hasSubmitted) && lateThresholdError
  );
  const showEarlyLeaveThresholdError = Boolean(
    (touched.earlyLeaveThreshold || hasSubmitted) && earlyLeaveThresholdError
  );

  return (
    <div
      className="acm-overlay"
      onClick={(e) => {
        if (e.target === e.currentTarget && !showCopyModal) onClose();
      }}
    >
      <div className="acm-modal">
        {/* Header Modal */}
        <div className="acm-header">
          <div className="acm-header-left">
            <div className="acm-header-icon">
              <Settings size={18} />
            </div>
            <div>
              <h3 className="acm-header-title">
                Thiết lập chấm công theo chi nhánh
              </h3>
              <p className="acm-header-subtitle">
                Cấu hình số giờ tính công, quy tắc quy đổi và dung sai đi muộn / làm thêm cho từng chi nhánh
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="acm-close-btn"
            title="Đóng"
          >
            <X size={20} />
          </button>
        </div>

        {/* Thanh chọn chi nhánh cấu hình & nút mở sub-modal Sao chép */}
        <div className="acm-branch-bar">
          <div className="acm-branch-picker">
            <Building2 size={18} color="#0F766E" />
            <span className="acm-branch-label">
              Chi nhánh cấu hình:
            </span>
            <select
              value={selectedBranchId}
              onChange={(e) => handleSwitchBranch(e.target.value)}
              className="emp-form-select acm-branch-select"
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          {branches.length > 1 && (
            <button
              type="button"
              onClick={handleOpenCopyModal}
              disabled={isLoading || isSubmitting}
              className={`emp-btn emp-btn-secondary acm-copy-open-btn${isLoading || isSubmitting ? ' acm-copy-open-btn--disabled' : ''}`}
            >
              <Copy size={14} />
              <span>Sao chép sang chi nhánh khác</span>
            </button>
          )}
        </div>

        {/* Form Body: gồm thông báo lỗi, trạng thái loading, Section 1 (Số giờ & quy đổi) và Section 2 (Đi muộn/Về sớm) */}
        <form onSubmit={handleSubmit} noValidate className="acm-form">
          <div className="acm-body">
            {errorMessage && (
              <div className="acm-error-banner">
                <AlertTriangle size={16} />
                <span>{errorMessage}</span>
              </div>
            )}

            {isLoading ? (
              <div className="acm-loading">
                <RotateCw size={28} className="spin-icon acm-loading-icon" />
                <div>Đang tải cấu hình chấm công chi nhánh...</div>
              </div>
            ) : (
              <>
                {/* Section 1: Thiết lập số giờ tính công & danh sách các mức bậc thang quy đổi giờ -> ngày công */}
                <div className="acm-section">
                  <div className="acm-section-title">
                    Thiết lập số giờ tính công
                  </div>

                  {/* Dòng 1: Số giờ của 1 ngày công chuẩn */}
                  <div className="acm-std-hours-group">
                    <div className="acm-std-hours-row">
                      <span>Số giờ của 1 ngày công chuẩn là</span>
                      <input
                        type="number"
                        min={0.5}
                        max={24}
                        step={0.5}
                        value={currentConfig.standardDayHours}
                        onChange={(e) => {
                          const val = parseFloat(e.target.value);
                          setCurrentConfig((prev) => ({
                            ...prev,
                            standardDayHours: isNaN(val) ? ('' as any) : val,
                          }));
                          if (!touched.standardDayHours) markTouched('standardDayHours');
                        }}
                        onBlur={() => markTouched('standardDayHours')}
                        className={`acm-std-hours-input${showStandardDayHoursError ? ' acm-input--error' : ''}`}
                      />
                      <span>giờ</span>
                      <span
                        title="Số giờ làm việc tiêu chuẩn tương ứng với 1 ngày công hoàn chỉnh (thường là 8 giờ)."
                        className="acm-help-icon"
                      >
                        <Info size={15} />
                      </span>
                    </div>
                    {showStandardDayHoursError && (
                      <div className="acm-field-error">
                        <span>•</span>
                        <span>{standardDayHoursError}</span>
                      </div>
                    )}
                  </div>

                  {/* Dòng 2: Checkbox bật/tắt Quy đổi số giờ làm thành số ngày công */}
                  <div className="acm-convert-toggle-group">
                    <label className="acm-convert-toggle-label">
                      <input
                        type="checkbox"
                        checked={currentConfig.isConvertHoursToDays}
                        onChange={(e) => handleToggleConvertHoursToDays(e.target.checked)}
                        className="acm-checkbox"
                      />
                      <span>Quy đổi số giờ làm thành số ngày công</span>
                      <span
                        title="Tự động quy đổi số giờ thực tế làm việc thành nửa công hoặc 1 công theo các mốc quy định."
                        className="acm-help-icon"
                      >
                        <Info size={15} />
                      </span>
                    </label>
                  </div>

                  {/* Danh sách các mức bậc thang quy đổi khi bật checkbox */}
                  {currentConfig.isConvertHoursToDays && (
                    <div className="acm-rules-list">
                      {rules.map((rule, index) => {
                        const ruleErrors = getRuleItemErrors(rule);
                        const isFromLocked = index >= 1;
                        const isFromError = showRulesError && ruleErrors.isFromInvalid;
                        const isToError =
                          showRulesError && (ruleErrors.isToInvalid || ruleErrors.isRangeOrderInvalid);
                        const isWorkUnitsError = showRulesError && ruleErrors.isWorkUnitsInvalid;

                        return (
                          <div key={rule.id} className="acm-rule-row">
                            <span className="acm-rule-tier">
                              Mức {index + 1}:
                            </span>
                            <span>Từ</span>
                            <input
                              type="number"
                              min={0}
                              max={24}
                              value={rule.fromHours}
                              disabled={isFromLocked}
                              aria-label={`Mức ${index + 1} từ giờ`}
                              onChange={(e) =>
                                handleUpdateRule(rule.id, { fromHours: Number(e.target.value) || 0 })
                              }
                              className={`acm-rule-num-input ${
                                isFromLocked ? 'acm-rule-num-input--locked' : 'acm-rule-num-input--editable'
                              }${isFromError ? ' acm-input--error' : ''}`}
                            />
                            <span>giờ</span>

                            {rule.fromMinutes !== undefined && (
                              <>
                                <input
                                  type="number"
                                  min={0}
                                  max={59}
                                  value={rule.fromMinutes}
                                  disabled={isFromLocked}
                                  aria-label={`Mức ${index + 1} từ phút`}
                                  onChange={(e) =>
                                    handleUpdateRule(rule.id, {
                                      fromMinutes: Number(e.target.value) || 0,
                                    })
                                  }
                                  className={`acm-rule-num-input ${
                                    isFromLocked ? 'acm-rule-num-input--locked' : 'acm-rule-num-input--editable'
                                  }${isFromError ? ' acm-input--error' : ''}`}
                                />
                                <span>phút</span>
                              </>
                            )}

                            {rule.type === 'range' ? (
                              <>
                                <span className="acm-rule-connector">đến dưới</span>
                                <input
                                  type="number"
                                  min={0}
                                  max={24}
                                  value={rule.toHours ?? 4}
                                  aria-label={`Mức ${index + 1} đến dưới giờ`}
                                  onChange={(e) =>
                                    handleUpdateRule(rule.id, { toHours: Number(e.target.value) || 0 })
                                  }
                                  className={`acm-rule-num-input${isToError ? ' acm-input--error' : ''}`}
                                />
                                <span>giờ</span>
                                <input
                                  type="number"
                                  min={0}
                                  max={59}
                                  value={rule.toMinutes ?? 30}
                                  aria-label={`Mức ${index + 1} đến dưới phút`}
                                  onChange={(e) =>
                                    handleUpdateRule(rule.id, { toMinutes: Number(e.target.value) || 0 })
                                  }
                                  className={`acm-rule-num-input${isToError ? ' acm-input--error' : ''}`}
                                />
                                <span>phút</span>
                              </>
                            ) : (
                              <span className="acm-rule-connector">trở lên</span>
                            )}

                            <span className="acm-rule-colon">:</span>
                            <span className="acm-rule-text">ghi nhận</span>
                            <input
                              type="number"
                              min={0.01}
                              max={5}
                              step={0.01}
                              value={rule.workUnits}
                              onChange={(e) => {
                                const val = parseFloat(e.target.value);
                                handleUpdateRule(rule.id, {
                                  workUnits: isNaN(val) ? ('' as any) : val,
                                  workUnitsLabel: isNaN(val) ? '' : `${val} công`,
                                });
                              }}
                              className={`acm-rule-units-input${isWorkUnitsError ? ' acm-input--error' : ''}`}
                            />
                            <span className="acm-rule-units-label">công</span>

                            {index >= 2 && (
                              <button
                                type="button"
                                onClick={() => handleRemoveRule(rule.id)}
                                className="acm-rule-remove-btn"
                                title={`Xóa Mức ${index + 1}`}
                                aria-label={`Xóa Mức ${index + 1}`}
                              >
                                <Trash2 size={15} />
                              </button>
                            )}
                          </div>
                        );
                      })}

                      <div>
                        <button
                          type="button"
                          onClick={handleAddRule}
                          className="acm-add-rule-btn"
                        >
                          <Plus size={14} />
                          <span>Thêm mức quy đổi</span>
                        </button>
                      </div>

                      {showRulesError && rulesValidation.error && (
                        <div className="acm-field-error">
                          <span>•</span>
                          <span>{rulesValidation.error}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Section 2: Cài đặt ngưỡng dung sai đi muộn - về sớm (0–240 phút) */}
                <div className="acm-section">
                  <div className="acm-section-title">
                    Cài đặt đi muộn - về sớm
                  </div>

                  <div className="acm-threshold-list">
                    {/* Tính đi muộn sau */}
                    <div>
                      <div className="acm-threshold-row">
                        <label className="acm-threshold-label">
                          <input
                            type="checkbox"
                            checked={currentConfig.enableLateThreshold}
                            onChange={(e) => {
                              const enabled = e.target.checked;
                              setCurrentConfig((prev) => ({ ...prev, enableLateThreshold: enabled }));
                              if (!touched.lateThreshold) markTouched('lateThreshold');
                            }}
                            className="acm-checkbox"
                          />
                          <span>Tính đi muộn sau</span>
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={240}
                          value={currentConfig.lateThresholdMinutes}
                          disabled={!currentConfig.enableLateThreshold}
                          onChange={(e) => {
                            const val = parseInt(e.target.value, 10);
                            setCurrentConfig((prev) => ({
                              ...prev,
                              lateThresholdMinutes: isNaN(val) ? ('' as any) : val,
                            }));
                            if (!touched.lateThreshold) markTouched('lateThreshold');
                          }}
                          onBlur={() => markTouched('lateThreshold')}
                          className={`acm-threshold-input${!currentConfig.enableLateThreshold ? ' acm-threshold-input--disabled' : ''}${showLateThresholdError ? ' acm-input--error' : ''}`}
                        />
                        <span className="acm-threshold-unit">phút</span>
                        <span
                          title="Số phút trễ tối đa cho phép trước khi bắt đầu ghi nhận vi phạm đi muộn (từ 0 đến 240 phút)."
                          className="acm-help-icon"
                        >
                          <Info size={15} />
                        </span>
                      </div>
                      {showLateThresholdError && (
                        <div className="acm-field-error">
                          <span>•</span>
                          <span>{lateThresholdError}</span>
                        </div>
                      )}
                    </div>

                    {/* Tính về sớm trước */}
                    <div>
                      <div className="acm-threshold-row">
                        <label className="acm-threshold-label">
                          <input
                            type="checkbox"
                            checked={currentConfig.enableEarlyLeaveThreshold}
                            onChange={(e) => {
                              const enabled = e.target.checked;
                              setCurrentConfig((prev) => ({ ...prev, enableEarlyLeaveThreshold: enabled }));
                              if (!touched.earlyLeaveThreshold) markTouched('earlyLeaveThreshold');
                            }}
                            className="acm-checkbox"
                          />
                          <span>Tính về sớm trước</span>
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={240}
                          value={currentConfig.earlyLeaveThresholdMinutes}
                          disabled={!currentConfig.enableEarlyLeaveThreshold}
                          onChange={(e) => {
                            const val = parseInt(e.target.value, 10);
                            setCurrentConfig((prev) => ({
                              ...prev,
                              earlyLeaveThresholdMinutes: isNaN(val) ? ('' as any) : val,
                            }));
                            if (!touched.earlyLeaveThreshold) markTouched('earlyLeaveThreshold');
                          }}
                          onBlur={() => markTouched('earlyLeaveThreshold')}
                          className={`acm-threshold-input${!currentConfig.enableEarlyLeaveThreshold ? ' acm-threshold-input--disabled' : ''}${showEarlyLeaveThresholdError ? ' acm-input--error' : ''}`}
                        />
                        <span className="acm-threshold-unit">phút</span>
                        <span
                          title="Số phút về sớm tối đa cho phép trước giờ tan ca mà không bị tính về sớm (từ 0 đến 240 phút)."
                          className="acm-help-icon"
                        >
                          <Info size={15} />
                        </span>
                      </div>
                      {showEarlyLeaveThresholdError && (
                        <div className="acm-field-error">
                          <span>•</span>
                          <span>{earlyLeaveThresholdError}</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Footer Modal */}
          <div className="acm-footer">
            <div className="acm-footer-info">
              Cấu hình đang thao tác trên: <strong className="acm-footer-branch">{currentBranchName}</strong>
            </div>
            <div className="acm-footer-actions">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="emp-btn emp-btn-secondary acm-cancel-btn"
              >
                Hủy bỏ
              </button>
              <button
                type="submit"
                disabled={isLoading || isSubmitting}
                className={`emp-btn emp-btn-primary acm-submit-btn${isLoading || isSubmitting ? ' acm-submit-btn--disabled' : ''}`}
              >
                {isSubmitting ? 'Đang lưu...' : 'Lưu cài đặt'}
              </button>
            </div>
          </div>
        </form>

        {/* Sub-modal Sao chép toàn bộ chính sách sang một hoặc nhiều chi nhánh đích */}
        {showCopyModal && (
          <div className="acm-copy-overlay">
            <div className="acm-copy-modal">
              {/* Header sub-modal sao chép */}
              <div className="acm-copy-header">
                <div className="acm-copy-header-left">
                  <Copy size={16} color="#0F766E" />
                  <span className="acm-copy-title">
                    Sao chép cấu hình sang chi nhánh khác
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCopyModal(false)}
                  className="acm-copy-close-btn"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Body sub-modal sao chép: tìm kiếm, chọn/bỏ chọn tất cả, danh sách chi nhánh đích & phản hồi */}
              <div className="acm-copy-body">
                <p className="acm-copy-desc">
                  Sao chép toàn bộ thông số chấm công của <strong>"{currentBranchName}"</strong> sang các chi nhánh được chọn:
                </p>

                {/* Ô tìm kiếm chi nhánh đích kèm bộ đếm ký tự */}
                <div className="acm-copy-search-wrap">
                  <input
                    type="text"
                    placeholder="Tìm nhanh chi nhánh đích..."
                    value={copySearch}
                    maxLength={50}
                    onChange={(e) => setCopySearch(e.target.value)}
                    className="acm-copy-search-input"
                  />
                  <span
                    className={`acm-copy-char-count${copySearch.length >= 50 ? ' acm-copy-char-count--limit' : ''}`}
                  >
                    {copySearch.length}/50
                  </span>
                </div>

                <div className="acm-copy-controls">
                  <button
                    type="button"
                    onClick={handleToggleSelectAllCopyTargets}
                    className="acm-copy-select-all"
                  >
                    Chọn / Bỏ chọn tất cả
                  </button>
                  <span className="acm-copy-count">
                    Đã chọn: <strong className="acm-copy-count-value">{targetBranchIds.length}</strong> chi nhánh
                  </span>
                </div>

                <div className="acm-copy-list">
                  {filteredOtherBranches.map((b) => {
                    const isChecked = targetBranchIds.includes(b.id);
                    return (
                      <label
                        key={b.id}
                        className={`acm-copy-item${isChecked ? ' acm-copy-item--checked' : ''}`}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => handleToggleTargetBranch(b.id)}
                          className="acm-copy-checkbox"
                        />
                        <span className="acm-copy-branch-name">{b.name}</span>
                      </label>
                    );
                  })}
                </div>

                {copyFeedback && (
                  <div
                    className={`acm-copy-feedback ${
                      copyFeedback.type === 'error'
                        ? 'acm-copy-feedback--error'
                        : 'acm-copy-feedback--success'
                    }`}
                  >
                    {copyFeedback.type === 'error' ? <AlertTriangle size={16} /> : <Check size={16} />}
                    <span>{copyFeedback.message}</span>
                  </div>
                )}
              </div>

              {/* Footer sub-modal sao chép */}
              <div className="acm-copy-footer">
                <button
                  type="button"
                  className="emp-btn emp-btn-secondary acm-copy-cancel-btn"
                  onClick={() => setShowCopyModal(false)}
                >
                  Hủy
                </button>
                <button
                  type="button"
                  className={`emp-btn emp-btn-primary acm-copy-confirm-btn${
                    isCopying || targetBranchIds.length === 0 ? ' acm-copy-confirm-btn--disabled' : ''
                  }`}
                  onClick={handleConfirmCopy}
                  disabled={isCopying || targetBranchIds.length === 0}
                >
                  {isCopying ? 'Đang sao chép...' : `Sao chép (${targetBranchIds.length})`}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
