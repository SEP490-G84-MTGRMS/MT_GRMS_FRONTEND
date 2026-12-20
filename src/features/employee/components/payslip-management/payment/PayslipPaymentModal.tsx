/**
 * Modal thanh toán phiếu lương và tạm ứng lương (`PayslipPaymentModal`):
 * Tự quản lý state form chi trả, nạp tài khoản nguồn quỹ & thông tin ngân hàng nhân viên,
 * hiển thị mã VietQR Napas 247 (`EmployeeVietQrCard`),
 * validate số tiền và bật `ConfirmModal` cảnh báo khóa kỳ lương trước khi thực thi API.
 */
import React, { useState, useEffect, useMemo } from 'react';
import { Loader2, AlertCircle } from 'lucide-react';
import type { PayslipDetailedRecord } from '../../../types';
import { payslipApi, extractErrorMessage } from '../../../api/payslipApi';
import { employeeApi } from '../../../api/employeeApi';
import { cashbookService } from '../../../../cashbook/services/cashbookService';
import type { CashAccount } from '../../../../cashbook/types/cashbook.types';
import { VIETNAM_BANKS } from '../../../../supplier/lib/vietQrHelper';
import { ConfirmModal } from '../../../../../components/common';
import { EmployeeVietQrCard } from '../EmployeeVietQrCard';
import {
  formatPaymentAmount,
  formatVietQrDescription,
  getLocalDateTimeInputValue,
  isBankMatchedInVietnamBanks,
  validatePayslipPayment,
} from './payslipPaymentValidators';
import '../../../css/components/PayslipPaymentModal.css';

/**
 * Thông tin tài khoản ngân hàng nhận lương của nhân viên dùng để sinh mã VietQR Napas 247.
 */
interface EmployeeBankInfoState {
  /** Tên hoặc mã ngân hàng */
  bankName?: string;
  /** Số tài khoản ngân hàng */
  bankAccountNumber?: string;
  /** Tên chủ tài khoản */
  bankAccountName?: string;
}

/**
 * Props đầu vào cho modal thanh toán / tạm ứng phiếu lương (`PayslipPaymentModal`).
 */
export interface PayslipPaymentModalProps {
  /** Cờ điều khiển trạng thái đóng/mở modal */
  isOpen: boolean;
  /** Callback đóng modal */
  onClose: () => void;
  /** Chế độ hoạt động: `'pay'` (thanh toán lương) hoặc `'advance'` (tạm ứng lương) */
  mode?: 'pay' | 'advance';
  /** Phiếu lương mục tiêu khi thanh toán hoặc tạm ứng */
  payslip?: PayslipDetailedRecord | null;
  /** Callback báo về trang cha sau khi tạo phiếu chi thành công */
  onPaymentSuccess?: (mode: 'pay' | 'advance') => void;
  /** Callback tùy chọn thông báo kết quả thanh toán đơn lẻ */
  onConfirmPayment?: (payslipId: string, paymentMethod: 'VIETQR' | 'CASH', notes?: string) => void;
}

/**
 * Modal chi trả / tạm ứng lương tích hợp đầy đủ logic gọi API Sổ quỹ, thông tin ngân hàng nhân viên,
 * hiển thị QR chuyển khoản Napas 247 và xác nhận khóa kỳ lương khi tất toán.
 */
export const PayslipPaymentModal: React.FC<PayslipPaymentModalProps> = ({
  isOpen,
  onClose,
  mode = 'pay',
  payslip,
  onPaymentSuccess,
  onConfirmPayment,
}) => {
  /** Cờ nhận diện đang ở chế độ tạm ứng lương */
  const isAdvanceMode = mode === 'advance';

  /** Phương thức thanh toán đang chọn (`VIETQR` | `CASH`) */
  const [method, setMethod] = useState<'VIETQR' | 'CASH'>(isAdvanceMode ? 'CASH' : 'VIETQR');
  /** Thời gian lập phiếu chi theo định dạng input `datetime-local` */
  const [paymentTime, setPaymentTime] = useState<string>(getLocalDateTimeInputValue);
  /** Chuỗi số tiền chi có định dạng dấu phẩy hàng nghìn người dùng đang nhập */
  const [amountInput, setAmountInput] = useState<string>('');
  /** Ghi chú đính kèm phiếu chi sổ quỹ (tối đa 500 ký tự) */
  const [notes, setNotes] = useState<string>('');
  /** Cờ đang gửi yêu cầu thanh toán / tạm ứng lên backend */
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  /** Thông báo lỗi validate hoặc lỗi trả về từ API */
  const [submitError, setSubmitError] = useState<string | null>(null);

  /** Danh sách tài khoản nguồn quỹ (tiền mặt / ngân hàng) đang hoạt động từ Sổ quỹ */
  const [accounts, setAccounts] = useState<CashAccount[]>([]);
  /** Cờ đang tải danh sách tài khoản nguồn quỹ */
  const [isLoadingAccounts, setIsLoadingAccounts] = useState<boolean>(false);
  /** ID tài khoản nguồn quỹ hiện đang chọn */
  const [selectedAccountId, setSelectedAccountId] = useState<string>('');

  /** Thông tin ngân hàng nhận chuyển khoản của nhân viên (gộp từ hồ sơ nhân viên & chi tiết phiếu lương) */
  const [bankInfo, setBankInfo] = useState<EmployeeBankInfoState | null>(null);
  /** Cờ đang tải thông tin tài khoản ngân hàng nhân viên */
  const [isLoadingBankInfo, setIsLoadingBankInfo] = useState<boolean>(false);
  /** Mã ngân hàng Napas 247 do người dùng chọn thủ công khi tên ngân hàng trong hồ sơ không tự khớp */
  const [manualBankCode, setManualBankCode] = useState<string>('');
  /** Cờ bật/tắt `ConfirmModal` cảnh báo khóa kỳ lương trước khi thanh toán chính thức */
  const [showPayConfirmModal, setShowPayConfirmModal] = useState<boolean>(false);

  const targetBranchId = payslip?.branchId;
  const currentPayable = payslip?.netSalary || 0;

  // Effect khởi tạo lại form chi trả, nạp danh sách tài khoản sổ quỹ và thông tin ngân hàng nhân viên mỗi khi mở modal
  useEffect(() => {
    if (!isOpen) return;
    // Bước 1: Reset state form về giá trị mặc định theo chế độ thanh toán hay tạm ứng
    setMethod(mode === 'advance' ? 'CASH' : 'VIETQR');
    setPaymentTime(getLocalDateTimeInputValue());
    setAmountInput(currentPayable > 0 ? Math.round(currentPayable).toLocaleString('en-US') : '');
    setNotes('');
    setSubmitError(null);
    setSelectedAccountId('');
    setManualBankCode('');
    setShowPayConfirmModal(false);

    // Bước 2: Tải danh sách tài khoản nguồn quỹ đang hoạt động của chi nhánh
    let cancelled = false;
    setIsLoadingAccounts(true);
    cashbookService
      .getCashAccounts(targetBranchId)
      .then((list) => {
        if (!cancelled) {
          setAccounts(list.filter((acc) => acc.isActive));
        }
      })
      .catch(() => {
        if (!cancelled) {
          setAccounts([]);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoadingAccounts(false);
        }
      });

    // Bước 3: Tải song song hồ sơ nhân viên và chi tiết phiếu lương để bổ sung đầy đủ thông tin tài khoản VietQR
    if (payslip?.id) {
      setBankInfo({
        bankName: payslip.bankName,
        bankAccountNumber: payslip.bankAccountNumber,
        bankAccountName: payslip.bankAccountName,
      });
      setIsLoadingBankInfo(true);

      Promise.allSettled([
        payslip.employeeId ? employeeApi.getEmployeeById(payslip.employeeId) : Promise.resolve(null),
        payslipApi.getPayslipById(payslip.id),
      ])
        .then(([empResult, detailResult]) => {
          if (cancelled) return;
          const emp = empResult.status === 'fulfilled' ? empResult.value : null;
          const detail = detailResult.status === 'fulfilled' ? detailResult.value : null;
          setBankInfo({
            bankName: emp?.bankName || detail?.bankName || payslip.bankName || undefined,
            bankAccountNumber:
              emp?.bankAccountNumber ||
              detail?.bankAccountNumber ||
              payslip.bankAccountNumber ||
              undefined,
            bankAccountName:
              emp?.bankAccountHolder ||
              detail?.bankAccountHolder ||
              payslip.bankAccountName ||
              undefined,
          });
        })
        .finally(() => {
          if (!cancelled) {
            setIsLoadingBankInfo(false);
          }
        });
    } else {
      setBankInfo(null);
      setIsLoadingBankInfo(false);
    }

    return () => {
      cancelled = true;
    };
  }, [
    isOpen,
    mode,
    targetBranchId,
    currentPayable,
    payslip?.id,
    payslip?.employeeId,
    payslip?.bankName,
    payslip?.bankAccountNumber,
    payslip?.bankAccountName,
  ]);

  /**
   * Lọc danh sách tài khoản nguồn quỹ khớp với phương thức thanh toán:
   * - `VIETQR`: chỉ lấy tài khoản loại `BANK`.
   * - `CASH`: chỉ lấy tài khoản loại `CASH`, ưu tiên đưa két sắt (`isSafeDeposit`) lên đầu.
   */
  const filteredAccounts = useMemo(() => {
    if (method === 'VIETQR') {
      return accounts.filter((acc) => acc.accountType === 'BANK');
    }
    return accounts
      .filter((acc) => acc.accountType === 'CASH')
      .sort((a, b) => Number(Boolean(b.isSafeDeposit)) - Number(Boolean(a.isSafeDeposit)));
  }, [accounts, method]);

  /**
   * Effect tự động chọn tài khoản nguồn quỹ đầu tiên phù hợp khi danh sách `filteredAccounts`
   * thay đổi hoặc khi tài khoản đang chọn không còn nằm trong danh sách hợp lệ.
   */
  useEffect(() => {
    if (filteredAccounts.length === 0) {
      setSelectedAccountId('');
      return;
    }
    if (!filteredAccounts.some((acc) => acc.id === selectedAccountId)) {
      setSelectedAccountId(filteredAccounts[0].id);
    }
  }, [filteredAccounts, selectedAccountId]);

  /** Giá trị số nguyên bóc tách từ ô nhập số tiền chi */
  const parsedAmount = Number(amountInput.replace(/[^\d]/g, '')) || 0;
  /** Tổng số tiền thực chi của phiếu chi hiện tại */
  const totalAmount = parsedAmount;
  /** Số tiền còn lại sau khi chi (không âm) */
  const remainingAfter = Math.max(0, currentPayable - totalAmount);
  /** Đối tượng tài khoản nguồn quỹ đang chọn (dùng kiểm tra cảnh báo thiếu số dư) */
  const selectedAccount = filteredAccounts.find((acc) => acc.id === selectedAccountId) || null;

  /**
   * Thực thi gọi API thanh toán tương ứng theo chế độ hiện tại:
   * - `advance`: tạo phiếu chi tạm ứng lương (`advanceSalary`).
   * - `pay`: thanh toán 1 phiếu theo VietQR hoặc Tiền mặt (`payPayslip`).
   */
  const executePayment = async () => {
    if (!payslip) return;
    // Bước 1: Bật trạng thái gửi và rẽ nhánh gọi API tạm ứng hoặc thanh toán phiếu lương
    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const nowIso = new Date().toISOString();
      if (isAdvanceMode) {
        await payslipApi.advanceSalary(payslip.id, {
          amount: parsedAmount,
          paymentMethod: method,
          note: notes.trim() || undefined,
          cashbookAccountId: selectedAccountId || undefined,
          paidAt: nowIso,
        });
      } else {
        await payslipApi.payPayslip(payslip.id, {
          paymentMethod: method,
          note: notes.trim() || undefined,
          cashbookAccountId: selectedAccountId || undefined,
          paidAt: nowIso,
        });

        if (onConfirmPayment) {
          onConfirmPayment(payslip.id, method, notes);
        }
      }

      // Bước 2: Đóng modal xác nhận và thông báo kết quả thành công về trang cha
      setShowPayConfirmModal(false);
      if (onPaymentSuccess) {
        onPaymentSuccess(mode);
      } else {
        onClose();
      }
    } catch (err: any) {
      // Bước 3: Đóng modal xác nhận và hiển thị thông báo lỗi từ Backend
      setShowPayConfirmModal(false);
      const msg = extractErrorMessage(
        err,
        isAdvanceMode
          ? 'Lỗi khi tạo phiếu chi tạm ứng lương.'
          : 'Lỗi khi tạo phiếu chi thanh toán lương.'
      );
      setSubmitError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  /**
   * Xử lý submit form chi trả: validate số tiền hợp lệ;
   * nếu là tạm ứng thì gọi API ngay, ngược lại bật `ConfirmModal` cảnh báo khóa kỳ lương trước khi thanh toán.
   */
  const handleSubmit = async () => {
    // Bước 1: Kiểm tra hợp lệ số tiền, thời gian lập phiếu và ghi chú
    const validationErr = validatePayslipPayment({
      isAdvanceMode,
      parsedAmount,
      currentPayable,
      paymentTime,
      notes,
    });
    if (validationErr) {
      setSubmitError(validationErr);
      return;
    }

    // Bước 2: Thực thi ngay nếu là tạm ứng, hoặc mở ConfirmModal cảnh báo khóa kỳ lương nếu là thanh toán
    if (isAdvanceMode) {
      await executePayment();
      return;
    }

    // Yêu cầu xác nhận hệ quả khóa kỳ lương trước khi thanh toán
    setShowPayConfirmModal(true);
  };

  if (!isOpen || !payslip) return null;

  /** Tiêu đề hiển thị trên header modal tương ứng 2 kịch bản: Tạm ứng / Thanh toán đơn lẻ */
  const modalTitle = isAdvanceMode
    ? `Tạo phiếu tạm ứng lương cho ${payslip.employeeName} (${payslip.employeeCode})`
    : `Thanh toán lương cho ${payslip.employeeName} (${payslip.employeeCode})`;

  return (
    <div className="emp-modal-overlay">
      <div className="emp-modal-card ppm-modal-card">
        {/* Header: Tiêu đề modal, thông tin nhân viên / kỳ lương và nút đóng */}
        <div className="emp-modal-header ppm-modal-header">
          <div className="ppm-header-info">
            <h3 className="ppm-modal-title">
              {modalTitle}
            </h3>
            <div className="ppm-header-sub">
              <span>
                <strong className="ppm-highlight-name">
                  {payslip.employeeName}
                </strong>
                <span className="ppm-header-sep">|</span>
                <span>Chi nhánh: {payslip.branchName || '—'}</span>
                <span className="ppm-header-sep">|</span>
                <span>Kỳ lương: {payslip.periodMonth}</span>
              </span>
            </div>
          </div>

          <button
            type="button"
            className="emp-modal-close-btn"
            onClick={onClose}
            disabled={isSubmitting}
          >
            &times;
          </button>
        </div>

        <div className="ppm-divider" />

        {/* Form chi trả / tạm ứng gồm nội dung nhập liệu, VietQR và thanh nút hành động */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSubmit();
          }}
        >
          <div className="emp-modal-body ppm-modal-body">
            {/* Banner báo lỗi validate hoặc lỗi gọi API */}
            {submitError && (
              <div className="ppm-error-banner">
                <AlertCircle size={16} color="var(--red-accent, #FF3B30)" className="ppm-icon-shrink" />
                <span>{submitError}</span>
              </div>
            )}

            <div className="ppm-form-grid">
              {/* Cột 1: Thông tin tổng cần trả, ô nhập số tiền chi và số tiền còn lại */}
              <div className="ppm-summary-col">
                <div className="ppm-summary-row">
                  <span className="ppm-field-label">
                    {isAdvanceMode ? 'Tối đa có thể ứng:' : 'Còn cần trả:'}
                  </span>
                  <span className="ppm-summary-value">
                    {formatPaymentAmount(currentPayable)}đ
                  </span>
                </div>

                <div className="ppm-amount-row">
                  <span className="ppm-field-label">Số tiền:</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    readOnly={!isAdvanceMode}
                    title={
                      isAdvanceMode
                        ? 'Nhập số tiền tạm ứng'
                        : 'Thanh toán tất toán 100% thực nhận của phiếu lương'
                    }
                    className={`emp-form-input ppm-amount-input ${parsedAmount > currentPayable ? 'ppm-amount-input--error' : ''}`}
                    placeholder="0"
                    value={amountInput}
                    onChange={(e) => {
                      if (!isAdvanceMode) return;
                      const digits = e.target.value.replace(/[^\d]/g, '');
                      setAmountInput(digits ? Number(digits).toLocaleString('en-US') : '');
                    }}
                  />
                </div>

                <div className="ppm-summary-row">
                  <span className="ppm-field-label">Còn lại sau chi:</span>
                  <span className="ppm-remaining-value">
                    {formatPaymentAmount(remainingAfter)}đ
                  </span>
                </div>

                {parsedAmount > currentPayable && (
                  <div role="alert" className="ppm-overpay-alert">
                    <AlertCircle size={14} className="ppm-icon-shrink-top" />
                    <span>
                      Số tiền chi ({formatPaymentAmount(parsedAmount)}đ) đang vượt quá số tiền trong
                      phiếu lương ({formatPaymentAmount(currentPayable)}đ).
                    </span>
                  </div>
                )}
              </div>

              {/* Cột 2: Chọn thời gian lập phiếu, phương thức chi trả và tài khoản nguồn quỹ */}
              <div className="ppm-fields-col">
                <div className="ppm-field-row">
                  <span className="ppm-field-label">Thời gian:</span>
                  <input
                    type="datetime-local"
                    className="emp-form-input ppm-datetime-input"
                    value={paymentTime}
                    readOnly
                    disabled
                    title="Thời gian lập phiếu chi mặc định theo thời gian hiện tại"
                  />
                </div>

                <div className="ppm-field-row">
                  <span className="ppm-field-label">Phương thức:</span>
                  <div>
                    <select
                      className="emp-form-input ppm-method-select"
                      value={method}
                      onChange={(e) => setMethod(e.target.value as 'VIETQR' | 'CASH')}
                    >
                      <option value="VIETQR">Chuyển khoản</option>
                      <option value="CASH">Tiền mặt</option>
                    </select>
                  </div>
                </div>

                <div className="ppm-field-row">
                  <span className="ppm-field-label">Nguồn quỹ:</span>
                  {isLoadingAccounts ? (
                    <span className="ppm-account-hint">Đang tải...</span>
                  ) : filteredAccounts.length > 0 ? (
                    <select
                      className="emp-form-input ppm-account-select"
                      title={
                        selectedAccount
                          ? `${selectedAccount.accountName} (${formatPaymentAmount(selectedAccount.currentBalance)}đ)`
                          : undefined
                      }
                      value={selectedAccountId}
                      onChange={(e) => setSelectedAccountId(e.target.value)}
                    >
                      {filteredAccounts.map((acc) => {
                        const fullLabel = `${acc.accountName} (${formatPaymentAmount(acc.currentBalance)}đ)`;
                        const shortName =
                          acc.accountName.length > 30
                            ? `${acc.accountName.slice(0, 30)}...`
                            : acc.accountName;
                        return (
                          <option key={acc.id} value={acc.id} title={fullLabel}>
                            {shortName} ({formatPaymentAmount(acc.currentBalance)}đ)
                          </option>
                        );
                      })}
                    </select>
                  ) : (
                    <span className="ppm-account-hint">
                      {method === 'VIETQR'
                        ? 'Tài khoản ngân hàng mặc định'
                        : 'Két sắt chi nhánh mặc định'}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Khu vực mã QR chuyển khoản VietQR Napas 247 (áp dụng cho chi trả bằng chuyển khoản) */}
            {method === 'VIETQR' && (() => {
              const rawAccountNo = (bankInfo?.bankAccountNumber || payslip.bankAccountNumber || '').trim();
              const rawBankName = bankInfo?.bankName || payslip.bankName || '';
              const accountHolder =
                bankInfo?.bankAccountName || payslip.bankAccountName || payslip.employeeName || '';
              const isBankMatched = isBankMatchedInVietnamBanks(rawBankName);
              const effectiveBankName = manualBankCode || rawBankName;
              const transferDescription = formatVietQrDescription(
                isAdvanceMode
                  ? `TAM UNG ${payslip.employeeCode || payslip.employeeName}`
                  : `TRA LUONG ${payslip.payslipCode || payslip.employeeCode}`
              );

              if (isLoadingBankInfo) {
                return (
                  <div className="ppm-bank-loading">
                    Đang tải thông tin TK nhận...
                  </div>
                );
              }

              if (!rawAccountNo) {
                return (
                  <div className="ppm-bank-warning">
                    <AlertCircle size={16} className="ppm-icon-shrink" />
                    <span>
                      Nhân viên chưa có số tài khoản ngân hàng — vui lòng cập nhật hồ sơ hoặc chuyển sang
                      Tiền mặt.
                    </span>
                  </div>
                );
              }

              return (
                <div className="ppm-vietqr-section">
                  {!isBankMatched && (
                    <div className="ppm-bank-unmatched">
                      <span>
                        Chưa tự nhận diện được ngân hàng{rawBankName ? ` "${rawBankName}"` : ''} — chọn
                        nhanh ngân hàng Napas 247:
                      </span>
                      <select
                        aria-label="Chọn ngân hàng Napas 247"
                        className="emp-form-input ppm-manual-bank-select"
                        value={manualBankCode}
                        onChange={(e) => setManualBankCode(e.target.value)}
                      >
                        <option value="">-- Chọn ngân hàng --</option>
                        {VIETNAM_BANKS.map((bank) => (
                          <option key={bank.code} value={bank.code}>
                            {bank.shortName} ({bank.code} · {bank.bin})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <EmployeeVietQrCard
                    bankName={effectiveBankName}
                    accountNo={rawAccountNo}
                    accountHolder={accountHolder}
                    amount={parsedAmount}
                    description={transferDescription}
                    compact
                  />
                </div>
              );
            })()}

            {/* Ô nhập ghi chú đính kèm phiếu chi */}
            <div className="ppm-notes-section">
              <textarea
                className="emp-form-input ppm-notes-textarea"
                maxLength={500}
                rows={3}
                placeholder="Ghi chú..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>

            {/* Cảnh báo mềm khi số dư hiện tại của tài khoản nguồn quỹ thấp hơn số tiền cần chi */}
            {selectedAccount && selectedAccount.currentBalance < totalAmount && (
              <div className="ppm-low-balance-warning">
                Số dư tài khoản nguồn ({formatPaymentAmount(selectedAccount.currentBalance)}đ) đang thấp
                hơn số tiền cần chi ({formatPaymentAmount(totalAmount)}đ).
              </div>
            )}
          </div>

          {/* Footer: nút Bỏ qua và nút Tạo phiếu chi */}
          <div className="emp-modal-footer ppm-modal-footer">
            <button
              type="button"
              className="emp-btn emp-btn-secondary"
              onClick={onClose}
              disabled={isSubmitting}
            >
              Bỏ qua
            </button>
            <button
              type="submit"
              className="emp-btn emp-btn-primary ppm-submit-btn"
              disabled={isSubmitting}
            >
              {isSubmitting && <Loader2 size={15} className="animate-spin" />}
              <span>{isSubmitting ? 'Đang xử lý...' : 'Tạo phiếu chi'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* ConfirmDialog cảnh báo khóa toàn bộ thao tác chấm công / phiếu yêu cầu / lịch làm việc của kỳ lương */}
      <ConfirmModal
        isOpen={showPayConfirmModal}
        onClose={() => {
          if (!isSubmitting) setShowPayConfirmModal(false);
        }}
        onConfirm={executePayment}
        variant="warning"
        title="Xác nhận thanh toán lương"
        confirmText="Xác nhận thanh toán"
        cancelText="Quay lại"
        loadingText="Đang thanh toán..."
        isLoading={isSubmitting}
        message={
          <div className="ppm-confirm-content">
            <p className="ppm-confirm-text">
              Bạn sắp thanh toán lương cho nhân viên <strong>{payslip.employeeName}</strong>{' '}
              (kỳ <strong>{payslip.periodMonth}</strong>) với số tiền{' '}
              <strong>{formatPaymentAmount(totalAmount)}đ</strong>.
            </p>
            <div className="ppm-confirm-warning">
              <strong>Lưu ý quan trọng:</strong> Sau khi thanh toán, hệ thống sẽ{' '}
              <strong>khóa toàn bộ</strong> các thao tác trong tháng lương đó của nhân viên:
              <ul className="ppm-confirm-list">
                <li>Chấm công (tự chấm công, chấm công thủ công)</li>
                <li>Gửi và duyệt phiếu yêu cầu (bổ sung công, làm thêm giờ OT...)</li>
                <li>Tạo mới và chỉnh sửa lịch làm việc trong tháng</li>
              </ul>
            </div>
          </div>
        }
      />
    </div>
  );
};
