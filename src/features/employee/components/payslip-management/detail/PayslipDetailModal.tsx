/**
 * Modal xem chi tiết phiếu lương cá nhân (`PayslipDetailModal`):
 * Tự quản lý toàn bộ vòng đời dữ liệu (chi tiết phiếu lương, danh sách ca chấm công trong kỳ,
 * lịch sử giao dịch sổ quỹ), hiển thị 3 tab (Thanh toán, Chấm công chi tiết, Lịch sử thanh toán),
 * sub-modal diễn giải cách tính Lương chính và các nút thao tác In / Tạm ứng / Thanh toán.
 */
import React, { useState, useEffect } from 'react';
import { Printer, CreditCard, Loader2, AlertCircle, Banknote } from 'lucide-react';
import type { PayslipDetailedRecord } from '../../../types';
import {
  payslipApi,
  mapBackendDetailToDetailedRecord,
  extractErrorMessage,
  groupPayslipAllowanceItems,
} from '../../../api/payslipApi';
import { scheduleApi } from '../../../api/scheduleApi';
import type { ScheduleResponse } from '../../../api/scheduleApi';
import { cashbookService } from '../../../../cashbook/services/cashbookService';
import type { LedgerTransaction } from '../../../../cashbook/types/cashbook.types';
import { printPayslipForm } from '../printPayslipForm';
import '../../../css/components/PayslipDetailModal.css';

/**
 * Props đầu vào cho modal xem chi tiết phiếu lương cá nhân (`PayslipDetailModal`).
 */
export interface PayslipDetailModalProps {
  /** Cờ điều khiển trạng thái đóng/mở modal */
  isOpen: boolean;
  /** Callback đóng modal */
  onClose: () => void;
  /** ID phiếu lương cần tải chi tiết từ API (ưu tiên fetch bản mới nhất khi có) */
  payslipId?: string | null;
  /** Bản ghi phiếu lương ban đầu truyền từ bảng danh sách để hiển thị dự phòng */
  payslip?: PayslipDetailedRecord | null;
  /** Quyền quản lý bảng lương (quyết định gọi API lịch làm việc toàn chi nhánh hay cá nhân và hiện nút Tạm ứng) */
  canManage?: boolean;
  /** Callback mở modal tạm ứng lương cho phiếu lương đang xem */
  onAdvance?: (payslip: PayslipDetailedRecord) => void;
  /** Callback mở modal thanh toán lương cho phiếu lương đang xem */
  onPayNow: (payslip: PayslipDetailedRecord) => void;
}

/** Khóa định danh 3 tab nội dung trong modal chi tiết phiếu lương */
type PayslipDetailTab = 'payment' | 'attendance' | 'history';

/** Danh sách cấu hình 3 tab hiển thị ở thanh điều hướng đầu modal */
const TABS: Array<{ key: PayslipDetailTab; label: string }> = [
  { key: 'payment', label: 'Thanh toán' },
  { key: 'attendance', label: 'Chấm công chi tiết' },
  { key: 'history', label: 'Lịch sử thanh toán' },
];

/** Bảng ánh xạ mã trạng thái ca làm việc sang nhãn tiếng Việt và lớp CSS hiển thị */
const SCHEDULE_STATUS_MAP: Record<string, { label: string; statusClass: string }> = {
  Completed: { label: 'Hoàn thành', statusClass: 'pdm-status--completed' },
  CheckedIn: { label: 'Đang làm', statusClass: 'pdm-status--active' },
  InProgress: { label: 'Đang làm', statusClass: 'pdm-status--active' },
  Absent: { label: 'Vắng mặt', statusClass: 'pdm-status--absent' },
  LeaveApproved: { label: 'Nghỉ phép', statusClass: 'pdm-status--leave' },
  OnLeave: { label: 'Nghỉ phép', statusClass: 'pdm-status--leave' },
  Scheduled: { label: 'Đã xếp ca', statusClass: 'pdm-status--scheduled' },
};

/**
 * Định dạng số tiền làm tròn sang chuỗi có dấu phẩy phân tách hàng nghìn (vd: `12,500,000`).
 * @param num Số tiền cần định dạng (mặc định `0` nếu `undefined`).
 * @returns Chuỗi số đã định dạng theo locale `en-US`.
 */
function formatPayslipAmount(num?: number): string {
  return Math.round(num || 0).toLocaleString('en-US');
}

/**
 * Trích xuất chuỗi giờ:phút (`HH:mm`) từ giá trị thời gian ISO hoặc chuỗi giờ của ca làm việc.
 * @param t Chuỗi thời gian đầu vào (ISO datetime, datetime có khoảng trắng hoặc `HH:mm:ss`).
 * @returns Chuỗi `HH:mm`, hoặc `'—'` nếu không có dữ liệu.
 */
function fmtTime(t?: string | null): string {
  if (!t) return '—';
  if (t.includes('T')) return t.split('T')[1].substring(0, 5);
  if (t.includes(' ')) return t.split(' ')[1].substring(0, 5);
  return t.substring(0, 5);
}

/**
 * Phân tích chuỗi hệ số OT (`"150%"`, `"200%"`, `"1.5x"`) sang hệ số thập phân (vd: `1.5`, `2.0`).
 */
function parseOtMultiplier(raw?: string | null, fallback = 1.5): number {
  if (!raw) return fallback;
  const cleaned = raw.trim().replace(/%/g, '').replace(/x/gi, '').trim();
  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return parsed >= 10 ? Math.round((parsed / 100) * 100) / 100 : Math.round(parsed * 100) / 100;
}

/**
 * Kiểm tra chuỗi ngày `YYYY-MM-DD` có rơi vào Chủ nhật hay không.
 */
function isSundayDate(workDate?: string | null): boolean {
  if (!workDate) return false;
  const datePart = workDate.split('T')[0];
  const [y, m, d] = datePart.split('-').map(Number);
  if (!y || !m || !d) return false;
  return new Date(y, m - 1, d).getDay() === 0;
}

/**
 * Modal xem chi tiết phiếu lương cá nhân:
 * - Tải dữ liệu chi tiết phiếu lương, danh sách ca chấm công trong kỳ và lazy-load lịch sử chi trả từ Sổ quỹ.
 * - Cho phép chuyển đổi qua lại giữa 3 tab và mở sub-modal đối chiếu công thức tính Lương chính.
 * - Hỗ trợ in phiếu lương, tạo phiếu tạm ứng và thanh toán trực tiếp khi phiếu chưa tất toán.
 */
export const PayslipDetailModal: React.FC<PayslipDetailModalProps> = ({
  isOpen,
  onClose,
  payslipId,
  payslip: initialPayslip,
  canManage = true,
  onAdvance,
  onPayNow,
}) => {
  /** State lưu bản ghi chi tiết phiếu lương tải từ backend */
  const [detail, setDetail] = useState<PayslipDetailedRecord | null>(initialPayslip || null);
  /** Cờ đang tải dữ liệu chi tiết phiếu lương */
  const [isLoading, setIsLoading] = useState<boolean>(false);
  /** Thông báo lỗi khi tải chi tiết phiếu lương thất bại */
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  /** Tab hiện tại đang được chọn trong modal (`payment` | `attendance` | `history`) */
  const [activeTab, setActiveTab] = useState<PayslipDetailTab>('payment');

  /** Danh sách ca chấm công trong kỳ lương (dùng cho tab Chấm công chi tiết và sub-modal Lương chính) */
  const [schedules, setSchedules] = useState<ScheduleResponse[]>([]);
  /** Cờ đang tải danh sách ca chấm công */
  const [isLoadingSchedules, setIsLoadingSchedules] = useState<boolean>(false);
  /** Thông báo lỗi khi tải danh sách ca chấm công thất bại */
  const [scheduleError, setScheduleError] = useState<string | null>(null);

  /** Danh sách giao dịch phiếu chi thanh toán / tạm ứng gắn với phiếu lương từ Sổ quỹ */
  const [paymentHistory, setPaymentHistory] = useState<LedgerTransaction[]>([]);
  /** Cờ đang tải lịch sử giao dịch sổ quỹ */
  const [isLoadingHistory, setIsLoadingHistory] = useState<boolean>(false);
  /** Thông báo lỗi khi tải lịch sử thanh toán thất bại */
  const [historyError, setHistoryError] = useState<string | null>(null);

  /** Cờ điều khiển đóng/mở sub-modal diễn giải cách tính Lương chính */
  const [showBaseSalaryModal, setShowBaseSalaryModal] = useState<boolean>(false);
  /** Cờ điều khiển đóng/mở sub-modal diễn giải chi tiết Làm thêm (OT) */
  const [showOvertimeModal, setShowOvertimeModal] = useState<boolean>(false);
  /** Loại sub-modal chi tiết đang mở cho Phụ cấp / Thưởng / Phạt - Khấu trừ */
  const [detailBreakdownModal, setDetailBreakdownModal] = useState<
    'allowance' | 'bonus' | 'penalty' | null
  >(null);

  /**
   * Effect nạp chi tiết phiếu lương khi modal mở hoặc khi `payslipId` / `initialPayslip` thay đổi.
   * Tự động reset tab về `payment`, đóng sub-modal và dọn sạch cache lịch sử / chấm công cũ.
   */
  useEffect(() => {
    let isMounted = true;
    if (isOpen) {
      // Bước 1: Reset tab, đóng các sub-modal và dọn sạch cache lịch sử / chấm công cũ
      setActiveTab('payment');
      setShowBaseSalaryModal(false);
      setShowOvertimeModal(false);
      setDetailBreakdownModal(null);
      setSchedules([]);
      setScheduleError(null);
      setPaymentHistory([]);
      setHistoryError(null);
      // Bước 2: Ưu tiên tải chi tiết phiếu lương mới nhất từ API, hoặc dùng dữ liệu dự phòng từ props
      if (payslipId) {
        setIsLoading(true);
        setErrorMessage(null);
        payslipApi
          .getPayslipById(payslipId)
          .then((res) => {
            if (isMounted) {
              setDetail(mapBackendDetailToDetailedRecord(res));
            }
          })
          .catch((err) => {
            if (isMounted) {
              setErrorMessage(extractErrorMessage(err, 'Không thể tải chi tiết phiếu lương.'));
            }
          })
          .finally(() => {
            if (isMounted) {
              setIsLoading(false);
            }
          });
      } else if (initialPayslip) {
        setDetail(initialPayslip);
        setIsLoading(false);
        setErrorMessage(null);
      }
    } else {
      setDetail(null);
      setErrorMessage(null);
    }
    return () => {
      isMounted = false;
    };
  }, [isOpen, payslipId, initialPayslip]);

  /** Phiếu lương hiệu lực đang hiển thị (ưu tiên dữ liệu mới tải từ API, dự phòng `initialPayslip`) */
  const effectivePayslip = detail || initialPayslip || null;

  /**
   * Effect lazy-load lịch sử giao dịch thanh toán / tạm ứng từ Sổ quỹ (`cashbookService`)
   * khi người dùng chuyển sang tab `"history"`, lọc đúng các giao dịch thuộc phiếu lương hiện tại
   * và sắp xếp giảm dần theo thời gian tạo.
   */
  useEffect(() => {
    if (!isOpen || activeTab !== 'history' || !effectivePayslip?.id) {
      return;
    }

    let cancelled = false;
    setIsLoadingHistory(true);
    setHistoryError(null);

    // Bước 1: Truy vấn giao dịch Sổ quỹ theo chi nhánh và mã/ID phiếu lương
    cashbookService
      .getTransactions(
        {
          branchId: effectivePayslip.branchId || undefined,
          searchQuery: effectivePayslip.payslipCode || effectivePayslip.id,
        },
        1,
        50
      )
      .then((res) => {
        if (cancelled) return;
        // Bước 2: Lọc chính xác các giao dịch thuộc phiếu lương hiện tại và sắp xếp mới nhất trước
        const matched = (res.items || [])
          .filter(
            (tx) =>
              tx.sourceId === effectivePayslip.id ||
              (effectivePayslip.payslipCode && tx.referenceDocId === effectivePayslip.payslipCode)
          )
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        setPaymentHistory(matched);
      })
      .catch((err) => {
        if (!cancelled) {
          setHistoryError(extractErrorMessage(err, 'Không thể tải lịch sử thanh toán.'));
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoadingHistory(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    isOpen,
    activeTab,
    effectivePayslip?.id,
    effectivePayslip?.branchId,
    effectivePayslip?.payslipCode,
  ]);

  /**
   * Effect nạp danh sách ca chấm công trong toàn bộ tháng của kỳ lương hiện tại
   * (phục vụ cả tab "Chấm công chi tiết" lẫn tính số ngày/ca/giờ chấm công trong sub-modal Lương chính).
   */
  useEffect(() => {
    if (!isOpen || !effectivePayslip?.periodMonth) {
      return;
    }

    // Bước 1: Tính khoảng ngày đầu tháng đến cuối tháng từ periodMonth
    const [yStr, mStr] = effectivePayslip.periodMonth.split('-');
    const yearNum = Number(yStr);
    const monthNum = Number(mStr);
    if (!yearNum || !monthNum) return;

    const lastDay = new Date(yearNum, monthNum, 0).getDate();
    const mm = String(monthNum).padStart(2, '0');
    const fromDate = `${yearNum}-${mm}-01`;
    const toDate = `${yearNum}-${mm}-${String(lastDay).padStart(2, '0')}`;

    let cancelled = false;
    setIsLoadingSchedules(true);
    setScheduleError(null);

    // Bước 2: Gọi API lịch làm việc theo quyền quản lý hoặc cá nhân rồi sắp xếp tăng dần theo ngày
    const request = canManage
      ? scheduleApi.getRawSchedules({
          employeeId: effectivePayslip.employeeId,
          branchId: effectivePayslip.branchId,
          fromDate,
          toDate,
          pageSize: 200,
        })
      : scheduleApi.getRawMySchedules(fromDate, toDate);

    request
      .then((list) => {
        if (!cancelled) {
          const sorted = [...list].sort((a, b) => a.workDate.localeCompare(b.workDate));
          setSchedules(sorted);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setScheduleError(
            extractErrorMessage(err, 'Không thể tải dữ liệu chấm công chi tiết.')
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoadingSchedules(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    isOpen,
    effectivePayslip?.employeeId,
    effectivePayslip?.branchId,
    effectivePayslip?.periodMonth,
    canManage,
  ]);

  if (!isOpen) return null;

  /** Cờ xác định phiếu lương đã tất toán hay chưa */
  const isPaid = effectivePayslip?.status === 'PAID';

  /**
   * Render nội dung tab "Thanh toán": diễn giải thông tin nhân viên, kỳ làm việc bên trái
   * và 8 dòng công thức thu nhập / khấu trừ / thực nhận bên phải.
   */
  const renderBreakdownTab = (payslip: PayslipDetailedRecord) => {
    // Bước 1: Gom nhóm các khoản Phụ cấp / Thưởng / Phạt và tính tổng tương ứng
    const paid = payslip.status === 'PAID';
    const { allowanceItems, bonusItems, penaltyItems } = groupPayslipAllowanceItems(payslip);
    const totalAllowanceAmount =
      payslip.totalAllowance ??
      allowanceItems.reduce((sum, item) => sum + (item.amount || 0), 0);
    const totalBonusAmount =
      payslip.totalBonus ??
      bonusItems.reduce((sum, item) => sum + (item.amount || 0), 0);
    const totalPenaltyAmount =
      payslip.totalPenalty ??
      penaltyItems.reduce((sum, item) => sum + (item.amount || 0), 0);

    // Bước 2: Định dạng khoảng ngày kỳ làm việc và nhãn hiển thị loại lương chính
    const periodParts = (payslip.periodMonth || '').split('-');
    const periodYearNum = Number(periodParts[0]);
    const periodMonthNum = Number(periodParts[1]);
    const workPeriodRange =
      periodYearNum && periodMonthNum
        ? (() => {
            const lastDay = new Date(periodYearNum, periodMonthNum, 0).getDate();
            const mm = String(periodMonthNum).padStart(2, '0');
            return `01/${mm}/${periodYearNum} - ${String(lastDay).padStart(2, '0')}/${mm}/${periodYearNum}`;
          })()
        : '—';

    const statusText = paid ? 'Đã thanh toán' : 'Chưa thanh toán';
    const primarySalaryTypeLabel =
      payslip.salaryType === 'HOURLY'
        ? 'Theo giờ làm việc'
        : payslip.salaryType === 'SHIFT'
          ? 'Theo ca làm việc'
          : 'Theo ngày công chuẩn';

    return (
      <div className="pdm-breakdown-grid">
        {/* Cột trái: Thông tin nhân viên & kỳ lương */}
        <div className="pdm-breakdown-col">
          <div className="pdm-info-row">
            <span className="pdm-label">{payslip.employeeCode} :</span>
            <strong className="pdm-val-strong">{payslip.employeeName}</strong>
          </div>

          <div className="pdm-info-row">
            <span className="pdm-label">Chi nhánh :</span>
            <span className="pdm-val">{payslip.branchName || '—'}</span>
          </div>

          <div className="pdm-info-row">
            <span className="pdm-label">Loại lương chính :</span>
            <span className="pdm-val">{primarySalaryTypeLabel}</span>
          </div>

          <div className="pdm-info-row">
            <span className="pdm-label">Trạng thái :</span>
            <span className={paid ? 'pdm-pay-status--paid' : 'pdm-pay-status--unpaid'}>
              {statusText}
            </span>
          </div>

          <div className="pdm-info-row">
            <span className="pdm-label">Kỳ làm việc :</span>
            <span className="pdm-val">{workPeriodRange}</span>
          </div>

          <div className="pdm-info-row">
            <span className="pdm-label">
              {payslip.salaryType === 'HOURLY' ? 'Tổng giờ làm :' : 'Ngày công chuẩn :'}
            </span>
            <strong className="pdm-val-strong">
              {payslip.salaryType === 'HOURLY'
                ? `${payslip.totalWorkHours || 0} giờ`
                : payslip.standardDays}
            </strong>
          </div>

          <div className="pdm-info-row">
            <span className="pdm-label">Công thực tế :</span>
            <span className="pdm-val">
              {payslip.salaryType !== 'HOURLY' ? `${payslip.workedDays} công · ` : ''}
              {payslip.totalWorkHours || 0} giờ
              {payslip.salaryType === 'SHIFT' ? ` · ${payslip.totalShifts || 0} ca` : ''}
            </span>
          </div>

          <div className="pdm-info-row">
            <span className="pdm-label">Làm thêm (OT) :</span>
            <span className="pdm-val">{payslip.otHours} giờ</span>
          </div>

          <div className="pdm-info-row">
            <span className="pdm-label">Đi muộn :</span>
            <span className={(payslip.totalLateMinutes || 0) > 0 ? 'pdm-val--danger' : 'pdm-val--normal'}>
              {payslip.totalLateMinutes || 0} phút
            </span>
          </div>

          <div className="pdm-info-row">
            <span className="pdm-label">Về sớm :</span>
            <span className={(payslip.totalEarlyLeaveMinutes || 0) > 0 ? 'pdm-val--danger' : 'pdm-val--normal'}>
              {payslip.totalEarlyLeaveMinutes || 0} phút
            </span>
          </div>

          <div className="pdm-info-row">
            <span className="pdm-label">Nghỉ có lương :</span>
            <span className="pdm-val--normal">
              {payslip.paidLeaveDays || 0} ngày
            </span>
          </div>

          <div className="pdm-info-row">
            <span className="pdm-label">Nghỉ không lương :</span>
            <span className={(payslip.unpaidLeaveDays || 0) > 0 ? 'pdm-val--warning' : 'pdm-val--normal'}>
              {payslip.unpaidLeaveDays || 0} ngày
            </span>
          </div>

          {paid && (
            <div className="pdm-info-row">
              <span className="pdm-label">Phiếu chi :</span>
              <span className="pdm-val-voucher">
                {payslip.cashbookVoucherCode || 'PC-CHUA-TAO'} · {payslip.paidAt || '—'}
              </span>
            </div>
          )}
        </div>

        {/* Cột phải: Chi tiết thu nhập & khấu trừ */}
        <div className="pdm-breakdown-col">
          <div className="pdm-amount-row">
            <span className="pdm-label">Lương chính :</span>
            <button
              type="button"
              onClick={() => setShowBaseSalaryModal(true)}
              title="Xem chi tiết cách tính lương chính"
              className="pdm-base-salary-link"
            >
              {formatPayslipAmount(payslip.baseSalaryEarned)}
            </button>
          </div>

          <div className="pdm-amount-row">
            <span className="pdm-label">Làm thêm :</span>
            <button
              type="button"
              onClick={() => setShowOvertimeModal(true)}
              title="Xem chi tiết cách tính làm thêm (OT)"
              className="pdm-base-salary-link"
            >
              {formatPayslipAmount(payslip.overtimePay)}
            </button>
          </div>

          <div className="pdm-amount-row">
            <span className="pdm-label">Phụ cấp :</span>
            <button
              type="button"
              onClick={() => setDetailBreakdownModal('allowance')}
              title="Xem chi tiết các khoản phụ cấp"
              className="pdm-base-salary-link"
            >
              {formatPayslipAmount(totalAllowanceAmount)}
            </button>
          </div>

          <div className="pdm-amount-row">
            <span className="pdm-label">Thưởng :</span>
            <button
              type="button"
              onClick={() => setDetailBreakdownModal('bonus')}
              title="Xem chi tiết các khoản thưởng"
              className={`pdm-base-salary-link ${totalBonusAmount > 0 ? 'pdm-base-salary-link--bonus' : ''}`}
            >
              {formatPayslipAmount(totalBonusAmount)}
            </button>
          </div>

          <div className="pdm-amount-row pdm-amount-row--spaced pdm-amount-row--subtotal">
            <strong className="pdm-val-strong">Tổng thu nhập (I) :</strong>
            <strong className="pdm-val-strong">{formatPayslipAmount(payslip.totalEarnings)}</strong>
          </div>

          <div className="pdm-amount-row">
            <span className="pdm-label">Bảo hiểm bắt buộc :</span>
            <span className="pdm-amount-medium">
              {formatPayslipAmount(payslip.socialInsurance)}
            </span>
          </div>

          <div className="pdm-amount-row">
            <span className="pdm-label">Phạt / Khấu trừ :</span>
            <button
              type="button"
              onClick={() => setDetailBreakdownModal('penalty')}
              title="Xem chi tiết các khoản phạt / khấu trừ"
              className={`pdm-base-salary-link ${totalPenaltyAmount > 0 ? 'pdm-base-salary-link--penalty' : ''}`}
            >
              {formatPayslipAmount(totalPenaltyAmount)}
            </button>
          </div>

          <div>
            <div className="pdm-amount-row">
              <span className="pdm-label">Khấu trừ tạm ứng :</span>
              <span className="pdm-amount-accent">
                {formatPayslipAmount(payslip.advanceDeduction)}
              </span>
            </div>
            {payslip.remainingDebt !== undefined && payslip.remainingDebt > 0 && (
              <div className="pdm-debt-note">
                Dư nợ tạm ứng còn lại: {formatPayslipAmount(payslip.remainingDebt)}
              </div>
            )}
          </div>

          <div className="pdm-amount-row pdm-amount-row--spaced pdm-amount-row--subtotal">
            <strong className="pdm-val-strong">Tổng giảm trừ (II) :</strong>
            <strong className="pdm-val-strong">{formatPayslipAmount(payslip.totalDeductions)}</strong>
          </div>

          <div className="pdm-amount-row--top">
            <div>
              <div className="pdm-net-label">Lương thực nhận (III) :</div>
              <div className="pdm-net-formula">
                (III) = (I) - (II)
              </div>
            </div>
            <span className="pdm-net-value">
              {formatPayslipAmount(payslip.netSalary)}
            </span>
          </div>

          <div className="pdm-amount-row">
            <span className="pdm-label">Đã trả nhân viên :</span>
            <span className="pdm-amount-medium">
              {formatPayslipAmount(paid ? payslip.netSalary : 0)}
            </span>
          </div>

          <div className="pdm-amount-row">
            <strong className="pdm-val-strong">Còn cần trả :</strong>
            <strong className="pdm-val-strong">
              {formatPayslipAmount(paid ? 0 : payslip.netSalary)}
            </strong>
          </div>
        </div>
      </div>
    );
  };

  /**
   * Render nội dung tab "Chấm công chi tiết": hiển thị từng ca làm việc trong kỳ lương
   * gồm giờ vào/ra, giờ công thực tế, phút OT, phút đi muộn/về sớm và trạng thái.
   */
  const renderAttendanceTab = (periodMonth: string) => (
    <div className="pdm-tab-panel">
      {isLoadingSchedules ? (
        <div className="pdm-tab-loading">
          <Loader2 size={20} className="animate-spin" color="#0F766E" />
          <span>Đang tải dữ liệu chấm công...</span>
        </div>
      ) : scheduleError ? (
        <div className="pdm-tab-error">
          {scheduleError}
        </div>
      ) : schedules.length === 0 ? (
        <div className="pdm-tab-empty">
          Không có dữ liệu ca làm việc nào trong kỳ {periodMonth}.
        </div>
      ) : (
        <div className="pdm-att-table-wrap">
          <table className="pdm-data-table pdm-att-table">
            <thead>
              <tr>
                <th>Ngày</th>
                <th>Ca làm việc</th>
                <th>Vào / Ra</th>
                <th className="pdm-align-right">Giờ công</th>
                <th className="pdm-align-right">OT (phút)</th>
                <th className="pdm-align-right">Muộn / Sớm</th>
                <th>Trạng thái</th>
              </tr>
            </thead>
            <tbody>
              {schedules.map((s) => {
                const st = SCHEDULE_STATUS_MAP[s.status] || {
                  label: s.status,
                  statusClass: 'pdm-status--default',
                };
                return (
                  <tr key={s.id}>
                    <td className="pdm-att-cell-date">
                      {s.workDate.split('T')[0].split('-').reverse().join('/')}
                    </td>
                    <td className="pdm-att-cell-shift">
                      <div className="pdm-att-shift-name">{s.shiftName}</div>
                      <div className="pdm-att-shift-time">
                        {fmtTime(s.plannedStartTime)} - {fmtTime(s.plannedEndTime)}
                      </div>
                    </td>
                    <td className="pdm-att-cell-inout">
                      {fmtTime(s.checkInTime)} → {fmtTime(s.checkOutTime)}
                    </td>
                    <td className="pdm-att-cell-hours">
                      {s.actualWorkHours ?? 0}h
                    </td>
                    <td
                      className={`pdm-att-cell-ot ${s.overtimeMinutes > 0 ? 'pdm-att-cell-ot--positive' : ''}`}
                    >
                      {s.overtimeMinutes || 0}
                    </td>
                    <td
                      className={`pdm-att-cell-penalty ${s.lateMinutes > 0 || s.earlyLeaveMinutes > 0 ? 'pdm-att-cell-penalty--has' : ''}`}
                    >
                      {s.lateMinutes || 0}p / {s.earlyLeaveMinutes || 0}p
                    </td>
                    <td className={`pdm-att-cell-status ${st.statusClass}`}>
                      {st.label}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );

  /**
   * Render nội dung tab "Lịch sử thanh toán": liệt kê danh sách các phiếu chi
   * thanh toán lương và tạm ứng lương gắn với phiếu lương hiện tại từ Sổ quỹ.
   */
  const renderHistoryTab = () => (
    <div className="pdm-tab-panel">
      {isLoadingHistory ? (
        <div className="pdm-tab-loading">
          <Loader2 size={20} className="animate-spin" color="#0F766E" />
          <span>Đang tải lịch sử thanh toán...</span>
        </div>
      ) : historyError ? (
        <div className="pdm-tab-error">
          {historyError}
        </div>
      ) : paymentHistory.length === 0 ? (
        <div className="pdm-history-empty">
          Chưa có giao dịch thanh toán hoặc tạm ứng nào cho phiếu lương này.
        </div>
      ) : (
        <div className="pdm-history-table-wrap">
          <table className="pdm-data-table pdm-history-table">
            <thead>
              <tr>
                <th>Mã phiếu chi</th>
                <th>Thời gian</th>
                <th>Loại giao dịch</th>
                <th>Nguồn quỹ</th>
                <th className="pdm-align-right">Số tiền</th>
                <th>Ghi chú</th>
              </tr>
            </thead>
            <tbody>
              {paymentHistory.map((tx) => {
                const dt = tx.createdAt ? new Date(tx.createdAt) : null;
                const timeDisplay =
                  dt && !Number.isNaN(dt.getTime())
                    ? `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}/${dt.getFullYear()} ${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`
                    : '—';
                const isAdvance = tx.sourceType === 'SALARY_ADVANCE';
                return (
                  <tr key={tx.id}>
                    <td className="pdm-hist-cell-code">
                      {tx.transactionCode}
                    </td>
                    <td className="pdm-hist-cell-time">
                      {timeDisplay}
                    </td>
                    <td className="pdm-hist-cell-type">
                      <span
                        className={`pdm-hist-type-badge ${isAdvance ? 'pdm-hist-type-badge--advance' : ''}`}
                      >
                        {isAdvance ? 'Tạm ứng lương' : 'Thanh toán lương'}
                      </span>
                    </td>
                    <td className="pdm-hist-cell-account">
                      {tx.accountName || '—'}
                    </td>
                    <td className="pdm-hist-cell-amount">
                      {formatPayslipAmount(tx.amount)} đ
                    </td>
                    <td className="pdm-hist-cell-note">
                      {tx.description || '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );

  /**
   * Render sub-modal diễn giải chi tiết cách tính "Lương chính":
   * đơn giá theo ngày/ca/giờ, số lượng chấm công thực tế (loại trừ ca nghỉ/hủy),
   * số công tính lương (có cộng nghỉ phép hưởng lương) và thành tiền lương chính.
   */
  const renderBaseSalaryDialog = (payslip: PayslipDetailedRecord) => {
    // Bước 1: Xác định loại lương và đơn giá theo giờ / ca / ngày công chuẩn
    const isHourly = payslip.salaryType === 'HOURLY';
    const isShift = payslip.salaryType === 'SHIFT';
    const baseRate = payslip.baseRate || 0;
    const standardDays = payslip.standardDays || 26;
    const standardDayHours = payslip.standardDayHours || 8;
    const paidLeaveDays = payslip.paidLeaveDays || 0;

    const salaryTypeTitle = isHourly
      ? 'Theo giờ làm việc'
      : isShift
        ? 'Theo ca làm việc'
        : 'Theo ngày công chuẩn';

    // Đơn giá hiển thị trên cột 1: lương giờ/ca giữ nguyên BaseRate, lương tháng chia cho ngày công chuẩn
    const unitRate = isHourly
      ? baseRate
      : isShift
        ? baseRate
        : standardDays > 0
          ? Math.round(baseRate / standardDays)
          : 0;

    // Bước 2: Lọc danh sách ca có chấm công thực tế (loại trừ ca nghỉ phép và ca bị hủy)
    const attendedSchedules = schedules.filter((s) => {
      const isLeaveShift =
        s.status === 'Cancelled' ||
        s.approvalType === 'PAID_LEAVE' ||
        s.approvalType === 'UNPAID_LEAVE';
      if (isLeaveShift) return false;
      return s.status === 'Completed' || Boolean(s.checkInTime);
    });

    // Bước 3: Tính số lượng chấm công thực tế (cột 2) và số công tính lương có cộng nghỉ có lương (cột 3)
    const hasLoadedSchedules = schedules.length > 0;
    // Đếm số ngày duy nhất có đi làm thực tế (tránh 1 ngày làm 2 ca bị đếm thành 2 ngày)
    const attendedDaysCount = new Set(
      attendedSchedules.map((s) => (s.workDate || '').slice(0, 10)).filter(Boolean)
    ).size;
    // Cộng tổng giờ làm thực tế từ danh sách ca đã tải (làm tròn 2 chữ số thập phân)
    const attendedHoursSum =
      Math.round(attendedSchedules.reduce((sum, s) => sum + (s.actualWorkHours || 0), 0) * 100) /
      100;

    // Số lượng chấm công hiển thị ở cột 2 (ưu tiên tính từ schedules đã tải, fallback về số tổng từ phiếu lương)
    const attendanceQty = isHourly
      ? hasLoadedSchedules
        ? attendedHoursSum
        : payslip.totalWorkHours || 0
      : isShift
        ? hasLoadedSchedules
          ? attendedSchedules.length
          : payslip.totalShifts || 0
        : hasLoadedSchedules
          ? attendedDaysCount
          : payslip.workedDays || 0;

    // Công/giờ/ca nền từ phiếu lương + cộng thêm ngày nghỉ có lương (lương giờ quy đổi ra giờ * standardDayHours)
    const basePaidQty = isHourly
      ? payslip.totalWorkHours || 0
      : isShift
        ? payslip.totalShifts || 0
        : payslip.workedDays || 0;

    const paidQty = isHourly
      ? Math.round((basePaidQty + paidLeaveDays * standardDayHours) * 100) / 100
      : Math.round((basePaidQty + paidLeaveDays) * 100) / 100;

    const col1Label = isHourly ? 'Lương mỗi giờ' : isShift ? 'Lương mỗi ca' : 'Lương mỗi ngày';
    const col2Label = isHourly
      ? 'Số giờ chấm công'
      : isShift
        ? 'Số ca chấm công'
        : 'Số ngày chấm công';
    const col3Label = isHourly
      ? 'Số giờ tính lương'
      : isShift
        ? 'Số ca tính lương'
        : 'Số ngày tính lương';

    return (
      <div
        className="emp-modal-overlay pdm-base-overlay"
        onClick={(e) => {
          if (e.target === e.currentTarget) setShowBaseSalaryModal(false);
        }}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Chi tiết lương chính"
          className="pdm-base-dialog"
        >
          <div className="pdm-base-header">
            <div className="pdm-base-header-info">
              <h3 className="pdm-base-title">
                Lương chính
              </h3>
              <div className="pdm-base-meta">
                <span>Nhân viên: {payslip.employeeName}</span>
                <span className="pdm-base-sep">|</span>
                <span>Loại lương: {salaryTypeTitle}</span>
                {!isHourly && (
                  <>
                    <span className="pdm-base-sep">|</span>
                    <span>Ngày công chuẩn: {standardDays}</span>
                  </>
                )}
              </div>
            </div>
            <button
              type="button"
              className="emp-modal-close-btn"
              onClick={() => setShowBaseSalaryModal(false)}
              aria-label="Đóng chi tiết lương chính"
            >
              &times;
            </button>
          </div>

          <div className="pdm-base-body">
            <div className="pdm-base-rate-info">
              Mức lương: <span>{formatPayslipAmount(baseRate)}</span>
            </div>

            <table className="pdm-base-table">
              <thead>
                <tr>
                  <th>{col1Label}</th>
                  <th>{col2Label}</th>
                  <th>{col3Label}</th>
                  <th>Thành tiền</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="pdm-base-cell">
                    {formatPayslipAmount(unitRate)}
                  </td>
                  <td className="pdm-base-cell">
                    {attendanceQty}
                  </td>
                  <td className="pdm-base-cell-paid">
                    <span className="pdm-base-paid-pill">
                      {paidQty}
                    </span>
                  </td>
                  <td className="pdm-base-cell-earned">
                    {formatPayslipAmount(payslip.baseSalaryEarned)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="pdm-base-footer">
            <button
              type="button"
              className="emp-btn emp-btn-secondary pdm-base-close-btn"
              onClick={() => setShowBaseSalaryModal(false)}
            >
              Bỏ qua
            </button>
          </div>
        </div>
      </div>
    );
  };

  /**
   * Render sub-modal diễn giải chi tiết từng ca Làm thêm (OT) đã duyệt:
   * ngày, ca làm việc, số giờ OT hợp lệ (trần 12h/ca), đơn giá giờ, hệ số ngày thường/Chủ nhật và thành tiền.
   */
  const renderOvertimeDialog = (payslip: PayslipDetailedRecord) => {
    // Bước 1: Chuẩn bị hệ số OT ngày thường / Chủ nhật và hàm tính đơn giá giờ theo hình thức lương
    const isHourly = payslip.salaryType === 'HOURLY';
    const isShift = payslip.salaryType === 'SHIFT';
    const baseRate = payslip.baseRate || 0;
    const standardDays = payslip.standardDays || 26;
    const standardDayHours = payslip.standardDayHours || 8;
    const weekdayMultiplier = parseOtMultiplier(payslip.otWeekday, 1.5);
    const sundayMultiplier = parseOtMultiplier(payslip.otSunday, 2.0);
    const weekdayLabel = `${Math.round(weekdayMultiplier * 100)}%`;
    const sundayLabel = `${Math.round(sundayMultiplier * 100)}%`;

    const salaryTypeTitle = isHourly
      ? 'Theo giờ làm việc'
      : isShift
        ? 'Theo ca làm việc'
        : 'Theo ngày công chuẩn';

    /** Tính đơn giá giờ làm việc tương ứng với từng hình thức lương (Giờ / Ca / Tháng). */
    const getHourlyRate = (shiftDurationHours?: number): number => {
      if (isHourly) return baseRate;
      if (isShift) {
        const effectiveHours =
          shiftDurationHours && shiftDurationHours > 0 ? shiftDurationHours : standardDayHours;
        return effectiveHours > 0 ? Math.round((baseRate / effectiveHours) * 100) / 100 : 0;
      }
      const totalStandardHours = standardDays * standardDayHours;
      return totalStandardHours > 0 ? Math.round((baseRate / totalStandardHours) * 100) / 100 : 0;
    };

    // Bước 2: Lọc các ca hoàn thành có OT đã duyệt, áp trần tối đa 12h/ca và tính thành tiền từng ca
    const otRows = schedules
      .filter((s) => {
        // Chỉ lấy ca đã Completed, không phải nghỉ phép, có overtimeMinutes > 0 và đã Approved
        const isLeave =
          s.approvalType === 'PAID_LEAVE' ||
          s.approvalType === 'UNPAID_LEAVE';
        return (
          s.status === 'Completed' &&
          !isLeave &&
          (s.overtimeMinutes || 0) > 0 &&
          s.approvalStatus === 'Approved'
        );
      })
      .map((s) => {
        // Quy đổi số phút OT ra giờ (2 chữ số thập phân)
        const rawOtHours = Math.round(((s.overtimeMinutes || 0) / 60) * 100) / 100;
        const durationHours = s.durationHours || 0;
        const actualHours = s.actualWorkHours || 0;
        // Tách giờ làm trong khung ca (inShiftHours) để không tính đè OT khi actualWorkHours đã gộp sẵn OT
        const actualIncludesOt =
          durationHours > 0 &&
          actualHours > durationHours &&
          Math.abs(actualHours - (durationHours + rawOtHours)) < 0.05;
        const inShiftHours = actualIncludesOt ? durationHours : actualHours;
        // Áp trần tối đa 12h/ca (tương đồng với Backend PayslipService)
        const maxAllowedOt = Math.max(0, 12 - inShiftHours);
        const shiftOtHours = Math.min(maxAllowedOt, rawOtHours);
        // Tính đơn giá/giờ, chọn hệ số ngày thường hay Chủ nhật và tính thành tiền của ca OT
        const hourlyRate = getHourlyRate(durationHours);
        const sunday = isSundayDate(s.workDate);
        const multiplier = sunday ? sundayMultiplier : weekdayMultiplier;
        const amount = Math.round(shiftOtHours * hourlyRate * multiplier);

        return {
          id: s.id,
          dateDisplay: (s.workDate || '').split('T')[0].split('-').reverse().join('/'),
          shiftName: s.shiftName || 'Ca làm việc',
          otHours: shiftOtHours,
          hourlyRate,
          multiplierLabel: sunday ? `CN (${sundayLabel})` : `Thường (${weekdayLabel})`,
          amount,
        };
      });

    const hasOvertime = otRows.length > 0 || (payslip.otHours || 0) > 0 || (payslip.overtimePay || 0) > 0;

    return (
      <div
        className="emp-modal-overlay pdm-base-overlay"
        onClick={(e) => {
          if (e.target === e.currentTarget) setShowOvertimeModal(false);
        }}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Chi tiết làm thêm"
          className="pdm-base-dialog"
        >
          <div className="pdm-base-header">
            <div className="pdm-base-header-info">
              <h3 className="pdm-base-title">Làm thêm (OT)</h3>
              <div className="pdm-base-meta">
                <span>Nhân viên: {payslip.employeeName}</span>
                <span className="pdm-base-sep">|</span>
                <span>Loại lương: {salaryTypeTitle}</span>
                <span className="pdm-base-sep">|</span>
                <span>
                  Hệ số: Thường {weekdayLabel} · CN {sundayLabel}
                </span>
              </div>
            </div>
            <button
              type="button"
              className="emp-modal-close-btn"
              onClick={() => setShowOvertimeModal(false)}
              aria-label="Đóng chi tiết làm thêm"
            >
              &times;
            </button>
          </div>

          <div className="pdm-base-body">
            {!hasOvertime ? (
              <div className="pdm-itemized-empty">
                Không có giờ làm thêm (OT) nào được duyệt trong kỳ lương này.
              </div>
            ) : (
              <table className="pdm-base-table pdm-itemized-table">
                <thead>
                  <tr>
                    <th>Ngày</th>
                    <th>Ca làm việc</th>
                    <th>Giờ OT</th>
                    <th>Đơn giá/giờ</th>
                    <th>Hệ số</th>
                    <th>Thành tiền</th>
                  </tr>
                </thead>
                <tbody>
                  {otRows.length > 0 ? (
                    otRows.map((row) => (
                      <tr key={row.id}>
                        <td className="pdm-base-cell">{row.dateDisplay}</td>
                        <td className="pdm-base-cell">{row.shiftName}</td>
                        <td className="pdm-base-cell">{row.otHours}h</td>
                        <td className="pdm-base-cell">{formatPayslipAmount(row.hourlyRate)}</td>
                        <td className="pdm-base-cell">{row.multiplierLabel}</td>
                        <td className="pdm-base-cell-earned">{formatPayslipAmount(row.amount)}</td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td className="pdm-base-cell" colSpan={2}>
                        Tổng OT trong kỳ {payslip.periodMonth}
                      </td>
                      <td className="pdm-base-cell">{payslip.otHours || 0}h</td>
                      <td className="pdm-base-cell">{formatPayslipAmount(getHourlyRate())}</td>
                      <td className="pdm-base-cell">{weekdayLabel}</td>
                      <td className="pdm-base-cell-earned">
                        {formatPayslipAmount(payslip.overtimePay)}
                      </td>
                    </tr>
                  )}
                  <tr className="pdm-itemized-total-row">
                    <td className="pdm-base-cell pdm-itemized-col-name" colSpan={2}>
                      Tổng cộng
                    </td>
                    <td className="pdm-base-cell">{payslip.otHours || 0}h</td>
                    <td className="pdm-base-cell" colSpan={2} />
                    <td className="pdm-base-cell-earned">
                      {formatPayslipAmount(payslip.overtimePay)}
                    </td>
                  </tr>
                </tbody>
              </table>
            )}
          </div>

          <div className="pdm-base-footer">
            <button
              type="button"
              className="emp-btn emp-btn-secondary pdm-base-close-btn"
              onClick={() => setShowOvertimeModal(false)}
            >
              Bỏ qua
            </button>
          </div>
        </div>
      </div>
    );
  };

  /**
   * Render sub-modal chi tiết từng khoản Phụ cấp / Thưởng / Phạt - Khấu trừ
   * khi người dùng click vào tổng số tiền tương ứng trên phiếu lương.
   */
  const renderItemizedBreakdownDialog = (
    payslip: PayslipDetailedRecord,
    kind: 'allowance' | 'bonus' | 'penalty'
  ) => {
    // Bước 1: Tách mảng allowancesDetailJson thành 3 nhóm (Phụ cấp / Thưởng / Phạt) và lấy tổng tương ứng từ phiếu lương
    const { allowanceItems, bonusItems, penaltyItems } = groupPayslipAllowanceItems(payslip);
    const totalAllowance =
      payslip.totalAllowance ?? allowanceItems.reduce((sum, item) => sum + (item.amount || 0), 0);
    const totalBonus =
      payslip.totalBonus ?? bonusItems.reduce((sum, item) => sum + (item.amount || 0), 0);
    const totalPenalty =
      payslip.totalPenalty ?? penaltyItems.reduce((sum, item) => sum + (item.amount || 0), 0);

    // Bước 2: Chọn cấu hình tiêu đề, thông báo rỗng, danh sách dòng và class màu theo loại khoản mục người dùng vừa click
    const config =
      kind === 'bonus'
        ? {
            title: 'Thưởng',
            ariaLabel: 'Chi tiết thưởng',
            closeAriaLabel: 'Đóng chi tiết thưởng',
            emptyText: 'Không có khoản thưởng nào trong kỳ lương này.',
            items: bonusItems,
            total: totalBonus,
            amountClass: 'pdm-itemized-amount--bonus',
          }
        : kind === 'penalty'
          ? {
              title: 'Phạt / Khấu trừ',
              ariaLabel: 'Chi tiết phạt / khấu trừ',
              closeAriaLabel: 'Đóng chi tiết phạt / khấu trừ',
              emptyText: 'Không có khoản phạt / khấu trừ nào trong kỳ lương này.',
              items: penaltyItems,
              total: totalPenalty,
              amountClass: 'pdm-itemized-amount--penalty',
            }
          : {
              title: 'Phụ cấp',
              ariaLabel: 'Chi tiết phụ cấp',
              closeAriaLabel: 'Đóng chi tiết phụ cấp',
              emptyText: 'Không có khoản phụ cấp nào trong kỳ lương này.',
              items: allowanceItems,
              total: totalAllowance,
              amountClass: 'pdm-base-cell-earned',
            };

    return (
      <div
        className="emp-modal-overlay pdm-base-overlay"
        onClick={(e) => {
          if (e.target === e.currentTarget) setDetailBreakdownModal(null);
        }}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label={config.ariaLabel}
          className="pdm-base-dialog"
        >
          <div className="pdm-base-header">
            <div className="pdm-base-header-info">
              <h3 className="pdm-base-title">{config.title}</h3>
              <div className="pdm-base-meta">
                <span>Nhân viên: {payslip.employeeName}</span>
                <span className="pdm-base-sep">|</span>
                <span>Kỳ lương: {payslip.periodMonth}</span>
              </div>
            </div>
            <button
              type="button"
              className="emp-modal-close-btn"
              onClick={() => setDetailBreakdownModal(null)}
              aria-label={config.closeAriaLabel}
            >
              &times;
            </button>
          </div>

          <div className="pdm-base-body">
            {config.items.length === 0 ? (
              <div className="pdm-itemized-empty">{config.emptyText}</div>
            ) : (
              <table className="pdm-base-table pdm-itemized-table">
                <thead>
                  <tr>
                    <th className="pdm-itemized-col-index">STT</th>
                    <th className="pdm-itemized-col-name">Khoản mục</th>
                    <th>Thành tiền</th>
                  </tr>
                </thead>
                <tbody>
                  {config.items.map((item, idx) => (
                    <tr key={`${kind}-${idx}`}>
                      <td className="pdm-base-cell pdm-itemized-col-index">{idx + 1}</td>
                      <td className="pdm-base-cell pdm-itemized-col-name">{item.name}</td>
                      <td className={`pdm-base-cell-earned ${config.amountClass}`}>
                        {formatPayslipAmount(item.amount)}
                      </td>
                    </tr>
                  ))}
                  <tr className="pdm-itemized-total-row">
                    <td className="pdm-base-cell pdm-itemized-col-name" colSpan={2}>
                      Tổng cộng
                    </td>
                    <td className={`pdm-base-cell-earned ${config.amountClass}`}>
                      {formatPayslipAmount(config.total)}
                    </td>
                  </tr>
                </tbody>
              </table>
            )}
          </div>

          <div className="pdm-base-footer">
            <button
              type="button"
              className="emp-btn emp-btn-secondary pdm-base-close-btn"
              onClick={() => setDetailBreakdownModal(null)}
            >
              Bỏ qua
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="emp-modal-overlay">
      <div className="emp-modal-card pdm-modal-card">
        {/* Header: Tiêu đề mã phiếu lương và nút đóng modal */}
        <div className="emp-modal-header pdm-modal-header">
          <div className="pdm-header-title-wrap">
            <h3 className="pdm-modal-title">
              Phiếu lương cá nhân{' '}
              {effectivePayslip
                ? effectivePayslip.payslipCode || `#${effectivePayslip.id.substring(0, 8)}`
                : ''}
            </h3>
          </div>
          <button type="button" className="emp-modal-close-btn" onClick={onClose}>
            &times;
          </button>
        </div>

        {/* Thanh điều hướng 3 tab: Thanh toán / Chấm công chi tiết / Lịch sử thanh toán */}
        <div className="pdm-tabs-bar">
          {TABS.map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`pdm-tab-btn ${isActive ? 'pdm-tab-btn--active' : ''}`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Phần thân modal: trạng thái tải / lỗi / nội dung theo tab đang chọn */}
        <div className="emp-modal-body pdm-modal-body">
          {isLoading ? (
            <div className="pdm-modal-loading">
              <Loader2 size={32} className="animate-spin" color="#0F766E" />
              <span className="pdm-loading-text">Đang tải...</span>
            </div>
          ) : errorMessage ? (
            <div className="pdm-modal-error">
              <AlertCircle size={17} color="#DC2626" />
              <span>{errorMessage}</span>
            </div>
          ) : !effectivePayslip ? null : activeTab === 'history' ? (
            renderHistoryTab()
          ) : activeTab === 'attendance' ? (
            renderAttendanceTab(effectivePayslip.periodMonth)
          ) : (
            renderBreakdownTab(effectivePayslip)
          )}
        </div>

        {/* Footer: các nút thao tác In phiếu lương, Tạm ứng, Thanh toán và Đóng */}
        <div className="emp-modal-footer pdm-modal-footer">
          <button
            type="button"
            className="emp-btn emp-btn-secondary pdm-footer-btn"
            onClick={() => effectivePayslip && printPayslipForm(effectivePayslip)}
            disabled={!effectivePayslip || isLoading}
          >
            <Printer size={15} />
            <span>In</span>
          </button>

          {!isPaid && effectivePayslip && canManage && onAdvance && (
            <button
              type="button"
              className="emp-btn emp-btn-secondary pdm-footer-btn-advance"
              onClick={() => onAdvance(effectivePayslip)}
            >
              <Banknote size={15} />
              <span>Tạm ứng</span>
            </button>
          )}

          {!isPaid && effectivePayslip && canManage && (
            <button
              type="button"
              className="emp-btn emp-btn-primary pdm-footer-btn-pay"
              onClick={() => onPayNow(effectivePayslip)}
            >
              <CreditCard size={15} />
              <span>Thanh toán</span>
            </button>
          )}

          <button
            type="button"
            className="emp-btn emp-btn-secondary pdm-footer-btn-close"
            onClick={onClose}
          >
            Đóng
          </button>
        </div>
      </div>

      {/* Sub-modal chi tiết Lương chính */}
      {showBaseSalaryModal && effectivePayslip && renderBaseSalaryDialog(effectivePayslip)}

      {/* Sub-modal chi tiết Làm thêm (OT) */}
      {showOvertimeModal && effectivePayslip && renderOvertimeDialog(effectivePayslip)}

      {/* Sub-modal chi tiết Phụ cấp / Thưởng / Phạt - Khấu trừ */}
      {detailBreakdownModal &&
        effectivePayslip &&
        renderItemizedBreakdownDialog(effectivePayslip, detailBreakdownModal)}
    </div>
  );
};
