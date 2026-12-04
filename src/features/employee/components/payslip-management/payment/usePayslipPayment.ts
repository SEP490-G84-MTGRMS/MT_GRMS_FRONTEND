/**
 * Custom hook quản lý state, tải tài khoản nguồn quỹ & thông tin ngân hàng nhân viên,
 * validate và thực thi thanh toán lương đơn lẻ / hàng loạt / tạm ứng cho `PayslipPaymentModal`.
 */
import { useState, useEffect, useMemo } from 'react';
import type { PayslipDetailedRecord } from '../../../types';
import { payslipApi, extractErrorMessage } from '../../../api/payslipApi';
import { employeeApi } from '../../../api/employeeApi';
import { cashbookService } from '../../../../cashbook/services/cashbookService';
import type { CashAccount } from '../../../../cashbook/types/cashbook.types';
import {
  getLocalDateTimeInputValue,
  validatePayslipPayment,
} from './payslipPaymentValidators';

export interface EmployeeBankInfoState {
  bankName?: string;
  bankAccountNumber?: string;
  bankAccountName?: string;
}

export interface UsePayslipPaymentParams {
  isOpen: boolean;
  mode: 'pay' | 'advance';
  payslip?: PayslipDetailedRecord | null;
  batchPayslips?: PayslipDetailedRecord[] | null;
  onClose: () => void;
  onPaymentSuccess?: (mode: 'pay' | 'advance') => void;
  onConfirmPayment?: (payslipId: string, paymentMethod: 'VIETQR' | 'CASH', notes?: string) => void;
}

export function usePayslipPayment({
  isOpen,
  mode,
  payslip,
  batchPayslips,
  onClose,
  onPaymentSuccess,
  onConfirmPayment,
}: UsePayslipPaymentParams) {
  const isAdvanceMode = mode === 'advance';
  const isBatchMode = !isAdvanceMode && Array.isArray(batchPayslips) && batchPayslips.length > 0;

  const [method, setMethod] = useState<'VIETQR' | 'CASH'>(isAdvanceMode ? 'CASH' : 'VIETQR');
  const [paymentTime, setPaymentTime] = useState<string>(getLocalDateTimeInputValue);
  const [amountInput, setAmountInput] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [accounts, setAccounts] = useState<CashAccount[]>([]);
  const [isLoadingAccounts, setIsLoadingAccounts] = useState<boolean>(false);
  const [selectedAccountId, setSelectedAccountId] = useState<string>('');

  const [bankInfo, setBankInfo] = useState<EmployeeBankInfoState | null>(null);
  const [isLoadingBankInfo, setIsLoadingBankInfo] = useState<boolean>(false);
  const [manualBankCode, setManualBankCode] = useState<string>('');
  const [showPayConfirmModal, setShowPayConfirmModal] = useState<boolean>(false);

  const targetBranchId = useMemo(() => {
    if (isBatchMode && batchPayslips) {
      const uniqueBranchIds = Array.from(
        new Set(batchPayslips.map((p) => p.branchId).filter((id): id is string => Boolean(id)))
      );
      return uniqueBranchIds.length === 1 ? uniqueBranchIds[0] : undefined;
    }
    return payslip?.branchId;
  }, [isBatchMode, batchPayslips, payslip?.branchId]);

  const currentPayable = useMemo(() => {
    if (isBatchMode && batchPayslips) {
      return batchPayslips.reduce((acc, cur) => acc + cur.netSalary, 0);
    }
    return payslip?.netSalary || 0;
  }, [isBatchMode, batchPayslips, payslip?.netSalary]);

  useEffect(() => {
    if (!isOpen) return;
    setMethod(mode === 'advance' || isBatchMode ? 'CASH' : 'VIETQR');
    setPaymentTime(getLocalDateTimeInputValue());
    setAmountInput(currentPayable > 0 ? Math.round(currentPayable).toLocaleString('en-US') : '');
    setNotes('');
    setSubmitError(null);
    setSelectedAccountId('');
    setManualBankCode('');
    setShowPayConfirmModal(false);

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

    if (!isBatchMode && payslip?.id) {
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
    isBatchMode,
    currentPayable,
    payslip?.id,
    payslip?.employeeId,
    payslip?.bankName,
    payslip?.bankAccountNumber,
    payslip?.bankAccountName,
  ]);

  const effectiveMethod: 'VIETQR' | 'CASH' = isBatchMode ? 'CASH' : method;

  const filteredAccounts = useMemo(() => {
    if (effectiveMethod === 'VIETQR') {
      return accounts.filter((acc) => acc.accountType === 'BANK');
    }
    return accounts
      .filter((acc) => acc.accountType === 'CASH')
      .sort((a, b) => Number(Boolean(b.isSafeDeposit)) - Number(Boolean(a.isSafeDeposit)));
  }, [accounts, effectiveMethod]);

  useEffect(() => {
    if (filteredAccounts.length === 0) {
      setSelectedAccountId('');
      return;
    }
    if (!filteredAccounts.some((acc) => acc.id === selectedAccountId)) {
      setSelectedAccountId(filteredAccounts[0].id);
    }
  }, [filteredAccounts, selectedAccountId]);

  const parsedAmount = Number(amountInput.replace(/[^\d]/g, '')) || 0;
  const totalAmount = parsedAmount;
  const remainingAfter = Math.max(0, currentPayable - totalAmount);
  const selectedAccount = filteredAccounts.find((acc) => acc.id === selectedAccountId) || null;

  /**
   * Thực thi gọi API thanh toán tương ứng theo chế độ hiện tại:
   * - `advance`: tạo phiếu chi tạm ứng lương (`advanceSalary`).
   * - `batch`: thanh toán hàng loạt bằng Tiền mặt (`batchPayPayslips`).
   * - `pay` đơn lẻ: thanh toán 1 phiếu theo VietQR hoặc Tiền mặt (`payPayslip`).
   */
  const executePayment = async () => {
    setIsSubmitting(true);
    setSubmitError(null);

    try {
      if (isAdvanceMode && payslip) {
        const paidAtIso = paymentTime ? new Date(paymentTime).toISOString() : undefined;
        await payslipApi.advanceSalary(payslip.id, {
          amount: parsedAmount,
          paymentMethod: method,
          note: notes.trim() || undefined,
          cashbookAccountId: selectedAccountId || undefined,
          paidAt: paidAtIso,
        });
      } else if (isBatchMode && batchPayslips) {
        await payslipApi.batchPayPayslips({
          payslipIds: batchPayslips.map((p) => p.id),
          paymentMethod: 'CASH',
          note: notes.trim() || undefined,
        });
      } else if (payslip) {
        await payslipApi.payPayslip(payslip.id, {
          paymentMethod: method,
          note: notes.trim() || undefined,
          cashbookAccountId: selectedAccountId || undefined,
        });

        if (onConfirmPayment) {
          onConfirmPayment(payslip.id, method, notes);
        }
      }

      setShowPayConfirmModal(false);
      if (onPaymentSuccess) {
        onPaymentSuccess(mode);
      } else {
        onClose();
      }
    } catch (err: any) {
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

  /** Validate số tiền chi; thực thi ngay nếu tạm ứng, hoặc bật ConfirmModal cảnh báo khóa tháng lương trước khi thanh toán */
  const handleSubmit = async () => {
    const validationErr = validatePayslipPayment({
      isAdvanceMode,
      isBatchMode,
      parsedAmount,
      currentPayable,
    });
    if (validationErr) {
      setSubmitError(validationErr);
      return;
    }

    if (isAdvanceMode) {
      await executePayment();
      return;
    }

    // Yêu cầu xác nhận hệ quả khóa kỳ lương trước khi thanh toán (lẻ & hàng loạt)
    setShowPayConfirmModal(true);
  };

  return {
    isAdvanceMode,
    isBatchMode,
    method,
    setMethod,
    paymentTime,
    setPaymentTime,
    amountInput,
    setAmountInput,
    notes,
    setNotes,
    isSubmitting,
    submitError,
    isLoadingAccounts,
    filteredAccounts,
    selectedAccountId,
    setSelectedAccountId,
    selectedAccount,
    bankInfo,
    isLoadingBankInfo,
    manualBankCode,
    setManualBankCode,
    showPayConfirmModal,
    setShowPayConfirmModal,
    currentPayable,
    parsedAmount,
    totalAmount,
    remainingAfter,
    executePayment,
    handleSubmit,
  };
}
