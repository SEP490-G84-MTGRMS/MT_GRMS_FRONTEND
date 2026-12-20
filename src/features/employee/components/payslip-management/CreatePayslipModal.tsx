import React, { useState, useEffect } from 'react';
import { Settings, Sliders, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import type { Branch } from '../../types';
import { AttendanceConfigModal } from '../shift-config';
import { payslipApi, extractErrorMessage } from '../../api/payslipApi';
import { scheduleApi } from '../../api/scheduleApi';
import { attendancePolicyApi } from '../../api/attendancePolicyApi';
import { getVietnamCurrentMonthIso } from '../../lib/vietnamTime';
import { NotificationModal } from '../../../../components/common';
import '../../css/components/CreatePayslipModal.css';

/** Props đầu vào cho modal khởi tạo bảng lương hàng loạt (`CreatePayslipModal`). */
interface CreatePayslipModalProps {
  isOpen: boolean;
  onClose: () => void;
  branches?: Branch[];
  initialPeriodMonth?: string;
  onCalculationSuccess?: (resultCount: number) => void;
  onCreateSuccess?: (periodMonth: string, branchName: string) => void;
}

/**
 * Modal khởi tạo bảng lương hàng loạt theo kỳ tháng, chi nhánh và hình thức lương,
 * hỗ trợ mở nhanh cấu hình chính sách chấm công chi nhánh trước khi tính lương.
 */
export const CreatePayslipModal: React.FC<CreatePayslipModalProps> = ({
  isOpen,
  onClose,
  branches = [],
  initialPeriodMonth,
  onCalculationSuccess,
  onCreateSuccess,
}) => {
  const [periodMonth, setPeriodMonth] = useState(() => initialPeriodMonth || getVietnamCurrentMonthIso());
  const [branchId, setBranchId] = useState('ALL');
  const [salaryTypeFilter, setSalaryTypeFilter] = useState<'ALL' | 'MONTHLY' | 'SHIFT' | 'HOURLY'>('ALL');
  const [standardDayHours, setStandardDayHours] = useState(8.0);
  const [isAttendanceConfigOpen, setIsAttendanceConfigOpen] = useState(false);
  const [policyFeedback, setPolicyFeedback] = useState<string | null>(null);
  const [batchNote, setBatchNote] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Đồng bộ kỳ tháng ban đầu và xóa thông báo lỗi/thành công mỗi khi mở lại modal
  useEffect(() => {
    if (initialPeriodMonth) {
      setPeriodMonth(initialPeriodMonth);
    }
    setSubmitError(null);
    setSuccessMessage(null);
  }, [initialPeriodMonth, isOpen]);

  // Tải số giờ công chuẩn theo chính sách chấm công của chi nhánh đang chọn
  useEffect(() => {
    if (!isOpen || isAttendanceConfigOpen) return;
    const targetBranchId = branchId !== 'ALL' ? branchId : branches[0]?.id;
    if (!targetBranchId) return;

    let cancelled = false;
    attendancePolicyApi
      .getByBranch(targetBranchId)
      .then((policy) => {
        if (!cancelled && policy?.standardDayHours) {
          setStandardDayHours(policy.standardDayHours);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setStandardDayHours(8.0);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, isAttendanceConfigOpen, branchId, branches]);

  if (!isOpen) return null;

  /**
   * Validate kỳ tháng & ghi chú, kiểm tra sự tồn tại của ca làm việc hợp lệ trong tháng
   * rồi gọi `POST /api/payslips/generate-batch` để khởi tạo bảng lương hàng loạt.
   */
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    // Bước 1: Kiểm tra hợp lệ định dạng kỳ tháng (yyyy-MM) và độ dài ghi chú
    if (!periodMonth || !/^\d{4}-(0[1-9]|1[0-2])$/.test(periodMonth.trim())) {
      setSubmitError('Kỳ tính lương phải có định dạng yyyy-MM (Ví dụ: 2026-11).');
      return;
    }
    if (batchNote.length > 500) {
      setSubmitError('Ghi chú không được vượt quá 500 ký tự.');
      return;
    }
    setIsSubmitting(true);
    setSubmitError(null);

    try {
      // Bước 2: Tải danh sách ca làm việc trong tháng để xác minh có nhân viên phát sinh công hợp lệ
      const [year, month] = periodMonth.trim().split('-').map(Number);
      const fromDate = `${year}-${String(month).padStart(2, '0')}-01`;
      const lastDay = new Date(year, month, 0).getDate();
      const toDate = `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;

      const schedulesInMonth = await scheduleApi.getRawSchedules({
        branchId: branchId !== 'ALL' ? branchId : undefined,
        fromDate,
        toDate,
        pageSize: 1000,
      });

      const validSchedules = schedulesInMonth.filter(
        (s) => (s.status || '').toLowerCase() !== 'cancelled' || (s.approvalType || '').toUpperCase() === 'UNPAID_LEAVE'
      );

      if (validSchedules.length === 0) {
        setSubmitError(
          `Không có nhân viên nào có ca làm việc trong kỳ ${String(month).padStart(2, '0')}/${year}. Chỉ nhân viên có ca làm việc trong tháng mới được khởi tạo bảng lương.`
        );
        setIsSubmitting(false);
        return;
      }

      // Bước 3: Ánh xạ bộ lọc hình thức lương sang mã enum Backend và gọi API khởi tạo bảng lương hàng loạt
      let typeFilterNum: number | undefined = undefined;
      if (salaryTypeFilter === 'MONTHLY') typeFilterNum = 1;
      else if (salaryTypeFilter === 'HOURLY') typeFilterNum = 2;
      else if (salaryTypeFilter === 'SHIFT') typeFilterNum = 3;

      const createdList = await payslipApi.generateMonthlyPayroll({
        periodMonth,
        branchId: branchId !== 'ALL' ? branchId : undefined,
        salaryTypeFilter: typeFilterNum,
        note: batchNote.trim() || undefined,
      });

      // Bước 4: Thông báo kết quả thành công về component cha hoặc hiển thị modal thông báo
      const bName =
        branchId === 'ALL'
          ? 'Tất cả chi nhánh'
          : branches.find((b) => b.id === branchId)?.name || 'Chi nhánh đã chọn';

      if (onCreateSuccess) {
        onCreateSuccess(periodMonth, bName);
      }

      if (onCalculationSuccess) {
        onCalculationSuccess(createdList.length);
      } else {
        setSuccessMessage(
          `Đã tính toán và khởi tạo thành công ${createdList.length} phiếu lương cho kỳ ${periodMonth}!`
        );
      }
    } catch (err: any) {
      const msg = extractErrorMessage(err, 'Lỗi khi tính toán bảng lương.');
      setSubmitError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="emp-modal-overlay">
      <div className="emp-modal-card cpm-modal-card">
        {/* Header */}
        <div className="emp-modal-header">
          <h3 className="cpm-modal-title">Khởi tạo bảng lương</h3>
          <button type="button" className="emp-modal-close-btn" onClick={onClose} disabled={isSubmitting}>
            &times;
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit}>
          <div className="emp-modal-body cpm-modal-body">
            {submitError && (
              <div className="cpm-error-banner">
                <AlertCircle size={16} color="#DC2626" className="cpm-icon-shrink" />
                <span>{submitError}</span>
              </div>
            )}

            {/* Hàng 1: Kỳ tháng & Chi nhánh */}
            <div className="emp-grid-2">
              <div className="emp-form-group cpm-form-group">
                <label className="emp-form-label">
                  Kỳ lương <span className="required">*</span>
                </label>
                <input
                  type="month"
                  className="emp-form-input"
                  value={periodMonth}
                  onChange={(e) => setPeriodMonth(e.target.value)}
                  required
                />
              </div>

              <div className="emp-form-group cpm-form-group">
                <label className="emp-form-label">Chi nhánh</label>
                <select
                  className="emp-form-select"
                  value={branchId}
                  onChange={(e) => {
                    setBranchId(e.target.value);
                    setPolicyFeedback(null);
                  }}
                >
                  <option value="ALL">Tất cả chi nhánh</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Hình thức lương (chọn nhanh 1 chạm) */}
            <div className="emp-form-group cpm-form-group">
              <label className="emp-form-label">Hình thức lương</label>
              <div className="cpm-salary-type-grid">
                {(
                  [
                    { value: 'ALL', label: 'Tất cả' },
                    { value: 'MONTHLY', label: 'Theo tháng' },
                    { value: 'SHIFT', label: 'Theo ca' },
                    { value: 'HOURLY', label: 'Theo giờ' },
                  ] as const
                ).map((opt) => {
                  const active = salaryTypeFilter === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setSalaryTypeFilter(opt.value)}
                      className={`cpm-salary-type-btn${active ? ' cpm-salary-type-btn--active' : ''}`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Thanh cấu hình chính sách gọn */}
            <div className="cpm-policy-bar">
              <div className="cpm-policy-info">
                <Sliders size={15} color="#0F766E" className="cpm-icon-shrink" />
                {policyFeedback ? (
                  <span className="cpm-policy-feedback">
                    <CheckCircle2 size={14} className="cpm-icon-shrink" />
                    {policyFeedback}
                  </span>
                ) : (
                  <span>
                    Chuẩn công: <strong>{standardDayHours.toFixed(1)}h/ngày</strong>
                  </span>
                )}
              </div>

              <button
                type="button"
                className="emp-btn emp-btn-secondary cpm-config-btn"
                onClick={() => setIsAttendanceConfigOpen(true)}
                title="Cấu hình giờ chuẩn, quy đổi công & OT"
              >
                <Settings size={13} />
                Cấu hình
              </button>
            </div>

            {/* Ghi chú */}
            <div className="emp-form-group cpm-form-group">
              <div className="cpm-note-header">
                <label className="emp-form-label cpm-note-label">Ghi chú</label>
                {batchNote.length > 0 && (
                  <span className={`cpm-note-counter${batchNote.length > 500 ? ' cpm-note-counter--over' : ''}`}>
                    {batchNote.length}/500
                  </span>
                )}
              </div>
              <input
                type="text"
                className={`emp-form-input${batchNote.length > 500 ? ' cpm-input--error' : ''}`}
                maxLength={500}
                placeholder="Ghi chú kỳ lương (không bắt buộc)"
                value={batchNote}
                onChange={(e) => setBatchNote(e.target.value)}
              />
            </div>

            <div className="cpm-hint-text">
              Tự động tổng hợp công, OT, phụ cấp và cấn trừ tạm ứng trong kỳ.
            </div>
          </div>

          <div className="emp-modal-footer">
            <button type="button" className="emp-btn emp-btn-secondary" onClick={onClose} disabled={isSubmitting}>
              Hủy
            </button>
            <button
              type="submit"
              className="emp-btn emp-btn-primary cpm-submit-btn"
              disabled={isSubmitting}
            >
              {isSubmitting && <Loader2 size={16} className="animate-spin" />}
              <span>{isSubmitting ? 'Đang tính lương...' : 'Tính lương'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Modal Cấu hình chính sách chấm công chi nhánh */}
      <AttendanceConfigModal
        isOpen={isAttendanceConfigOpen}
        onClose={() => setIsAttendanceConfigOpen(false)}
        branches={branches}
        initialBranchId={branchId !== 'ALL' ? branchId : branches[0]?.id}
        onSaveSuccess={(savedBranchId, savedConfig) => {
          const bObj = branches.find((b) => b.id === savedBranchId);
          setStandardDayHours(savedConfig.standardDayHours);
          setPolicyFeedback(
            `Đã lưu cấu hình [${bObj?.name || 'Chi nhánh'}]: ${savedConfig.standardDayHours}h/công, ${savedConfig.conversionRules.length} mốc quy đổi`
          );
          setIsAttendanceConfigOpen(false);
        }}
      />

      {successMessage && (
        <NotificationModal
          isOpen={true}
          type="success"
          title="Khởi tạo bảng lương thành công"
          message={successMessage}
          onClose={() => {
            setSuccessMessage(null);
            onClose();
          }}
        />
      )}
    </div>
  );
};
