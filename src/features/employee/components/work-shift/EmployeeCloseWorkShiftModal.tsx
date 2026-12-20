import { useEffect, useState, type FC } from 'react';
import { AlertCircle, AlertTriangle, Loader2, X } from 'lucide-react';
import { employeeWorkShiftApi } from '../../api/employeeWorkShiftApi';
import type { WorkShiftHandoverSummaryDto } from '../../types/workShiftTypes';
import { useAuthStore } from '../../../../stores/useAuthStore';
import '../../css/components/WorkShiftModals.css';

/** Props đầu vào cho modal đóng ca làm việc 2 bước (`EmployeeCloseWorkShiftModal`). */
export interface EmployeeCloseWorkShiftModalProps {
  isOpen: boolean;
  shiftId: string;
  initialSummary?: WorkShiftHandoverSummaryDto | null;
  branchName?: string;
  onClose: () => void;
  onShiftClosed: (closedSummary: WorkShiftHandoverSummaryDto) => void;
}

const DISCREPANCY_REASON_THRESHOLD = 1000;
const MAX_CASH_AMOUNT = 999_999_999_999;

/** Định dạng số tiền hiển thị dạng ngăn cách hàng nghìn. */
const formatMoney = (value?: number | null): string => {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return '0';
  return Math.round(num).toLocaleString('en-US');
};

/** Chuyển chuỗi nhập tiền mặt thành số nguyên không âm (tối đa 999.999.999.999đ). */
const parseMoneyInput = (raw: string): number => {
  const digits = raw.replace(/[^\d]/g, '');
  if (!digits) return 0;
  const parsed = Number(digits);
  if (!Number.isSafeInteger(parsed)) return MAX_CASH_AMOUNT;
  return Math.min(parsed, MAX_CASH_AMOUNT);
};

/** Định dạng trực tiếp chuỗi thời gian giờ Việt Nam (UTC+7) từ BE, không chuyển đổi múi giờ. */
const formatDateTimeVn = (iso?: string | null): string => {
  if (!iso) return '--/--/----';
  const trimmed = iso.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(trimmed);
  if (match) {
    const [, yyyy, mm, dd, hh, min] = match;
    return `${hh}:${min} ${dd}/${mm}/${yyyy}`;
  }
  return trimmed;
};

/** Tính tiền để lại két mặc định = min(Tiền đầu ca, Tiền thực tế). */
const computeDefaultRetained = (cashCounted: number, openingFloatVal: number): number => {
  const safeCash = Math.max(0, Math.round(cashCounted));
  const safeOpening = Math.max(0, Math.round(openingFloatVal));
  return Math.min(safeOpening, safeCash);
};

/**
 * Modal Đóng ca làm việc 2 bước gọi trực tiếp /api/hr/work-shifts/{id}/handover-summary & /close:
 * - Bước 1: Nhập Tiền mặt cuối ca.
 * - Bước 2: Xem Phiếu bàn giao 4 khối, phân bổ Tiền để lại két / Nộp két sắt và xác nhận Đóng ca.
 */
export const EmployeeCloseWorkShiftModal: FC<EmployeeCloseWorkShiftModalProps> = ({
  isOpen,
  shiftId,
  initialSummary = null,
  branchName,
  onClose,
  onShiftClosed,
}) => {
  const { user } = useAuthStore();
  const [step, setStep] = useState<1 | 2>(1);
  const [summaryData, setSummaryData] = useState<WorkShiftHandoverSummaryDto | null>(initialSummary);
  const [actualCash, setActualCash] = useState<number>(0);
  const [retainedFloat, setRetainedFloat] = useState<number>(0);
  const [notes, setNotes] = useState<string>('');
  const [isLoadingSummary, setIsLoadingSummary] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !shiftId) return;
    let cancelled = false;

    setStep(1);
    setErrorMsg(null);
    if (initialSummary) {
      setSummaryData(initialSummary);
      const initActual = Math.max(0, Math.round(Number(initialSummary.expectedCash ?? 0)));
      setActualCash(initActual);
      setRetainedFloat(computeDefaultRetained(initActual, Number(initialSummary.openingFloat ?? 0)));
      setNotes('');
    }

    /** Tải số liệu tổng hợp bàn giao 4 khối mới nhất của ca đang mở để đồng bộ tiền kỳ vọng & trạng thái phiếu thu/chi chờ duyệt */
    const loadSummary = async () => {
      // Bước 1: Gọi API lấy phiếu tổng hợp bàn giao 4 khối mới nhất của ca
      setIsLoadingSummary(true);
      try {
        const latest = await employeeWorkShiftApi.getHandoverSummary(shiftId);
        if (cancelled || !latest) return;
        // Bước 2: Cập nhật số liệu kỳ vọng, tiền mặt thực tế mặc định và tiền để lại két tương ứng
        setSummaryData(latest);
        const nextActual = Math.max(0, Math.round(Number(latest.expectedCash ?? 0)));
        setActualCash(nextActual);
        setRetainedFloat(computeDefaultRetained(nextActual, Number(latest.openingFloat ?? 0)));
        setNotes('');
      } catch (err: unknown) {
        if (cancelled) return;
        const axiosErr = err as { response?: { data?: { message?: string } }; message?: string };
        setErrorMsg(axiosErr.response?.data?.message || axiosErr.message || 'Không thể tải phiếu bàn giao ca.');
      } finally {
        if (!cancelled) setIsLoadingSummary(false);
      }
    };

    void loadSummary();
    return () => {
      cancelled = true;
    };
  }, [isOpen, shiftId]);

  if (!isOpen) return null;

  const openingFloat = Math.round(Number(summaryData?.openingFloat ?? 0));
  const expectedCash = Math.round(Number(summaryData?.expectedCash ?? 0));
  const netCashInShift = Math.round(Number(summaryData?.netCashInShift ?? expectedCash - openingFloat));
  const discrepancy = actualCash - expectedCash;
  const pendingCount = summaryData?.pendingApprovalCount ?? 0;
  const requiresDiscrepancyNote = Math.abs(discrepancy) >= DISCREPANCY_REASON_THRESHOLD;

  const clampedRetainedFloat = Math.min(Math.max(0, retainedFloat), Math.max(0, actualCash));
  const droppedToSafe = Math.max(0, actualCash - clampedRetainedFloat);

  const cashierDisplayName =
    user?.fullName ||
    user?.email ||
    summaryData?.participants?.[0]?.fullName ||
    'Nhân viên';
  const branchLabel = branchName || summaryData?.branchName || 'Chi nhánh hiện tại';

  /** Cập nhật Tiền để lại két và tự cân bằng Tiền nộp két sắt. */
  const handleRetainedFloatChange = (raw: string) => {
    const parsed = parseMoneyInput(raw);
    setRetainedFloat(Math.min(parsed, Math.max(0, actualCash)));
  };

  /** Cập nhật Tiền nộp két sắt và tự cân bằng Tiền để lại két. */
  const handleDroppedToSafeChange = (raw: string) => {
    const parsed = parseMoneyInput(raw);
    const clampedDrop = Math.min(parsed, Math.max(0, actualCash));
    setRetainedFloat(Math.max(0, actualCash - clampedDrop));
  };

  /** Chuyển từ Bước 1 sang Bước 2 xem Phiếu bàn giao ca. */
  const handleGoToHandover = () => {
    setErrorMsg(null);
    if (!Number.isSafeInteger(actualCash) || actualCash < 0 || actualCash > MAX_CASH_AMOUNT) {
      setErrorMsg('Tiền mặt cuối ca phải là số nguyên từ 0 đến 999.999.999.999đ.');
      return;
    }
    setRetainedFloat(computeDefaultRetained(actualCash, openingFloat));
    setStep(2);
  };

  /** Gửi yêu cầu chốt ca lên /api/hr/work-shifts/{id}/close. */
  const handleConfirmClose = async () => {
    setErrorMsg(null);

    // Bước 1: Chặn đóng ca nếu vẫn còn phiếu chi đang chờ Chủ cửa hàng phê duyệt
    if (pendingCount > 0) {
      setErrorMsg(
        `Ca làm việc còn ${pendingCount} phiếu chi đang chờ Chủ cửa hàng duyệt. Vui lòng xử lý trước khi đóng ca.`
      );
      return;
    }

    // Bước 2: Kiểm tra bắt buộc nhập ghi chú giải trình khi tiền chênh lệch đạt ngưỡng
    const trimmedNotes = notes.trim();
    if (requiresDiscrepancyNote && !trimmedNotes) {
      setErrorMsg('Chênh lệch tiền từ 1.000đ trở lên bắt buộc nhập Ghi chú giải trình.');
      return;
    }

    // Bước 3: Gọi API chốt ca kèm phân bổ tiền để lại két / nộp két sắt và thông báo về component cha
    setIsSubmitting(true);
    try {
      const closedSummary = await employeeWorkShiftApi.closeWorkShift(shiftId, {
        actualCashCounted: actualCash,
        retainedFloatAmount: clampedRetainedFloat,
        droppedToSafeAmount: droppedToSafe,
        notes: trimmedNotes || undefined,
      });
      onShiftClosed(closedSummary);
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { message?: string } }; message?: string };
      setErrorMsg(
        axiosErr.response?.data?.message ||
          axiosErr.message ||
          'Không thể đóng ca làm việc. Vui lòng thử lại.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  if (step === 1) {
    return (
      <div className="shm-backdrop" onClick={() => !isSubmitting && onClose()}>
        <div
          className="shm-dialog shm-dialog--close-step1"
          role="dialog"
          aria-modal="true"
          aria-labelledby="emp-close-shift-step1-title"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="shm-header">
            <h2 id="emp-close-shift-step1-title" className="shm-title">
              Đóng ca làm việc
            </h2>
            <button type="button" className="shm-close-btn" onClick={onClose} title="Đóng">
              <X size={18} />
            </button>
          </div>

          <div className="shm-body">
            {errorMsg && (
              <div className="shm-alert shm-alert--error" role="alert">
                <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="shm-form-row">
              <label htmlFor="emp-shm-actual-cash" className="shm-label">
                Tiền mặt cuối ca
              </label>
              <input
                id="emp-shm-actual-cash"
                type="text"
                inputMode="numeric"
                className="shm-line-input shm-line-input--money"
                value={formatMoney(actualCash)}
                onChange={(e) => setActualCash(parseMoneyInput(e.target.value))}
                onFocus={(e) => e.target.select()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleGoToHandover();
                  }
                }}
                disabled={isLoadingSummary}
                autoFocus
              />
            </div>
          </div>

          <div className="shm-footer shm-footer--end">
            <div className="shm-footer-actions">
              <button type="button" className="shm-btn shm-btn--secondary" onClick={onClose}>
                Bỏ qua
              </button>
              <button
                type="button"
                className="shm-btn shm-btn--primary"
                onClick={handleGoToHandover}
                disabled={isLoadingSummary}
              >
                {isLoadingSummary && <Loader2 size={15} className="animate-spin" />}
                <span>Đóng ca</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  let discrepancyClass = 'shm-final-value';
  if (discrepancy > 0) {
    discrepancyClass = 'shm-final-value shm-final-value--positive';
  } else if (discrepancy < 0) {
    discrepancyClass = 'shm-final-value shm-final-value--negative';
  }

  return (
    <div className="shm-backdrop" onClick={() => !isSubmitting && onClose()}>
      <div
        className="shm-dialog shm-dialog--handover"
        role="dialog"
        aria-modal="true"
        aria-labelledby="emp-close-shift-handover-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shm-header">
          <div>
            <div className="shm-title-row">
              <h2 id="emp-close-shift-handover-title" className="shm-title">
                Phiếu bàn giao ca: {summaryData?.shiftCode || '--'}
              </h2>
              <span className="shm-status-pill">Đang mở</span>
            </div>
            <div className="shm-meta-line">
              <span>
                Nhân viên: <strong>{cashierDisplayName}</strong>
              </span>
              <span className="shm-meta-dot">•</span>
              <span>
                Giờ mở ca: <strong>{formatDateTimeVn(summaryData?.openedAtUtc)}</strong>
              </span>
              <span className="shm-meta-dot">•</span>
              <span>
                Giờ đóng ca: <strong>{formatDateTimeVn(summaryData?.closedAtUtc)}</strong>
              </span>
              <span className="shm-meta-dot">•</span>
              <span>
                Chi nhánh: <strong>{branchLabel}</strong>
              </span>
              {summaryData?.tillName && (
                <>
                  <span className="shm-meta-dot">•</span>
                  <span>
                    Két quầy: <strong>{summaryData.tillName}</strong>
                  </span>
                </>
              )}
            </div>
          </div>

          <button
            type="button"
            className="shm-close-btn"
            onClick={onClose}
            disabled={isSubmitting}
            title="Đóng"
          >
            <X size={18} />
          </button>
        </div>

        <div className="shm-body shm-body--handover">
          {errorMsg && (
            <div className="shm-alert shm-alert--error" role="alert">
              <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>{errorMsg}</span>
            </div>
          )}

          {pendingCount > 0 && (
            <div className="shm-alert shm-alert--warning" role="alert">
              <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>
                Hiện có <strong>{pendingCount} phiếu chi</strong> đang chờ Chủ cửa hàng phê duyệt. Cần duyệt hoặc hủy trước khi chốt ca.
              </span>
            </div>
          )}

          <div className="shm-section-card">
            <div className="shm-section-head">
              <span className="shm-section-title">Tiền mặt đầu ca</span>
              <span className="shm-section-amount">{formatMoney(openingFloat)}</span>
            </div>
          </div>

          <div className="shm-section-card">
            <div className="shm-section-head">
              <span className="shm-section-title">Tiền mặt trong ca</span>
              <span className="shm-section-amount">{formatMoney(netCashInShift)}</span>
            </div>

            <div className="shm-summary-grid">
              <div className="shm-block-card">
                <div>
                  <div className="shm-block-header">
                    <span className="shm-block-title">Bán hàng</span>
                    <span className="shm-block-count">{summaryData?.totalOrdersCount ?? 0} hóa đơn</span>
                  </div>
                  <div className="shm-block-rows" style={{ marginTop: 8 }}>
                    <div className="shm-block-row">
                      <span>Tiền mặt</span>
                      <strong>{formatMoney(summaryData?.totalCashSales)}</strong>
                    </div>
                    <div className="shm-block-row">
                      <span>Chuyển khoản</span>
                      <strong>{formatMoney(summaryData?.totalBankRevenue)}</strong>
                    </div>
                  </div>
                </div>
                <div className="shm-block-total">
                  <span>Tổng</span>
                  <span>{formatMoney(summaryData?.totalSales)}</span>
                </div>
              </div>

              <div className="shm-block-card">
                <div>
                  <div className="shm-block-header">
                    <span className="shm-block-title">Phiếu thu</span>
                    <span className="shm-block-count">{summaryData?.cashInCount ?? 0} phiếu</span>
                  </div>
                  <div className="shm-block-rows" style={{ marginTop: 8 }}>
                    <div className="shm-block-row">
                      <span>Tiền mặt</span>
                      <strong>{formatMoney(summaryData?.totalCashIn)}</strong>
                    </div>
                  </div>
                </div>
                <div className="shm-block-total">
                  <span>Tổng</span>
                  <span>{formatMoney(summaryData?.totalCashIn)}</span>
                </div>
              </div>

              <div className="shm-block-card">
                <div>
                  <div className="shm-block-header">
                    <span className="shm-block-title">Phiếu chi</span>
                    <span className="shm-block-count">{summaryData?.cashOutCount ?? 0} phiếu</span>
                  </div>
                  <div className="shm-block-rows" style={{ marginTop: 8 }}>
                    <div className="shm-block-row">
                      <span>Tiền mặt</span>
                      <strong>{formatMoney(summaryData?.totalCashOut)}</strong>
                    </div>
                  </div>
                </div>
                <div className="shm-block-total">
                  <span>Tổng</span>
                  <span>{formatMoney(summaryData?.totalCashOut)}</span>
                </div>
              </div>

              <div className="shm-block-card">
                <div>
                  <div className="shm-block-header">
                    <span className="shm-block-title">Trả hàng</span>
                    <span className="shm-block-count">{summaryData?.returnOrdersCount ?? 0} phiếu</span>
                  </div>
                  <div className="shm-block-rows" style={{ marginTop: 8 }}>
                    <div className="shm-block-row">
                      <span>Tiền mặt</span>
                      <strong>{formatMoney(summaryData?.totalCashRefunds)}</strong>
                    </div>
                  </div>
                </div>
                <div className="shm-block-total">
                  <span>Tổng</span>
                  <span>{formatMoney(summaryData?.totalCashRefunds)}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="shm-section-card">
            <div className="shm-section-head">
              <span className="shm-section-title">Tiền mặt cuối ca</span>
              <span className="shm-section-amount">{formatMoney(expectedCash)}</span>
            </div>

            <div className="shm-final-grid">
              <div>
                <div className="shm-final-label">
                  <span>Tiền mặt bàn giao thực tế</span>
                  <button
                    type="button"
                    className="shm-edit-link"
                    onClick={() => setStep(1)}
                    disabled={isSubmitting}
                  >
                    Sửa
                  </button>
                </div>
                <div className="shm-final-value">{formatMoney(actualCash)}</div>
              </div>

              <div>
                <div className="shm-final-label">Số tiền chênh lệch</div>
                <div className={discrepancyClass}>
                  {discrepancy > 0 ? `+${formatMoney(discrepancy)}` : formatMoney(discrepancy)}
                </div>
              </div>

              <div>
                <label htmlFor="emp-shm-handover-notes" className="shm-final-label">
                  Ghi chú đóng ca {requiresDiscrepancyNote && <span style={{ color: '#dc2626' }}>*</span>}
                </label>
                {summaryData?.notes && (
                  <div
                    style={{
                      fontSize: '12px',
                      color: '#64748b',
                      marginBottom: '6px',
                      backgroundColor: '#f8fafc',
                      padding: '4px 8px',
                      borderRadius: '4px',
                      border: '1px solid #e2e8f0',
                    }}
                  >
                    Ghi chú đầu ca: {summaryData.notes}
                  </div>
                )}
                <input
                  id="emp-shm-handover-notes"
                  type="text"
                  className="shm-line-input"
                  placeholder={
                    requiresDiscrepancyNote
                      ? 'Bắt buộc nhập lý do chênh lệch cuối ca...'
                      : 'Nhập ghi chú đóng ca (nếu có)'
                  }
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  disabled={isSubmitting}
                  maxLength={500}
                />
              </div>
            </div>

            <div className="shm-allocation-grid">
              <div className="shm-allocation-field">
                <label htmlFor="emp-shm-retained-float" className="shm-final-label">
                  <span>Tiền để lại két (ca sau)</span>
                  <span className="shm-allocation-hint">Đầu ca: {formatMoney(openingFloat)}</span>
                </label>
                <input
                  id="emp-shm-retained-float"
                  type="text"
                  inputMode="numeric"
                  className="shm-line-input shm-line-input--money"
                  value={formatMoney(clampedRetainedFloat)}
                  onChange={(e) => handleRetainedFloatChange(e.target.value)}
                  onFocus={(e) => e.target.select()}
                  disabled={isSubmitting}
                />
              </div>

              <div className="shm-allocation-field">
                <label htmlFor="emp-shm-dropped-safe" className="shm-final-label">
                  <span>Tiền nộp két sắt</span>
                  <span className="shm-allocation-hint">Tự cân = Thực tế - Để lại két</span>
                </label>
                <input
                  id="emp-shm-dropped-safe"
                  type="text"
                  inputMode="numeric"
                  className="shm-line-input shm-line-input--money"
                  value={formatMoney(droppedToSafe)}
                  onChange={(e) => handleDroppedToSafeChange(e.target.value)}
                  onFocus={(e) => e.target.select()}
                  disabled={isSubmitting}
                />
              </div>
            </div>
          </div>
        </div>

        <div className="shm-footer shm-footer--end">
          <div className="shm-footer-actions">
            <button
              type="button"
              className="shm-btn shm-btn--secondary"
              onClick={onClose}
              disabled={isSubmitting}
            >
              Bỏ qua
            </button>
            <button
              type="button"
              className="shm-btn shm-btn--primary"
              onClick={() => void handleConfirmClose()}
              disabled={isSubmitting || pendingCount > 0}
            >
              {isSubmitting && <Loader2 size={15} className="animate-spin" />}
              <span>Đóng ca</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
