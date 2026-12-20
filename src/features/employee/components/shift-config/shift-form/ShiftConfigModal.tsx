/**
 * Modal Thêm mới / Chỉnh sửa cấu hình ca làm việc mẫu (`ShiftConfigModal`).
 * Quản lý trực tiếp state form, đồng bộ danh sách chi nhánh, tính thời lượng ca qua đêm,
 * validation realtime 5 nhóm trường và gọi API Tạo mới / Cập nhật ca.
 * Dùng chung cho cả `ShiftConfigPage` và `WorkSchedulePage`.
 */
import React, { useState, useEffect, useMemo } from 'react';
import { Info, X, AlertCircle } from 'lucide-react';
import {
  shiftConfigApi,
  type ShiftConfigDto,
  type CreateShiftConfigRequest,
  type UpdateShiftConfigRequest,
} from '../../../api/shiftConfigApi';
import { employeeApi } from '../../../api/employeeApi';
import type { Branch } from '../../../types';
import { BranchMultiSelectDropdown } from '../shared/BranchMultiSelectDropdown';
import {
  calculateShiftDuration,
  formatTimeHHmm,
  toTimeSpanString,
} from '../shared/shiftTimeUtils';
import {
  getFirstShiftConfigError,
  validateShiftConfigForm,
} from './shiftConfigValidators';
import '../../../css/employee.css';
import '../../../css/components/ShiftConfigModal.css';

/**
 * Props đầu vào của `ShiftConfigModal`.
 */
export interface ShiftConfigModalProps {
  /** Cờ điều khiển hiển thị / ẩn modal */
  isOpen: boolean;
  /** Callback đóng modal */
  onClose: () => void;
  /** Mã chi nhánh mặc định được chọn sẵn khi tạo ca mới */
  branchId?: string;
  /** Tên chi nhánh (tùy chọn, giữ tương thích chữ ký prop từ các trang gọi) */
  branchName?: string;
  /** Danh sách chi nhánh truyền từ component cha (nếu trống sẽ tự tải từ `employeeApi.getBranches()`) */
  branches?: Branch[];
  /** Dữ liệu ca cần chỉnh sửa; `null`/`undefined` khi ở chế độ Thêm mới */
  shiftToEdit?: ShiftConfigDto | null;
  /** Danh sách các ca hiện có để kiểm tra trùng tên, mã ca và khung giờ ngay trên client */
  existingShifts?: ShiftConfigDto[];
  /** Callback được gọi sau khi lưu ca thành công với bản ghi ca vừa tạo/cập nhật */
  onSaved?: (savedShift?: ShiftConfigDto) => void;
}

/**
 * Component modal Thêm mới và Chỉnh sửa cấu hình ca làm việc mẫu.
 */
export const ShiftConfigModal: React.FC<ShiftConfigModalProps> = ({
  isOpen,
  onClose,
  branchId,
  branches: passedBranches,
  shiftToEdit,
  existingShifts = [],
  onSaved,
}) => {
  // === 1. STATE DANH SÁCH CHI NHÁNH & DỮ LIỆU FORM ===
  /** Toàn bộ danh sách chi nhánh khả dụng để chọn phạm vi áp dụng */
  const [allBranches, setAllBranches] = useState<Branch[]>(passedBranches || []);
  /** Mã ca làm việc (tùy chọn, tự viết hoa khi nhập) */
  const [shiftCode, setShiftCode] = useState('');
  /** Tên ca làm việc (bắt buộc) */
  const [shiftName, setShiftName] = useState('Tối');
  /** Giờ bắt đầu ca theo định dạng `HH:mm` */
  const [startTime, setStartTime] = useState('17:00');
  /** Giờ kết thúc ca theo định dạng `HH:mm` */
  const [endTime, setEndTime] = useState('21:00');
  /** Ghi chú / mô tả chi tiết cho ca làm việc */
  const [description, setDescription] = useState('');
  /** Danh sách mã chi nhánh áp dụng cho ca mẫu */
  const [selectedBranchIds, setSelectedBranchIds] = useState<string[]>([]);
  /** Trạng thái hoạt động của ca (bảo toàn giá trị gốc khi chỉnh sửa, mặc định `true` khi tạo mới) */
  const [isActive, setIsActive] = useState(true);

  // === 2. STATE VALIDATION & TRẠNG THÁI SUBMIT ===
  /** Bản đồ đánh dấu các trường đã tương tác để hiển thị lỗi inline */
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  /** Cờ đánh dấu người dùng đã bấm submit để hiện tất cả lỗi còn thiếu */
  const [hasSubmitted, setHasSubmitted] = useState(false);
  /** Cờ đang gọi API lưu cấu hình ca */
  const [submitting, setSubmitting] = useState(false);
  /** Thông báo lỗi chung hiển thị ở đầu form (lỗi validate submit hoặc lỗi Backend) */
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  /**
   * Đánh dấu trường đã được người dùng chạm tới để bật hiển thị lỗi inline.
   */
  const markTouched = (field: string) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
  };

  /**
   * Effect đồng bộ danh sách chi nhánh: ưu tiên danh sách truyền từ prop `branches`,
   * nếu chưa có sẽ gọi `employeeApi.getBranches()` làm fallback.
   */
  useEffect(() => {
    if (passedBranches && passedBranches.length > 0) {
      setAllBranches(passedBranches);
    } else {
      employeeApi.getBranches().then((list) => {
        setAllBranches(list || []);
      });
    }
  }, [passedBranches]);

  /**
   * Effect khởi tạo hoặc reset toàn bộ dữ liệu form mỗi khi mở modal, đổi ca cần sửa
   * hoặc đổi chi nhánh mặc định.
   */
  useEffect(() => {
    if (!isOpen) return;

    if (shiftToEdit) {
      // Bước 1: Nạp thông tin ca và danh sách chi nhánh áp dụng khi ở chế độ Chỉnh sửa
      setShiftCode(shiftToEdit.shiftCode || '');
      setShiftName(shiftToEdit.shiftName || '');
      setStartTime(formatTimeHHmm(shiftToEdit.startTime, '17:00'));
      setEndTime(formatTimeHHmm(shiftToEdit.endTime, '21:00'));
      setDescription(shiftToEdit.description || '');
      setIsActive(shiftToEdit.isActive ?? true);

      if (shiftToEdit.branchIds && shiftToEdit.branchIds.length > 0) {
        setSelectedBranchIds(shiftToEdit.branchIds);
      } else if (shiftToEdit.branchId) {
        setSelectedBranchIds([shiftToEdit.branchId]);
      } else {
        setSelectedBranchIds([]);
      }
    } else {
      // Bước 2: Khởi tạo giá trị mặc định và chi nhánh áp dụng ban đầu khi ở chế độ Thêm mới
      setShiftCode('');
      setShiftName('');
      setStartTime('17:00');
      setEndTime('21:00');
      setDescription('');
      setIsActive(true);
      if (branchId) {
        setSelectedBranchIds([branchId]);
      } else if (allBranches.length > 0) {
        setSelectedBranchIds([allBranches[0].id]);
      } else {
        setSelectedBranchIds([]);
      }
    }

    // Bước 3: Reset thông báo lỗi và trạng thái validation inline
    setErrorMessage(null);
    setTouched({});
    setHasSubmitted(false);
  }, [isOpen, shiftToEdit, branchId, allBranches.length]);

  // === 3. TÍNH TOÁN THỜI LƯỢNG & VALIDATION REALTIME ===
  /** Thông tin thời lượng ca (số giờ, cờ qua đêm và chuỗi hiển thị) tính tự động từ `startTime`/`endTime` */
  const durationInfo = useMemo(
    () => calculateShiftDuration(startTime, endTime),
    [startTime, endTime]
  );

  /** Kết quả validate realtime 5 nhóm trường (tên, mã, khung giờ, chi nhánh, mô tả) */
  const errors = useMemo(
    () =>
      validateShiftConfigForm(
        {
          shiftName,
          shiftCode,
          startTime,
          endTime,
          selectedBranchIds,
          description,
        },
        existingShifts,
        shiftToEdit?.id
      ),
    [shiftName, shiftCode, startTime, endTime, selectedBranchIds, description, existingShifts, shiftToEdit?.id]
  );

  // === 4. HANDLERS CHỌN CHI NHÁNH & SUBMIT FORM ===
  /** Bật/tắt chọn một chi nhánh áp dụng cho ca mẫu */
  const handleToggleBranch = (bId: string) => {
    setSelectedBranchIds((prev) =>
      prev.includes(bId) ? prev.filter((id) => id !== bId) : [...prev, bId]
    );
    if (!touched.branches) markTouched('branches');
  };

  /** Gỡ nhanh một chip chi nhánh đã chọn (chặn nổi bọt để không mở/đóng dropdown) */
  const handleRemoveBranch = (e: React.MouseEvent, bId: string) => {
    e.stopPropagation();
    setSelectedBranchIds((prev) => prev.filter((id) => id !== bId));
    if (!touched.branches) markTouched('branches');
  };

  /** Chọn toàn bộ danh sách chi nhánh áp dụng */
  const handleSelectAllBranches = () => {
    setSelectedBranchIds(allBranches.map((b) => b.id));
    if (!touched.branches) markTouched('branches');
  };

  /** Bỏ chọn toàn bộ chi nhánh áp dụng */
  const handleClearAllBranches = () => {
    setSelectedBranchIds([]);
    if (!touched.branches) markTouched('branches');
  };

  /**
   * Validate 5 nhóm trường (tên, mã, khung giờ/trùng ca, chi nhánh, mô tả) và gọi
   * `shiftConfigApi.createShiftConfig` hoặc `shiftConfigApi.updateShiftConfig`.
   */
  const handleSubmit = async (e: React.FormEvent) => {
    // Bước 1: Chặn reload trang và kiểm tra lỗi validation đầu tiên trên 5 nhóm trường
    e.preventDefault();
    setHasSubmitted(true);
    setErrorMessage(null);

    const firstError = getFirstShiftConfigError(errors);
    if (firstError) {
      setErrorMessage(firstError);
      return;
    }

    try {
      // Bước 2: Chuẩn hóa mã ca (in hoa), mô tả, khung giờ HH:mm:ss và đóng gói payload gửi API
      setSubmitting(true);
      const normalizedCode = shiftCode.trim() ? shiftCode.trim().toUpperCase() : undefined;
      const normalizedDesc = description.trim() ? description.trim() : undefined;

      const commonPayload = {
        shiftCode: normalizedCode,
        shiftName: shiftName.trim(),
        startTime: toTimeSpanString(startTime),
        endTime: toTimeSpanString(endTime),
        durationHours: durationInfo.hours,
        isCheckInNextDay: durationInfo.isNextDay,
        branchIds: selectedBranchIds,
        branchId: selectedBranchIds[0],
        description: normalizedDesc,
        isActive,
      };

      // Bước 3: Gọi API cập nhật hoặc tạo mới ca, báo kết quả về component cha và đóng modal
      const savedShift = shiftToEdit
        ? await shiftConfigApi.updateShiftConfig(
            shiftToEdit.id,
            commonPayload as UpdateShiftConfigRequest
          )
        : await shiftConfigApi.createShiftConfig(commonPayload as CreateShiftConfigRequest);

      onSaved?.(savedShift);
      onClose();
    } catch (err: any) {
      console.error('Lỗi lưu ca làm việc:', err);
      setErrorMessage(
        err?.response?.data?.message || err?.message || 'Có lỗi xảy ra khi lưu ca làm việc.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  // === 5. CỜ HIỂN THỊ LỖI INLINE TỪNG TRƯỜNG ===
  const showShiftNameError = Boolean((touched.shiftName || hasSubmitted) && errors.shiftName);
  const showShiftCodeError = Boolean((touched.shiftCode || hasSubmitted) && errors.shiftCode);
  const showTimeError = Boolean((touched.startTime || touched.endTime || hasSubmitted) && errors.time);
  const showBranchError = Boolean((touched.branches || hasSubmitted) && errors.branches);
  const showDescriptionError = Boolean((touched.description || hasSubmitted) && errors.description);

  return (
    <div className="emp-modal-overlay scm-overlay">
      <div className="emp-modal-card scm-card">
        {/* Header Modal */}
        <div className="scm-header">
          <h3 className="scm-title">
            {shiftToEdit ? 'Chỉnh sửa ca làm việc' : 'Thêm ca làm việc'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="scm-close-btn"
          >
            <X size={20} />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} noValidate className="scm-form">
          <div className="scm-body">
            {errorMessage && (
              <div className="scm-error-banner">
                <AlertCircle size={16} />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Hàng 1: Tên ca làm việc */}
            <div className="scm-row">
              <div className="scm-label-col">
                <label className="scm-label">
                  Tên ca làm việc <span className="scm-required">*</span>
                </label>
              </div>
              <div>
                <div className="scm-input-wrap">
                  <input
                    type="text"
                    placeholder="VD: Ca Sáng, Ca Chiều, Ca Tối..."
                    value={shiftName}
                    maxLength={100}
                    onChange={(e) => {
                      setShiftName(e.target.value);
                      if (!touched.shiftName) markTouched('shiftName');
                    }}
                    onBlur={() => markTouched('shiftName')}
                    className={`scm-input scm-input--name${showShiftNameError ? ' scm-input--error' : ''}`}
                    autoFocus
                  />
                  <span
                    className={`scm-char-count${shiftName.length >= 100 ? ' scm-char-count--limit' : ''}`}
                  >
                    {shiftName.length}/100
                  </span>
                </div>
                {showShiftNameError && (
                  <div className="scm-field-error">
                    <span>•</span>
                    <span>{errors.shiftName}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Hàng 2: Mã ca (tùy chọn) */}
            <div className="scm-row">
              <div className="scm-label-col">
                <span className="scm-label">Mã ca</span>
                <span className="scm-optional">(tùy chọn)</span>
              </div>
              <div>
                <div className="scm-input-wrap">
                  <input
                    type="text"
                    placeholder="VD: CA_SANG, CA_TOI... (để trống tự sinh CA001)"
                    value={shiftCode}
                    maxLength={30}
                    onChange={(e) => {
                      setShiftCode(e.target.value.toUpperCase());
                      if (!touched.shiftCode) markTouched('shiftCode');
                    }}
                    onBlur={() => markTouched('shiftCode')}
                    className={`scm-input scm-input--code${showShiftCodeError ? ' scm-input--error' : ''}`}
                  />
                  <span
                    className={`scm-char-count${shiftCode.length >= 30 ? ' scm-char-count--limit' : ''}`}
                  >
                    {shiftCode.length}/30
                  </span>
                </div>
                {showShiftCodeError && (
                  <div className="scm-field-error">
                    <span>•</span>
                    <span>{errors.shiftCode}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Hàng 3: Giờ làm việc & tự động hiển thị tổng thời lượng ca */}
            <div className="scm-row">
              <div className="scm-label-col scm-label-col--with-icon">
                <span className="scm-label">
                  Giờ làm việc <span className="scm-required">*</span>
                </span>
                <span
                  title="Khung giờ nhân viên thực hiện ca làm việc (tối thiểu 0.5h, tối đa 24h)"
                  className="scm-info-icon"
                >
                  <Info size={15} color="#94A3B8" />
                </span>
              </div>

              <div>
                <div className="scm-time-row">
                  <div className="scm-time-input-wrap">
                    <input
                      type="time"
                      value={startTime}
                      onChange={(e) => {
                        setStartTime(e.target.value);
                        if (!touched.startTime) markTouched('startTime');
                      }}
                      onBlur={() => markTouched('startTime')}
                      className={`scm-time-input${showTimeError ? ' scm-time-input--error' : ''}`}
                    />
                  </div>

                  <span className="scm-time-sep">Đến</span>

                  <div className="scm-time-input-wrap">
                    <input
                      type="time"
                      value={endTime}
                      onChange={(e) => {
                        setEndTime(e.target.value);
                        if (!touched.endTime) markTouched('endTime');
                      }}
                      onBlur={() => markTouched('endTime')}
                      className={`scm-time-input${showTimeError ? ' scm-time-input--error' : ''}`}
                    />
                  </div>

                  <span
                    className={`scm-duration${durationInfo.hours < 0.5 || durationInfo.hours > 24 ? ' scm-duration--invalid' : ''}`}
                  >
                    {durationInfo.text}
                  </span>
                </div>
                {showTimeError && (
                  <div className="scm-field-error">
                    <span>•</span>
                    <span>{errors.time}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Hàng 4: Phạm vi chi nhánh áp dụng */}
            <div className="scm-row">
              <label className="scm-label scm-label--branch">
                Phạm vi áp dụng <span className="scm-required">*</span>
              </label>
              <BranchMultiSelectDropdown
                branches={allBranches}
                selectedBranchIds={selectedBranchIds}
                onToggleBranch={handleToggleBranch}
                onRemoveBranch={handleRemoveBranch}
                onSelectAll={handleSelectAllBranches}
                onClearAll={handleClearAllBranches}
                onInteract={() => {
                  if (!touched.branches) markTouched('branches');
                }}
                error={errors.branches}
                showError={showBranchError}
              />
            </div>

            {/* Hàng 5: Mô tả ca (tùy chọn) */}
            <div className="scm-row">
              <div className="scm-label-col">
                <span className="scm-label">Mô tả ca</span>
                <span className="scm-optional">(tùy chọn)</span>
              </div>
              <div>
                <div className="scm-input-wrap">
                  <textarea
                    placeholder="Mô tả công việc hoặc ghi chú cho ca làm việc này..."
                    value={description}
                    maxLength={255}
                    rows={2}
                    onChange={(e) => {
                      setDescription(e.target.value);
                      if (!touched.description) markTouched('description');
                    }}
                    onBlur={() => markTouched('description')}
                    className={`scm-textarea${showDescriptionError ? ' scm-textarea--error' : ''}`}
                  />
                  <span
                    className={`scm-textarea-count${description.length >= 255 ? ' scm-char-count--limit' : ''}`}
                  >
                    {description.length}/255
                  </span>
                </div>
                {showDescriptionError && (
                  <div className="scm-field-error">
                    <span>•</span>
                    <span>{errors.description}</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Footer Modal */}
          <div className="scm-footer">
            <button
              type="button"
              className="emp-btn emp-btn-secondary scm-cancel-btn"
              onClick={onClose}
              disabled={submitting}
            >
              Hủy
            </button>
            <button
              type="submit"
              className="emp-btn emp-btn-primary scm-submit-btn"
              disabled={submitting}
            >
              {submitting ? 'Đang lưu...' : shiftToEdit ? 'Lưu thay đổi' : 'Thêm ca'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
