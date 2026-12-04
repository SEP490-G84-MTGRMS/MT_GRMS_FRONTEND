/**
 * Trang Quản lý Bảng tính lương & Phiếu lương (`PayslipManagementPage`):
 * Quản lý trạng thái lọc kỳ tháng / chi nhánh / trạng thái, tính lại lương, thanh toán hàng loạt,
 * xuất Excel và điều phối các modal Khởi tạo bảng lương, Chi tiết, Thanh toán / Tạm ứng, Xác nhận và Thông báo.
 */
import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import type { PayslipDetailedRecord, Branch, ActiveBranch } from '../types';
import { employeeApi } from '../api/employeeApi';
import { scheduleApi } from '../api/scheduleApi';
import {
  payslipApi,
  mapBackendSummaryToDetailedRecord,
  extractErrorMessage,
} from '../api/payslipApi';
import { getVietnamCurrentMonthIso, matchesAnyVietnameseSearch } from '../lib/vietnamTime';
import { exportPayslipsToExcel } from '../lib/employeeExcelExporter';
import { useAuthStore } from '../../../stores/useAuthStore';
import { ConfirmModal, NotificationModal } from '../../../components/common';
import {
  CreatePayslipModal,
  PayslipDetailModal,
  PayslipPaymentModal,
  PayslipToolbar,
  PayslipTable,
} from '../components/payslip-management';
import '../employee.css';

const ACTIVE_BRANCH_STORAGE_KEY = 'mtgrms_active_branch';

/** Đọc và parse thông tin chi nhánh đang chọn từ localStorage */
function readStoredActiveBranch(): ActiveBranch | null {
  try {
    const stored = localStorage.getItem(ACTIVE_BRANCH_STORAGE_KEY);
    if (stored) {
      return JSON.parse(stored);
    }
  } catch {
    // ignore
  }
  return null;
}

export interface PayslipNotificationState {
  isOpen: boolean;
  type: 'success' | 'error' | 'warning' | 'info';
  title: string;
  message: string | React.ReactNode;
}

export interface PayslipConfirmModalState {
  isOpen: boolean;
  title: string;
  message: string | React.ReactNode;
  confirmText?: string;
  cancelText?: string;
  variant?: 'danger' | 'primary' | 'warning';
  isLoading?: boolean;
  onConfirm: () => Promise<void> | void;
}

export const PayslipManagementPage: React.FC = () => {
  const { user } = useAuthStore();
  const location = useLocation();
  const roleUpper = (user?.role || '').toUpperCase();
  const isEmployeePortal =
    location.pathname.startsWith('/employee/') || location.pathname === '/employee';
  const isOwnerOrAdmin =
    !isEmployeePortal && Boolean(roleUpper === 'STORE_OWNER' || roleUpper === 'STOREOWNER');

  const [activeBranch, setActiveBranch] = useState<ActiveBranch | null>(readStoredActiveBranch);

  // Đồng bộ chi nhánh đang chọn từ StoreOwnerLayout
  useEffect(() => {
    const handleBranchChanged = (e: Event) => {
      const customEvent = e as CustomEvent<ActiveBranch>;
      if (customEvent.detail) {
        setActiveBranch(customEvent.detail);
      }
    };

    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === ACTIVE_BRANCH_STORAGE_KEY && e.newValue) {
        try {
          setActiveBranch(JSON.parse(e.newValue));
        } catch {
          // ignore
        }
      }
    };

    window.addEventListener('mtgrms:branch-changed', handleBranchChanged);
    window.addEventListener('storage', handleStorageChange);
    return () => {
      window.removeEventListener('mtgrms:branch-changed', handleBranchChanged);
      window.removeEventListener('storage', handleStorageChange);
    };
  }, []);

  const [payslips, setPayslips] = useState<PayslipDetailedRecord[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Filters
  const [keyword, setKeyword] = useState<string>('');
  const [periodMonth, setPeriodMonth] = useState<string>(() => getVietnamCurrentMonthIso());
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'UNPAID' | 'PAID'>('ALL');

  // Modals & dropdown
  const [isCreateOpen, setIsCreateOpen] = useState<boolean>(false);
  const [viewingPayslipId, setViewingPayslipId] = useState<string | null>(null);
  const [advancingPayslip, setAdvancingPayslip] = useState<PayslipDetailedRecord | null>(null);
  const [payingPayslip, setPayingPayslip] = useState<PayslipDetailedRecord | null>(null);
  const [batchPayingPayslips, setBatchPayingPayslips] = useState<PayslipDetailedRecord[] | null>(
    null
  );
  const [showActionDropdown, setShowActionDropdown] = useState<boolean>(false);
  const actionDropdownRef = useRef<HTMLDivElement>(null);
  const [isRecalculating, setIsRecalculating] = useState<boolean>(false);

  const [notification, setNotification] = useState<PayslipNotificationState>({
    isOpen: false,
    type: 'info',
    title: '',
    message: '',
  });

  const [confirmModal, setConfirmModal] = useState<PayslipConfirmModalState>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => {},
  });

  /** Mở `NotificationModal` với loại thông báo, tiêu đề và nội dung tương ứng */
  const showNotification = useCallback(
    (
      type: 'success' | 'error' | 'warning' | 'info',
      title: string,
      message: string | React.ReactNode
    ) => {
      setNotification({ isOpen: true, type, title, message });
    },
    []
  );

  // Đóng menu dropdown khi bấm ra ngoài
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (actionDropdownRef.current && !actionDropdownRef.current.contains(event.target as Node)) {
        setShowActionDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Tải danh sách chi nhánh 1 lần khi mount
  useEffect(() => {
    let isMounted = true;
    employeeApi
      .getBranches()
      .then((branchList) => {
        if (isMounted && branchList.length > 0) {
          setBranches(branchList);
        }
      })
      .catch((err) => {
        console.error('Không thể tải danh sách chi nhánh:', err);
      });
    return () => {
      isMounted = false;
    };
  }, []);

  /** Tải danh sách phiếu lương phân trang theo kỳ tháng, chi nhánh và trạng thái lọc */
  const fetchPayslips = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);
    const branchIdParam =
      isOwnerOrAdmin && activeBranch && activeBranch.id !== 'ALL' ? activeBranch.id : undefined;

    try {
      const paged = await payslipApi.getPayslipsPaged({
        periodMonth,
        branchId: branchIdParam,
        status: isOwnerOrAdmin && statusFilter !== 'ALL' ? statusFilter : undefined,
        page: 1,
        pageSize: 500,
      });

      setPayslips((paged.items || []).map(mapBackendSummaryToDetailedRecord));
      setSelectedIds([]);
    } catch (err: any) {
      setErrorMessage(extractErrorMessage(err, 'Lỗi khi tải danh sách phiếu lương từ máy chủ.'));
      setPayslips([]);
    } finally {
      setIsLoading(false);
    }
  }, [periodMonth, activeBranch, statusFilter, isOwnerOrAdmin]);

  useEffect(() => {
    fetchPayslips();
  }, [fetchPayslips]);

  // Lọc client-side theo từ khóa tiếng Việt không dấu
  const filteredPayslips = useMemo(() => {
    if (!isOwnerOrAdmin || !keyword.trim()) return payslips;
    return payslips.filter((item) =>
      matchesAnyVietnameseSearch(
        [item.employeeCode, item.employeeName, item.payslipCode, item.branchName, item.note],
        keyword
      )
    );
  }, [payslips, keyword, isOwnerOrAdmin]);

  useEffect(() => {
    setSelectedIds([]);
  }, [keyword]);

  const currentMonthIso = useMemo(() => getVietnamCurrentMonthIso(), []);

  /** Đưa kỳ lương đang xem về tháng hiện tại theo giờ Việt Nam */
  const handleCurrentMonth = () => setPeriodMonth(currentMonthIso);

  /** Lùi kỳ lương đang xem về tháng liền trước */
  const handlePrevMonth = () => {
    const [year, month] = periodMonth.split('-').map(Number);
    const d = new Date(year, month - 2, 1);
    setPeriodMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  };

  /** Tiến kỳ lương đang xem sang tháng kế tiếp */
  const handleNextMonth = () => {
    const [year, month] = periodMonth.split('-').map(Number);
    const d = new Date(year, month, 1);
    setPeriodMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  };

  const monthLabel = useMemo(() => {
    const parts = periodMonth.split('-');
    return parts.length === 2 ? `Tháng ${parts[1]}/${parts[0]}` : periodMonth;
  }, [periodMonth]);

  /** Chọn hoặc bỏ chọn toàn bộ phiếu lương đang hiển thị sau khi lọc */
  const handleSelectAll = (checked: boolean) => {
    setSelectedIds(checked ? filteredPayslips.map((p) => p.id) : []);
  };

  /** Bật/tắt chọn một dòng phiếu lương để phục vụ thanh toán hàng loạt */
  const handleToggleRow = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  /** Kiểm tra các phiếu đã tích chọn ở trạng thái UNPAID và mở modal thanh toán hàng loạt */
  const handleOpenBatchPayModal = () => {
    const unpaidSelected = filteredPayslips.filter(
      (p) => selectedIds.includes(p.id) && p.status === 'UNPAID'
    );
    if (unpaidSelected.length === 0) {
      showNotification(
        'warning',
        'Chưa chọn phiếu lương hợp lệ',
        'Vui lòng tích chọn ít nhất một phiếu lương ở trạng thái Chưa thanh toán để thực hiện chi trả.'
      );
      return;
    }
    setBatchPayingPayslips(unpaidSelected);
  };

  /**
   * Kiểm tra số nhân viên có ca làm việc hợp lệ trong kỳ tháng, hiển thị `ConfirmModal` tóm tắt
   * (phiếu UNPAID sẽ tính lại, phiếu PAID được bảo lưu) và gọi `POST /api/payslips/recalculate`.
   */
  const handleRecalculateUnpaid = async () => {
    setShowActionDropdown(false);

    const [year, month] = periodMonth.split('-').map(Number);
    if (!year || !month) {
      showNotification(
        'warning',
        'Kỳ tháng không hợp lệ',
        'Vui lòng chọn kỳ tháng hợp lệ trước khi tính lại bảng lương.'
      );
      return;
    }

    const fromDate = `${year}-${String(month).padStart(2, '0')}-01`;
    const lastDay = new Date(year, month, 0).getDate();
    const toDate = `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
    const activeBranchId = activeBranch && activeBranch.id !== 'ALL' ? activeBranch.id : undefined;

    try {
      setIsRecalculating(true);
      const schedulesInMonth = await scheduleApi.getRawSchedules({
        branchId: activeBranchId,
        fromDate,
        toDate,
        pageSize: 1000,
      });

      const validSchedules = schedulesInMonth.filter(
        (s) =>
          (s.status || '').toLowerCase() !== 'cancelled' ||
          (s.approvalType || '').toUpperCase() === 'UNPAID_LEAVE'
      );
      const employeeIdsWithSchedules = new Set(validSchedules.map((s) => s.employeeId));

      if (employeeIdsWithSchedules.size === 0) {
        showNotification(
          'warning',
          'Không có ca làm việc trong kỳ',
          `Không tìm thấy nhân viên nào có ca làm việc trong ${monthLabel}${activeBranchId ? ` tại ${activeBranch?.name}` : ''}. Chỉ những nhân viên có ca làm việc trong tháng mới được khởi tạo hoặc tính lại bảng lương.`
        );
        return;
      }

      const unpaidWithScheduleCount = payslips.filter(
        (p) => p.status === 'UNPAID' && employeeIdsWithSchedules.has(p.employeeId)
      ).length;
      const paidCount = payslips.filter((p) => p.status === 'PAID').length;

      setConfirmModal({
        isOpen: true,
        title: `Tính lại bảng lương kỳ ${monthLabel}`,
        variant: 'primary',
        confirmText: 'Bắt đầu tính lại',
        cancelText: 'Hủy bỏ',
        message: (
          <div>
            <p style={{ margin: '0 0 10px 0', fontSize: 13, color: '#334155', lineHeight: 1.5 }}>
              Hệ thống sẽ kiểm tra và tổng hợp lại ngày công, giờ làm, OT và phụ cấp mới nhất cho các nhân viên{' '}
              <strong>có ca làm việc</strong> trong kỳ <strong>{monthLabel}</strong>:
            </p>
            <div
              style={{
                background: '#F8FAFC',
                padding: '10px 14px',
                borderRadius: 8,
                border: '1px solid #E2E8F0',
                marginBottom: 12,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: 13,
                  color: '#0F766E',
                  fontWeight: 600,
                }}
              >
                <span>•</span>
                <span>
                  Nhân viên có ca làm việc trong tháng: {employeeIdsWithSchedules.size} nhân viên
                </span>
              </div>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: 13,
                  color: '#D97706',
                  fontWeight: 600,
                  marginTop: 4,
                }}
              >
                <span>•</span>
                <span>
                  Phiếu lương CHƯA CHI TRẢ hiện có: {unpaidWithScheduleCount} phiếu (sẽ được tính lại / khởi tạo theo ca thực tế)
                </span>
              </div>
              {paidCount > 0 && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: 13,
                    color: '#059669',
                    fontWeight: 600,
                    marginTop: 4,
                  }}
                >
                  <span>•</span>
                  <span>
                    Phiếu lương ĐÃ THANH TOÁN: {paidCount} phiếu (bảo lưu nguyên vẹn, không ghi đè)
                  </span>
                </div>
              )}
            </div>
            <p style={{ margin: 0, fontSize: 12, color: '#64748B' }}>
              Lưu ý: Nhân viên không có ca làm việc nào trong kỳ {monthLabel} sẽ không được khởi tạo lại bảng lương.
            </p>
          </div>
        ),
        onConfirm: async () => {
          setConfirmModal((prev) => ({ ...prev, isLoading: true }));
          setIsRecalculating(true);
          try {
            const recalculatedList = await payslipApi.recalculatePayroll({
              periodMonth,
              branchId: activeBranchId,
              note: `Tính lại lương kỳ ${periodMonth} - cập nhật công thực tế`,
            });

            setConfirmModal((prev) => ({ ...prev, isOpen: false, isLoading: false }));
            showNotification(
              'success',
              'Tính lại bảng lương thành công',
              `Đã hoàn tất tính toán và cập nhật bảng lương cho ${recalculatedList.length} nhân viên có ca làm việc trong kỳ ${monthLabel}!`
            );
            await fetchPayslips();
          } catch (err: any) {
            setConfirmModal((prev) => ({ ...prev, isOpen: false, isLoading: false }));
            showNotification(
              'error',
              'Không thể tính toán lại',
              extractErrorMessage(err, 'Lỗi khi tính toán lại bảng lương.')
            );
          } finally {
            setIsRecalculating(false);
          }
        },
      });
    } catch (err: any) {
      showNotification(
        'error',
        'Lỗi kiểm tra dữ liệu ca làm việc',
        extractErrorMessage(err, 'Không thể kiểm tra danh sách ca làm việc trong kỳ tháng.')
      );
    } finally {
      setIsRecalculating(false);
    }
  };

  /** Xuất danh sách phiếu lương hiện đang lọc ra file Excel (.xlsx) kèm công thức tổng hợp */
  const handleExportExcel = async () => {
    setShowActionDropdown(false);
    if (filteredPayslips.length === 0) {
      showNotification(
        'warning',
        'Không có dữ liệu',
        'Không có phiếu lương nào phù hợp với bộ lọc hiện tại để xuất file Excel.'
      );
      return;
    }
    try {
      await exportPayslipsToExcel(filteredPayslips, {
        periodMonth,
        branchName: activeBranch?.name,
      });
      showNotification(
        'success',
        'Xuất Excel thành công',
        `Đã xuất bảng lương ${filteredPayslips.length} nhân sự ra tệp Excel (.xlsx).`
      );
    } catch (err: any) {
      showNotification(
        'error',
        'Xuất Excel thất bại',
        extractErrorMessage(err, 'Không thể xuất file Excel bảng lương.')
      );
    }
  };

  /** Đặt lại từ khóa, kỳ tháng hiện tại và trạng thái lọc về mặc định */
  const handleResetFilters = () => {
    setKeyword('');
    setPeriodMonth(getVietnamCurrentMonthIso());
    setStatusFilter('ALL');
  };

  return (
    <div className="emp-page-container">
      <PayslipToolbar
        isOwnerOrAdmin={isOwnerOrAdmin}
        isLoading={isLoading}
        isRecalculating={isRecalculating}
        activeBranch={activeBranch}
        keyword={keyword}
        onKeywordChange={setKeyword}
        periodMonth={periodMonth}
        currentMonthIso={currentMonthIso}
        monthLabel={monthLabel}
        onPrevMonth={handlePrevMonth}
        onNextMonth={handleNextMonth}
        onCurrentMonth={handleCurrentMonth}
        statusFilter={statusFilter}
        onStatusFilterChange={setStatusFilter}
        onResetFilters={handleResetFilters}
        onRefresh={fetchPayslips}
        onOpenCreate={() => setIsCreateOpen(true)}
        selectedCount={selectedIds.length}
        onOpenBatchPay={handleOpenBatchPayModal}
        showActionDropdown={showActionDropdown}
        onToggleActionDropdown={() => setShowActionDropdown((prev) => !prev)}
        actionDropdownRef={actionDropdownRef}
        onRecalculateUnpaid={handleRecalculateUnpaid}
        onExportExcel={handleExportExcel}
      />

      <PayslipTable
        isOwnerOrAdmin={isOwnerOrAdmin}
        isLoading={isLoading}
        errorMessage={errorMessage}
        payslips={filteredPayslips}
        selectedIds={selectedIds}
        periodMonth={periodMonth}
        currentMonthIso={currentMonthIso}
        monthLabel={monthLabel}
        onRetry={fetchPayslips}
        onSelectAll={handleSelectAll}
        onToggleRow={handleToggleRow}
        onViewDetail={setViewingPayslipId}
        onPayRow={setPayingPayslip}
        onResetToCurrentMonth={handleCurrentMonth}
        onOpenCreate={() => setIsCreateOpen(true)}
      />

      {/* Modal Khởi tạo bảng lương */}
      <CreatePayslipModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        branches={branches}
        initialPeriodMonth={periodMonth}
        onCalculationSuccess={(count) => {
          setIsCreateOpen(false);
          showNotification(
            'success',
            'Khởi tạo bảng lương thành công',
            `Đã tính toán và khởi tạo thành công ${count} phiếu lương cho kỳ ${periodMonth}!`
          );
          fetchPayslips();
        }}
      />

      {/* Modal Chi tiết phiếu lương */}
      <PayslipDetailModal
        isOpen={!!viewingPayslipId}
        onClose={() => setViewingPayslipId(null)}
        payslipId={viewingPayslipId}
        canManage={isOwnerOrAdmin}
        onAdvance={(p) => {
          setViewingPayslipId(null);
          setAdvancingPayslip(p);
        }}
        onPayNow={(p) => {
          setViewingPayslipId(null);
          setPayingPayslip(p);
        }}
      />

      {/* Modal Thanh toán / Tạm ứng phiếu lương */}
      <PayslipPaymentModal
        isOpen={!!advancingPayslip || !!payingPayslip || !!batchPayingPayslips}
        onClose={() => {
          setAdvancingPayslip(null);
          setPayingPayslip(null);
          setBatchPayingPayslips(null);
        }}
        mode={advancingPayslip ? 'advance' : 'pay'}
        payslip={advancingPayslip || payingPayslip}
        batchPayslips={advancingPayslip ? null : batchPayingPayslips}
        onPaymentSuccess={(completedMode) => {
          setAdvancingPayslip(null);
          setPayingPayslip(null);
          setBatchPayingPayslips(null);
          if (completedMode === 'advance') {
            showNotification(
              'success',
              'Tạm ứng lương thành công',
              'Đã ghi nhận khoản tạm ứng, cập nhật khấu trừ và tự động tạo phiếu chi Sổ quỹ.'
            );
          } else {
            setSelectedIds([]);
            showNotification(
              'success',
              'Thanh toán thành công',
              'Đã ghi nhận thanh toán lương và tự động hạch toán phiếu chi tương ứng vào Sổ quỹ.'
            );
          }
          fetchPayslips();
        }}
      />

      <ConfirmModal
        isOpen={confirmModal.isOpen}
        onClose={() => setConfirmModal((prev) => ({ ...prev, isOpen: false }))}
        onConfirm={confirmModal.onConfirm}
        title={confirmModal.title}
        message={confirmModal.message}
        confirmText={confirmModal.confirmText}
        cancelText={confirmModal.cancelText}
        variant={confirmModal.variant}
        isLoading={confirmModal.isLoading}
      />

      <NotificationModal
        isOpen={notification.isOpen}
        onClose={() => setNotification((prev) => ({ ...prev, isOpen: false }))}
        type={notification.type}
        title={notification.title}
        message={notification.message}
      />
    </div>
  );
};

export default PayslipManagementPage;
