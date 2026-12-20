/**
 * Trang Quản lý Bảng tính lương & Phiếu lương (`PayslipManagementPage`):
 * Quản lý trạng thái lọc kỳ tháng / chi nhánh / trạng thái, tính lại lương
 * và điều phối các modal Khởi tạo bảng lương, Chi tiết, Thanh toán / Tạm ứng, Xác nhận và Thông báo.
 */
import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import {
  Search,
  Plus,
  MoreHorizontal,
  RefreshCw,
  RotateCw,
  Building2,
  Inbox,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import type { PayslipDetailedRecord, Branch } from '../types';
import { employeeApi } from '../api/employeeApi';
import { scheduleApi } from '../api/scheduleApi';
import {
  payslipApi,
  mapBackendSummaryToDetailedRecord,
  extractErrorMessage,
} from '../api/payslipApi';
import { getVietnamCurrentMonthIso, matchesAnyVietnameseSearch } from '../lib/vietnamTime';
import { useAuthStore } from '../../../stores/useAuthStore';
import { useActiveBranchStore } from '../../../stores/useActiveBranchStore';
import { ConfirmModal, NotificationModal, TablePagination } from '../../../components/common';
import {
  CreatePayslipModal,
  PayslipDetailModal,
  PayslipPaymentModal,
} from '../components/payslip-management';
import '../css/employee.css';
import '../css/pages/PayslipManagementPage.css';

/**
 * Định dạng số tiền sang chuẩn tiền tệ Việt Nam kèm ký hiệu đồng (vd: `12.500.000 ₫`).
 *
 * @param num Giá trị số tiền cần định dạng.
 * @returns Chuỗi tiền tệ VND đã làm tròn, hoặc `'0 ₫'` nếu rỗng.
 */
const formatVND = (num?: number) => {
  if (num === undefined || num === null) return '0\u00A0₫';
  return `${Math.round(num).toLocaleString('vi-VN')}\u00A0₫`;
};

/**
 * Chuyển đổi chuỗi ngày thanh toán (`YYYY-MM-DD` hoặc `YYYY-MM-DD HH:mm:ss`) sang định dạng `DD/MM/YYYY`.
 *
 * @param dateStr Chuỗi ngày từ API phiếu lương.
 * @returns Chuỗi ngày `DD/MM/YYYY`, chuỗi gốc nếu không đủ 3 phần, hoặc `'—'` nếu chưa có.
 */
const formatDate = (dateStr?: string) => {
  if (!dateStr) return '—';
  const cleanDate = dateStr.split(' ')[0];
  const parts = cleanDate.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return cleanDate;
};

/** Trạng thái hiển thị modal thông báo kết quả thao tác bảng lương. */
export interface PayslipNotificationState {
  isOpen: boolean;
  type: 'success' | 'error' | 'warning' | 'info';
  title: string;
  message: string | React.ReactNode;
}

/** Trạng thái hiển thị modal xác nhận thao tác quan trọng (như tính lại bảng lương). */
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
/** Component trang Quản lý Bảng tính lương & Phiếu lương, điều phối lọc kỳ lương, tính lại và chi trả. */
export const PayslipManagementPage: React.FC = () => {
  const { user } = useAuthStore();
  const location = useLocation();
  const roleUpper = (user?.role || '').toUpperCase();
  const isEmployeePortal =
    location.pathname.startsWith('/employee/') || location.pathname === '/employee';
  const isOwnerOrAdmin =
    !isEmployeePortal && Boolean(roleUpper === 'STORE_OWNER' || roleUpper === 'STOREOWNER');

  const activeBranch = useActiveBranchStore((s) => s.activeBranch);

  const [payslips, setPayslips] = useState<PayslipDetailedRecord[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Filters
  const [searchInput, setSearchInput] = useState<string>('');
  const [appliedSearch, setAppliedSearch] = useState<string>('');
  const [periodMonth, setPeriodMonth] = useState<string>(() => getVietnamCurrentMonthIso());
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'UNPAID' | 'PAID'>('ALL');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  // Modals & dropdown
  const [isCreateOpen, setIsCreateOpen] = useState<boolean>(false);
  const [viewingPayslipId, setViewingPayslipId] = useState<string | null>(null);
  const [advancingPayslip, setAdvancingPayslip] = useState<PayslipDetailedRecord | null>(null);
  const [payingPayslip, setPayingPayslip] = useState<PayslipDetailedRecord | null>(null);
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
    /** Đóng menu thao tác mở rộng khi người dùng bấm ra ngoài vùng dropdown. */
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
    // Bước 1: Bật trạng thái tải, xóa lỗi cũ và xác định chi nhánh lọc cho Chủ cửa hàng
    setIsLoading(true);
    setErrorMessage(null);
    const branchIdParam =
      isOwnerOrAdmin && activeBranch && activeBranch.id !== 'ALL' ? activeBranch.id : undefined;

    try {
      // Bước 2: Gọi API lấy danh sách phiếu lương theo bộ lọc hiện tại
      const paged = await payslipApi.getPayslipsPaged({
        periodMonth,
        branchId: branchIdParam,
        status: isOwnerOrAdmin && statusFilter !== 'ALL' ? statusFilter : undefined,
        page: 1,
        pageSize: 500,
      });

      // Bước 3: Ánh xạ DTO tóm tắt sang mô hình hiển thị chi tiết trên bảng
      setPayslips((paged.items || []).map(mapBackendSummaryToDetailedRecord));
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
    if (!isOwnerOrAdmin || !appliedSearch.trim()) return payslips;
    return payslips.filter((item) =>
      matchesAnyVietnameseSearch(
        [item.employeeCode, item.employeeName, item.payslipCode, item.branchName, item.note],
        appliedSearch
      )
    );
  }, [payslips, appliedSearch, isOwnerOrAdmin]);

  // Reset về trang 1 khi thay đổi điều kiện lọc hoặc chi nhánh
  useEffect(() => {
    setCurrentPage(1);
  }, [appliedSearch, periodMonth, statusFilter, activeBranch?.id]);

  // Giữ trang hiện tại nằm trong phạm vi hợp lệ khi tổng số bản ghi thay đổi
  useEffect(() => {
    const totalPages = Math.max(1, Math.ceil(filteredPayslips.length / pageSize));
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [filteredPayslips.length, pageSize, currentPage]);

  const paginatedPayslips = useMemo(() => {
    const startIndex = (currentPage - 1) * pageSize;
    return filteredPayslips.slice(startIndex, startIndex + pageSize);
  }, [filteredPayslips, currentPage, pageSize]);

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

  /**
   * Kiểm tra số nhân viên có ca làm việc hợp lệ trong kỳ tháng, hiển thị `ConfirmModal` tóm tắt
   * (phiếu UNPAID sẽ tính lại, phiếu PAID được bảo lưu) và gọi `POST /api/payslips/recalculate`.
   */
  const handleRecalculateUnpaid = async () => {
    // Bước 1: Đóng menu thao tác và kiểm tra định dạng kỳ tháng hợp lệ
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

    // Bước 2: Tính khoảng ngày đầu - cuối tháng và tải danh sách ca làm việc để rà soát nhân viên có công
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

      // Lọc các ca hợp lệ (không bị hủy, hoặc là ca nghỉ không lương được duyệt)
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

      // Bước 3: Thống kê số phiếu chưa chi trả và đã chi trả để hiển thị trong modal xác nhận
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
          // Bước 4: Gọi API tính lại bảng lương cho các phiếu chưa thanh toán và tải lại dữ liệu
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

  /** Áp dụng từ khóa tìm kiếm khi nhấn Enter hoặc bấm Tìm kiếm */
  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAppliedSearch(searchInput.trim());
  };

  /** Xóa nhanh từ khóa tìm kiếm */
  const handleClearSearch = () => {
    setSearchInput('');
    setAppliedSearch('');
  };

  /** Đặt lại từ khóa, kỳ tháng hiện tại và trạng thái lọc về mặc định */
  const handleResetFilters = () => {
    setSearchInput('');
    setAppliedSearch('');
    setPeriodMonth(getVietnamCurrentMonthIso());
    setStatusFilter('ALL');
  };

  /** Cờ xác định người dùng đang áp dụng ít nhất 1 bộ lọc khác mặc định để kích hoạt nút "Đặt lại bộ lọc" */
  const hasActiveFilters =
    Boolean(searchInput.trim() || appliedSearch.trim()) ||
    statusFilter !== 'ALL' ||
    periodMonth !== currentMonthIso;

  return (
    <div className="emp-page-container">
      {/* Header bar: Tiêu đề trang, nút Tải lại và nút Khởi tạo bảng lương */}
      <div className="psl-top-header">
        <h2 className="emp-header-title">
          <span>{isOwnerOrAdmin ? 'Bảng tính lương' : 'Phiếu lương của tôi'}</span>
        </h2>

        <div className="psl-top-actions">
          <button
            type="button"
            className="emp-btn emp-btn-secondary psl-btn-inline"
            onClick={fetchPayslips}
            disabled={isLoading}
            title="Tải lại dữ liệu"
          >
            <RefreshCw size={15} className={isLoading ? 'animate-spin' : ''} />
            <span>Tải lại</span>
          </button>

          {isOwnerOrAdmin && (
            <button
              type="button"
              className="emp-btn emp-btn-primary psl-btn-inline"
              onClick={() => setIsCreateOpen(true)}
            >
              <Plus size={16} />
              <span>Khởi tạo bảng lương</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter & toolbar: tìm kiếm, chi nhánh đồng bộ, điều hướng kỳ tháng, lọc trạng thái và nút hành động */}
      <div className="emp-header-bar">
        <div className="psl-filter-group">
          {isOwnerOrAdmin && (
            <form onSubmit={handleSearchSubmit} className="emp-search-form">
              <div className="emp-search-box psl-search-box">
                <span className="emp-search-icon">
                  <Search size={16} />
                </span>
                <input
                  type="text"
                  placeholder="Tìm theo mã, tên NV, ghi chú..."
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  className={`psl-search-input${searchInput ? ' psl-search-input--has-value' : ''}`}
                />
                {searchInput && (
                  <button
                    type="button"
                    onClick={handleClearSearch}
                    className="psl-search-clear-btn"
                    title="Xóa tìm kiếm"
                  >
                    ×
                  </button>
                )}
              </div>
              <button type="submit" className="emp-btn emp-btn-secondary emp-search-submit-btn">
                <Search size={14} />
                <span>Tìm kiếm</span>
              </button>
            </form>
          )}

          {/* Điều hướng kỳ tháng */}
          <div className="emp-date-navigator">
            <button
              type="button"
              className="emp-date-navigator-btn"
              onClick={handlePrevMonth}
              title="Tháng trước"
            >
              &lt;
            </button>
            <span
              className="emp-date-navigator-label psl-date-label"
              onClick={handleCurrentMonth}
              title="Nhấn để về tháng hiện tại"
            >
              {monthLabel}
            </span>
            <button
              type="button"
              className="emp-date-navigator-btn"
              onClick={handleNextMonth}
              title="Tháng sau"
            >
              &gt;
            </button>
          </div>

          <button
            type="button"
            className={`emp-btn emp-btn-secondary psl-current-month-btn${periodMonth === currentMonthIso ? ' psl-current-month-btn--active' : ''}`}
            onClick={handleCurrentMonth}
            title="Quay về tháng hiện tại"
          >
            Tháng này
          </button>

          {isOwnerOrAdmin && (
            <select
              className="emp-filter-select psl-status-select"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | 'UNPAID' | 'PAID')}
            >
              <option value="ALL">Tất cả trạng thái</option>
              <option value="UNPAID">Chưa thanh toán</option>
              <option value="PAID">Đã thanh toán</option>
            </select>
          )}

          {isOwnerOrAdmin && (
            <button
              type="button"
              disabled={!hasActiveFilters}
              onClick={handleResetFilters}
              title="Xóa toàn bộ bộ lọc và từ khóa"
              className={`psl-reset-btn${hasActiveFilters ? ' psl-reset-btn--active' : ''}`}
            >
              <RotateCw size={13} />
              <span>Đặt lại bộ lọc</span>
            </button>
          )}
        </div>

        {/* Dropdown Tính lại lương (chỉ hiển thị cho Chủ cửa hàng) */}
        {isOwnerOrAdmin && (
          <div className="emp-header-actions">
            <div ref={actionDropdownRef} className="psl-dropdown-wrapper">
              <button
                type="button"
                className="emp-btn emp-btn-secondary psl-dropdown-trigger"
                onClick={() => setShowActionDropdown((prev) => !prev)}
              >
                <MoreHorizontal size={18} />
              </button>

              {showActionDropdown && (
                <div className="psl-dropdown-menu">
                  <button
                    type="button"
                    className={`psl-dropdown-item psl-dropdown-item--recalc${isRecalculating ? ' psl-dropdown-item--disabled' : ''}`}
                    onClick={handleRecalculateUnpaid}
                    disabled={isRecalculating}
                  >
                    <RefreshCw size={14} className={isRecalculating ? 'animate-spin' : ''} />
                    <span>
                      {isRecalculating ? 'Đang tính lại...' : `Tính lại lương kỳ ${monthLabel}`}
                    </span>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Banner báo lỗi khi tải danh sách phiếu lương thất bại */}
      {errorMessage && (
        <div className="psl-error-banner">
          <div className="psl-error-content">
            <AlertCircle size={18} color="#DC2626" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={fetchPayslips}
            className="psl-retry-btn"
          >
            Thử lại
          </button>
        </div>
      )}

      {/* Khung bảng danh sách phiếu lương kèm overlay loading */}
      <div className="emp-table-container psl-table-container">
        {isLoading && (
          <div className="psl-loading-overlay">
            <Loader2 size={32} className="animate-spin" color="#0F766E" />
            <span className="psl-loading-text">
              Đang tải danh sách bảng lương...
            </span>
          </div>
        )}

        <div className="emp-table-scroll">
          <table className="emp-table psl-table">
          <thead>
            <tr>
              <th className="psl-col-code">Mã Payslip</th>
              <th className="psl-col-employee">Nhân viên</th>
              <th className="psl-col-period">Kỳ lương</th>
              <th className="psl-col-work">Công / Giờ</th>
              <th className="psl-col-earnings">Tổng thu nhập</th>
              <th className="psl-col-net">
                Thực nhận (Net)
              </th>
              <th className="psl-col-status">Trạng thái</th>
              <th className="psl-col-paid-at">Ngày trả</th>
            </tr>
          </thead>
          <tbody>
            {filteredPayslips.length === 0 && !isLoading ? (
              <tr>
                <td
                  colSpan={8}
                  className="psl-empty-cell"
                >
                  <div className="psl-empty-icon">
                    <Inbox size={36} color="#94A3B8" />
                  </div>
                  <div className="psl-empty-title">
                    Chưa có phiếu lương nào cho kỳ {monthLabel}
                  </div>
                  <div className="psl-empty-subtitle">
                    Hệ thống chưa tìm thấy phiếu lương đã tính trong kỳ này.
                  </div>
                  <div className="psl-empty-actions">
                    {periodMonth !== currentMonthIso && (
                      <button
                        type="button"
                        className="emp-btn emp-btn-secondary psl-empty-btn"
                        onClick={handleCurrentMonth}
                      >
                        Chuyển về tháng hiện tại
                      </button>
                    )}
                    {isOwnerOrAdmin && (
                      <button
                        type="button"
                        className="emp-btn emp-btn-primary psl-empty-btn"
                        onClick={() => setIsCreateOpen(true)}
                      >
                        + Khởi tạo bảng lương {monthLabel}
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ) : (
              paginatedPayslips.map((item) => {
                const isPaid = item.status === 'PAID';
                const initials = item.employeeName.split(' ').pop()?.charAt(0).toUpperCase() || 'E';

                return (
                  <tr
                    key={item.id}
                    onClick={() => setViewingPayslipId(item.id)}
                    title="Nhấn để xem chi tiết phiếu lương"
                    className="psl-row"
                  >
                    <td className="psl-cell-code">
                      {item.payslipCode || `#${item.id.substring(0, 8)}`}
                    </td>
                    <td>
                      <div className="psl-emp-cell">
                        <div className="emp-avatar-cell psl-emp-avatar">
                          {initials}
                        </div>
                        <div className="psl-emp-info">
                          <div className="psl-emp-name">
                            {item.employeeName}
                          </div>
                          <div
                            className="psl-emp-branch"
                            title={item.branchName}
                          >
                            <Building2 size={12} color="#94A3B8" className="psl-icon-shrink" />
                            <span className="psl-emp-branch-text">
                              {item.branchName}
                            </span>
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="psl-cell-center">
                      <span className="psl-period-badge">
                        {item.periodMonth.split('-').length === 2
                          ? `Tháng ${item.periodMonth.split('-')[1]}/${item.periodMonth.split('-')[0]}`
                          : item.periodMonth}
                      </span>
                    </td>
                    <td className="psl-cell-work">
                      {item.salaryType === 'HOURLY' ? (
                        <span>
                          <strong>{item.totalWorkHours}</strong> giờ
                        </span>
                      ) : (
                        <span>
                          <strong>{item.workedDays}</strong> công
                        </span>
                      )}
                    </td>
                    <td className="psl-cell-earnings">
                      {formatVND(item.totalEarnings)}
                    </td>
                    <td className="psl-cell-net">
                      {formatVND(item.netSalary)}
                    </td>
                    <td className="psl-cell-center">
                      {isPaid ? (
                        <span className="psl-status-paid">
                          Đã thanh toán
                        </span>
                      ) : isOwnerOrAdmin ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setPayingPayslip(item);
                          }}
                          className="psl-status-unpaid-btn"
                          title="Chưa thanh toán — Nhấn để chi trả phiếu lương này"
                        >
                          Chưa thanh toán
                        </button>
                      ) : (
                        <span className="psl-status-unpaid">
                          Chưa thanh toán
                        </span>
                      )}
                    </td>
                    <td className="psl-cell-paid-at">
                      {formatDate(item.paidAt)}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
        </div>

        <TablePagination
          currentPage={currentPage}
          pageSize={pageSize}
          totalItems={filteredPayslips.length}
          pageSizeOptions={[10, 20, 50]}
          onPageChange={setCurrentPage}
          onPageSizeChange={(newSize) => {
            setPageSize(newSize);
            setCurrentPage(1);
          }}
          itemLabel="phiếu lương"
          isLoading={isLoading}
        />
      </div>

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
        isOpen={!!advancingPayslip || !!payingPayslip}
        onClose={() => {
          setAdvancingPayslip(null);
          setPayingPayslip(null);
        }}
        mode={advancingPayslip ? 'advance' : 'pay'}
        payslip={advancingPayslip || payingPayslip}
        onPaymentSuccess={(completedMode) => {
          setAdvancingPayslip(null);
          setPayingPayslip(null);
          if (completedMode === 'advance') {
            showNotification(
              'success',
              'Tạm ứng lương thành công',
              'Đã ghi nhận khoản tạm ứng, cập nhật khấu trừ và tự động tạo phiếu chi Sổ quỹ.'
            );
          } else {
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
