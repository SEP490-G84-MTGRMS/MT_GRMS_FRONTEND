import { useEffect, useState, type FC, type FormEvent } from 'react';
import { AlertCircle, Loader2, X } from 'lucide-react';
import { employeeWorkShiftApi } from '../../api/employeeWorkShiftApi';
import type {
  WorkShiftHandoverSummaryDto,
  WorkShiftScheduleInfo,
  WorkShiftTillOptionDto,
} from '../../types/workShiftTypes';
import { useAuthStore } from '../../../../stores/useAuthStore';
import '../../css/components/WorkShiftModals.css';

/** Props đầu vào cho modal mở ca làm việc của nhân viên (`EmployeeOpenWorkShiftModal`). */
export interface EmployeeOpenWorkShiftModalProps {
  isOpen: boolean;
  branchId: string;
  branchName?: string;
  tillId?: string;
  activeSchedule?: WorkShiftScheduleInfo | null;
  suggestedOpeningFloat?: number | null;
  onShiftOpened: (summary: WorkShiftHandoverSummaryDto) => void;
  onCancel?: () => void;
  canCancel?: boolean;
}

const MAX_CASH_AMOUNT = 999_999_999_999;
const OPENING_DISCREPANCY_THRESHOLD = 1000;

/** Định dạng số tiền hiển thị trong ô nhập (phân cách hàng nghìn bằng dấu phẩy). */
const formatMoneyInput = (value: number): string => {
  if (!Number.isFinite(value) || value <= 0) return '';
  return Math.round(value).toLocaleString('en-US');
};

/** Chuyển chuỗi tiền mặt người dùng nhập thành số nguyên không âm. */
const parseMoneyInput = (raw: string): number => {
  const digits = raw.replace(/[^\d]/g, '');
  if (!digits) return 0;
  const parsed = Number(digits);
  return Number.isSafeInteger(parsed) ? parsed : 0;
};

/**
 * Popup Mở ca làm việc của nhân viên gọi trực tiếp API /api/hr/work-shifts/open.
 */
export const EmployeeOpenWorkShiftModal: FC<EmployeeOpenWorkShiftModalProps> = ({
  isOpen,
  branchId,
  branchName = '',
  tillId,
  activeSchedule,
  suggestedOpeningFloat = null,
  onShiftOpened,
  onCancel,
  canCancel = true,
}) => {
  const { user } = useAuthStore();
  const [tills, setTills] = useState<WorkShiftTillOptionDto[]>([]);
  const [selectedTillId, setSelectedTillId] = useState<string>('');
  const [isLoadingTills, setIsLoadingTills] = useState<boolean>(false);
  const [openingFloatInput, setOpeningFloatInput] = useState<string>('');
  const [shiftName, setShiftName] = useState<string>('');
  const [startedAtLabel, setStartedAtLabel] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Khởi tạo tên ca, thời điểm bắt đầu và tải danh sách két quầy trống của chi nhánh khi mở modal
  useEffect(() => {
    if (!isOpen) return;

    // Bước 1: Sinh tên ca mặc định theo lịch HR hoặc khung giờ hiện tại và reset form
    const now = new Date();
    const hour = now.getHours();
    const fallbackSession = hour < 12 ? 'Ca Sáng' : hour < 18 ? 'Ca Chiều' : 'Ca Tối';
    const sessionName = activeSchedule?.shiftName?.trim() || fallbackSession;
    const dateStr = now.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
    const timeStr = now.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

    setShiftName(`${sessionName} - ${dateStr}`);
    setStartedAtLabel(`${dateStr} ${timeStr}`);
    setNotes('');
    setErrorMsg(null);
    setOpeningFloatInput(
      suggestedOpeningFloat != null && suggestedOpeningFloat > 0 ? formatMoneyInput(suggestedOpeningFloat) : ''
    );

    if (!branchId.trim()) {
      setTills([]);
      setSelectedTillId('');
      return;
    }

    // Bước 2: Tải danh sách két quầy chi nhánh, tự chọn két trống ưu tiên và điền gợi ý tiền đầu ca
    let cancelled = false;
    setIsLoadingTills(true);
    employeeWorkShiftApi
      .getBranchTills(branchId)
      .then((list) => {
        if (cancelled) return;
        setTills(list);
        const preferred =
          (tillId && list.find((t) => t.tillId === tillId && !t.isOccupied)) ||
          list.find((t) => !t.isOccupied) ||
          null;
        setSelectedTillId(preferred?.tillId || '');
        const preferredExpected =
          preferred?.expectedOpeningFloat != null && preferred.expectedOpeningFloat > 0
            ? preferred.expectedOpeningFloat
            : preferred?.suggestedOpeningFloat ?? null;
        if (preferredExpected != null && preferredExpected > 0) {
          setOpeningFloatInput(formatMoneyInput(preferredExpected));
        }
      })
      .catch(() => {
        if (!cancelled) {
          setTills([]);
          setSelectedTillId(tillId || '');
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoadingTills(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, branchId, tillId, activeSchedule?.shiftName, suggestedOpeningFloat]);

  if (!isOpen) return null;

  const cashierDisplayName = user?.fullName || user?.email || 'Nhân viên';
  const openingFloat = parseMoneyInput(openingFloatInput);
  const selectedTill = tills.find((t) => t.tillId === selectedTillId) || null;
  const effectiveSuggestedFloat =
    selectedTill?.expectedOpeningFloat !== undefined && selectedTill?.expectedOpeningFloat !== null
      ? Math.round(Number(selectedTill.expectedOpeningFloat))
      : selectedTill?.suggestedOpeningFloat !== undefined && selectedTill?.suggestedOpeningFloat !== null
      ? Math.round(Number(selectedTill.suggestedOpeningFloat))
      : suggestedOpeningFloat != null
      ? Math.round(Number(suggestedOpeningFloat))
      : null;
  // Khi ca trước chưa được Chủ duyệt bàn giao (chưa hạch toán sổ quỹ),
  // tiền thực tế đang nằm trong két là expectedOpeningFloat (RetainedFloatAmount ca trước), không phải số dư sổ quỹ cũ.
  const displayDrawerBalance = Math.max(
    0,
    effectiveSuggestedFloat ?? Math.round(Number(selectedTill?.systemDrawerBalance ?? 0))
  );
  const hasExpectedBalance =
    effectiveSuggestedFloat !== null &&
    (effectiveSuggestedFloat > 0 || selectedTill?.suggestedOpeningFloat != null);
  const openingDiscrepancy = hasExpectedBalance && effectiveSuggestedFloat !== null
    ? openingFloat - effectiveSuggestedFloat
    : 0;
  const requiresOpeningDiscrepancyNote =
    hasExpectedBalance && Math.abs(openingDiscrepancy) >= OPENING_DISCREPANCY_THRESHOLD;
  const allTillsOccupied = !isLoadingTills && tills.length > 0 && tills.every((t) => t.isOccupied);

  /** Cập nhật két quầy được chọn và đồng bộ lại gợi ý tiền mặt đầu ca từ ca trước trên két đó. */
  const handleTillChange = (nextTillId: string) => {
    setSelectedTillId(nextTillId);
    setErrorMsg(null);
    const nextTill = tills.find((t) => t.tillId === nextTillId);
    const nextExpected =
      nextTill?.expectedOpeningFloat != null && nextTill.expectedOpeningFloat > 0
        ? nextTill.expectedOpeningFloat
        : nextTill?.suggestedOpeningFloat ?? null;
    if (nextExpected != null && nextExpected > 0) {
      setOpeningFloatInput(formatMoneyInput(nextExpected));
    } else if (nextTill) {
      setOpeningFloatInput('');
    }
  };

  /** Xử lý nhập tiền mặt đầu ca chỉ cho phép chữ số nguyên. */
  const handleOpeningFloatChange = (raw: string) => {
    const digits = raw.replace(/[^\d]/g, '');
    if (!digits) {
      setOpeningFloatInput('');
      return;
    }
    const parsed = Number(digits);
    if (Number.isSafeInteger(parsed) && parsed <= MAX_CASH_AMOUNT) {
      setOpeningFloatInput(parsed.toLocaleString('en-US'));
    }
  };

  /** Gửi yêu cầu mở ca làm việc lên /api/hr/work-shifts/open. */
  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    // Bước 1: Kiểm tra điều kiện chi nhánh, két quầy còn trống và phạm vi tiền mặt đầu ca
    if (!branchId.trim()) {
      setErrorMsg('Chưa xác định được chi nhánh làm việc.');
      return;
    }
    if (allTillsOccupied) {
      setErrorMsg('Tất cả két quầy của chi nhánh đang có nhân viên sử dụng.');
      return;
    }
    if (tills.length > 0 && !selectedTillId) {
      setErrorMsg('Vui lòng chọn két quầy để mở ca bán hàng.');
      return;
    }
    if (!Number.isSafeInteger(openingFloat) || openingFloat < 0 || openingFloat > MAX_CASH_AMOUNT) {
      setErrorMsg('Tiền mặt đầu ca phải là số nguyên từ 0 đến 999.999.999.999đ.');
      return;
    }
    // Bước 2: Bắt buộc nhập ghi chú giải trình khi tiền đầu ca chênh lệch từ ngưỡng cho phép trở lên
    if (requiresOpeningDiscrepancyNote && !notes.trim()) {
      const diffText =
        openingDiscrepancy > 0
          ? `+${openingDiscrepancy.toLocaleString('vi-VN')}đ`
          : `${openingDiscrepancy.toLocaleString('vi-VN')}đ`;
      setErrorMsg(
        `Tiền mặt đầu ca chênh lệch ${diffText} so với số dư kỳ vọng của két (${(effectiveSuggestedFloat ?? 0).toLocaleString('vi-VN')}đ). Vui lòng nhập ghi chú giải trình.`
      );
      return;
    }
    if (notes.trim().length > 500) {
      setErrorMsg('Ghi chú tối đa 500 ký tự.');
      return;
    }

    // Bước 3: Gửi yêu cầu mở ca lên Backend và trả phiếu tổng hợp ca về component cha
    setIsLoading(true);
    try {
      const openedSummary = await employeeWorkShiftApi.openWorkShift({
        branchId,
        openingFloat,
        tillId: selectedTillId || tillId || undefined,
        shiftName: shiftName.trim() || 'Ca bán hàng',
        notes: notes.trim() || undefined,
      });
      onShiftOpened(openedSummary);
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { message?: string } }; message?: string };
      setErrorMsg(
        axiosErr.response?.data?.message ||
          axiosErr.message ||
          'Không thể mở ca làm việc. Vui lòng thử lại.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="shm-backdrop" onClick={() => canCancel && !isLoading && onCancel?.()}>
      <div
        className="shm-dialog shm-dialog--open"
        role="dialog"
        aria-modal="true"
        aria-labelledby="emp-open-work-shift-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shm-header">
          <div className="shm-title-row">
            <h2 id="emp-open-work-shift-title" className="shm-title">
              Mở ca làm việc
            </h2>
          </div>
          {canCancel && (
            <button
              type="button"
              className="shm-close-btn"
              onClick={onCancel}
              disabled={isLoading}
              title="Đóng"
            >
              <X size={18} />
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit}>
          <div className="shm-body">
            {errorMsg && (
              <div className="shm-alert shm-alert--error" role="alert">
                <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="shm-form-row">
              <span className="shm-label">Nhân viên ca</span>
              <div className="shm-static-value">
                <span>{cashierDisplayName}</span>
                {activeSchedule?.shiftName && (
                  <span className="shm-schedule-badge">
                    {activeSchedule.shiftName}
                    {activeSchedule.plannedStartTime && activeSchedule.plannedEndTime
                      ? ` (${activeSchedule.plannedStartTime.slice(0, 5)} - ${activeSchedule.plannedEndTime.slice(0, 5)})`
                      : ''}
                  </span>
                )}
              </div>
            </div>

            <div className="shm-form-row">
              <span className="shm-label">Chi nhánh</span>
              <div className="shm-static-value">{branchName || 'Chi nhánh hiện tại'}</div>
            </div>

            <div className="shm-form-row">
              <label htmlFor="emp-shm-till-select" className="shm-label">
                Két quầy <span style={{ color: '#dc2626' }}>*</span>
              </label>
              {isLoadingTills ? (
                <div className="shm-static-value" style={{ color: '#64748b', fontSize: 13 }}>
                  <Loader2 size={14} className="animate-spin" />
                  <span>Đang tải danh sách két quầy...</span>
                </div>
              ) : (
                <select
                  id="emp-shm-till-select"
                  className="shm-line-input"
                  value={selectedTillId}
                  onChange={(e) => handleTillChange(e.target.value)}
                  disabled={isLoading || tills.length === 0 || allTillsOccupied}
                  required={tills.length > 0}
                >
                  {tills.length === 0 ? (
                    <option value="">Két quầy mặc định</option>
                  ) : (
                    <>
                      {!selectedTillId && <option value="">-- Chọn két quầy --</option>}
                      {tills.map((t) => (
                        <option key={t.tillId} value={t.tillId} disabled={t.isOccupied}>
                          {t.isOccupied
                            ? `${t.tillName} (Đang dùng — ${t.occupiedByCashierName || 'Thu ngân'}${t.occupiedByShiftCode ? ` · ${t.occupiedByShiftCode}` : ''})`
                            : t.tillName}
                        </option>
                      ))}
                    </>
                  )}
                </select>
              )}
              {allTillsOccupied && (
                <span className="shm-hint" style={{ color: '#b91c1c' }}>
                  Tất cả két quầy của chi nhánh đang có nhân viên sử dụng.
                </span>
              )}
            </div>

            <div className="shm-form-row">
              <span className="shm-label">Giờ bắt đầu</span>
              <div className="shm-readonly-box">
                <span>{startedAtLabel}</span>
              </div>
            </div>

            {selectedTill && (
              <div className="shm-form-row">
                <span className="shm-label">Số dư két hiện tại</span>
                <div className="shm-readonly-box">
                  <span>{displayDrawerBalance.toLocaleString('vi-VN')} đ</span>
                </div>
              </div>
            )}

            <div className="shm-form-row">
              <label htmlFor="emp-shm-opening-float" className="shm-label">
                Tiền mặt đầu ca
              </label>
              <input
                id="emp-shm-opening-float"
                type="text"
                inputMode="numeric"
                className="shm-line-input shm-line-input--money"
                value={openingFloatInput}
                onChange={(e) => handleOpeningFloatChange(e.target.value)}
                placeholder="0"
                disabled={isLoading || allTillsOccupied}
              />
              {effectiveSuggestedFloat !== null && effectiveSuggestedFloat !== undefined && (
                <span className="shm-hint">
                  Số dư kỳ vọng đầu ca{selectedTill ? ` trên ${selectedTill.tillName}` : ''}: {effectiveSuggestedFloat.toLocaleString('vi-VN')} đ
                </span>
              )}
            </div>

            {requiresOpeningDiscrepancyNote && (
              <div
                className="shm-alert shm-alert--error"
                role="alert"
                style={{ background: '#fffbeb', color: '#92400e', borderColor: '#fcd34d' }}
              >
                <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>
                  Chênh lệch đầu ca:{' '}
                  <strong>
                    {openingDiscrepancy > 0
                      ? `+${openingDiscrepancy.toLocaleString('vi-VN')} đ (Thừa)`
                      : `${openingDiscrepancy.toLocaleString('vi-VN')} đ (Thiếu)`}
                  </strong>{' '}
                  so với số dư két kỳ vọng. Vui lòng nhập lý do giải trình bên dưới.
                </span>
              </div>
            )}

            <div className="shm-form-row">
              <label htmlFor="emp-shm-open-notes" className="shm-label">
                Ghi chú {requiresOpeningDiscrepancyNote && <span style={{ color: '#dc2626' }}>*</span>}
              </label>
              <input
                id="emp-shm-open-notes"
                type="text"
                className="shm-line-input"
                placeholder={
                  requiresOpeningDiscrepancyNote
                    ? 'Bắt buộc nhập lý do chênh lệch tiền đầu ca...'
                    : 'Nhập ghi chú'
                }
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                disabled={isLoading}
                maxLength={500}
                required={requiresOpeningDiscrepancyNote}
              />
            </div>
          </div>

          <div className="shm-footer shm-footer--end">
            <div className="shm-footer-actions">
              {canCancel && onCancel && (
                <button
                  type="button"
                  className="shm-btn shm-btn--secondary"
                  onClick={onCancel}
                  disabled={isLoading}
                >
                  Bỏ qua
                </button>
              )}
              <button
                type="submit"
                className="shm-btn shm-btn--primary"
                disabled={isLoading || isLoadingTills || allTillsOccupied}
              >
                {isLoading && <Loader2 size={15} className="animate-spin" />}
                <span>{isLoading ? 'Đang mở ca...' : 'Mở ca'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
