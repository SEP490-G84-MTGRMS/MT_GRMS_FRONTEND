/**
 * Custom hook quản lý state tải chi tiết phiếu lương, lịch sử chấm công trong kỳ
 * và lịch sử giao dịch chi trả / tạm ứng từ Sổ quỹ (`cashbookService`) cho `PayslipDetailModal`.
 */
import { useState, useEffect } from 'react';
import type { PayslipDetailedRecord } from '../../../types';
import {
  payslipApi,
  mapBackendDetailToDetailedRecord,
  extractErrorMessage,
} from '../../../api/payslipApi';
import { scheduleApi, type ScheduleResponse } from '../../../api/scheduleApi';
import { cashbookService } from '../../../../cashbook/services/cashbookService';
import type { LedgerTransaction } from '../../../../cashbook/types/cashbook.types';

export type PayslipDetailTab = 'payment' | 'attendance' | 'history';

export interface UsePayslipDetailParams {
  isOpen: boolean;
  payslipId?: string | null;
  initialPayslip?: PayslipDetailedRecord | null;
  canManage: boolean;
}

/** Định dạng số tiền làm tròn sang chuỗi có dấu phẩy phân tách hàng nghìn */
export function formatPayslipAmount(num?: number): string {
  return Math.round(num || 0).toLocaleString('en-US');
}

/**
 * Custom hook quản lý vòng đời dữ liệu cho `PayslipDetailModal`:
 * nạp chi tiết phiếu lương (`getPayslipById`), nạp danh sách ca chấm công trong tháng
 * và lazy-load lịch sử giao dịch sổ quỹ khi chuyển sang tab Lịch sử thanh toán.
 */
export function usePayslipDetail({
  isOpen,
  payslipId,
  initialPayslip,
  canManage,
}: UsePayslipDetailParams) {
  const [detail, setDetail] = useState<PayslipDetailedRecord | null>(initialPayslip || null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<PayslipDetailTab>('payment');

  const [schedules, setSchedules] = useState<ScheduleResponse[]>([]);
  const [isLoadingSchedules, setIsLoadingSchedules] = useState<boolean>(false);
  const [scheduleError, setScheduleError] = useState<string | null>(null);

  const [paymentHistory, setPaymentHistory] = useState<LedgerTransaction[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState<boolean>(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const [showBaseSalaryModal, setShowBaseSalaryModal] = useState<boolean>(false);

  // Tải chi tiết phiếu lương khi mở modal
  useEffect(() => {
    let isMounted = true;
    if (isOpen) {
      setActiveTab('payment');
      setShowBaseSalaryModal(false);
      setSchedules([]);
      setScheduleError(null);
      setPaymentHistory([]);
      setHistoryError(null);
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

  const effectivePayslip = detail || initialPayslip || null;

  // Tải lịch sử giao dịch chi/tạm ứng khi mở tab "Lịch sử thanh toán"
  useEffect(() => {
    if (!isOpen || activeTab !== 'history' || !effectivePayslip?.id) {
      return;
    }

    let cancelled = false;
    setIsLoadingHistory(true);
    setHistoryError(null);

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

  // Tải danh sách ca chấm công trong kỳ lương (phục vụ cả tab chấm công và modal Lương chính)
  useEffect(() => {
    if (!isOpen || !effectivePayslip?.periodMonth) {
      return;
    }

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

  return {
    effectivePayslip,
    isLoading,
    errorMessage,
    activeTab,
    setActiveTab,
    schedules,
    isLoadingSchedules,
    scheduleError,
    paymentHistory,
    isLoadingHistory,
    historyError,
    showBaseSalaryModal,
    setShowBaseSalaryModal,
  };
}
