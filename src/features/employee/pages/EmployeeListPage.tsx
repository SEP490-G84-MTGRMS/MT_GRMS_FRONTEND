import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  RotateCw,
  Search,
  Plus,
  ClipboardCheck,
  MoreHorizontal,
  Download,
  Clock,
  User,
  Trash2,
} from 'lucide-react';
import type { Employee, Branch, EmployeeStatus } from '../types';
import { employeeApi } from '../api/employeeApi';
import { scheduleApprovalApi } from '../api/scheduleApprovalApi';
import { matchesAnyVietnameseSearch } from '../lib/vietnamTime';
import { exportEmployeesToExcel } from '../lib/employeeExcelExporter';
import { useActiveBranchStore } from '../../../stores/useActiveBranchStore';
import {
  EmployeeFormModal,
  EmployeeDetailModal,
} from '../components/employee-list';
import { ApprovalRequestsModal } from '../components/approval-requests';
import { NotificationModal, ConfirmModal, TablePagination } from '../../../components/common';
import '../css/employee.css';
import '../css/pages/EmployeeListPage.css';

/** Định dạng số tiền sang chuỗi phân tách hàng nghìn theo chuẩn Việt Nam (`vi-VN`). */
const formatVND = (num?: number) => {
  if (num === undefined || num === null) return '0';
  return num.toLocaleString('vi-VN');
};

export interface EmployeeNotificationState {
  isOpen: boolean;
  type?: 'success' | 'error' | 'warning' | 'info';
  title: string;
  message: string | React.ReactNode;
  itemCode?: string;
}
/** Component trang Danh sách nhân viên, quản lý tìm kiếm, lọc, thêm/sửa/xóa, xuất Excel và duyệt yêu cầu. */
export const EmployeeListPage: React.FC = () => {
  const navigate = useNavigate();

  // State data
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [pendingRequestCount, setPendingRequestCount] = useState<number>(0);
  const [totalItems, setTotalItems] = useState<number>(0);
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Modals confirmation & notification
  const [employeeToDelete, setEmployeeToDelete] = useState<Employee | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [notification, setNotification] = useState<EmployeeNotificationState | null>(null);

  // Search input & Debounced filters
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const activeBranch = useActiveBranchStore((s) => s.activeBranch);

  useEffect(() => {
    setPage(1);
  }, [activeBranch?.id]);

  // Debounce search input
  const [debouncedKeyword, setDebouncedKeyword] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedKeyword(searchTerm);
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  // Load branches
  useEffect(() => {
    let isMounted = true;
    employeeApi.getBranches().then((bList) => {
      if (isMounted && bList && bList.length > 0) {
        setBranches(bList);
      }
    });
    return () => {
      isMounted = false;
    };
  }, []);

  /**
   * Tải danh sách nhân viên theo chi nhánh, trạng thái và từ khóa tìm kiếm.
   * - Không có từ khóa: phân trang trực tiếp phía Server.
   * - Có từ khóa: tải tối đa 1.000 bản ghi rồi lọc tiếng Việt không dấu phía Client trên 5 trường và tự cắt trang.
   */
  const fetchEmployees = useCallback(async () => {
    try {
      setIsLoading(true);
      setErrorMessage(null);

      // Chi nhánh được lấy từ StoreOwnerLayout (activeBranch)
      const currentBranchId =
        activeBranch && activeBranch.id && activeBranch.id !== 'ALL'
          ? activeBranch.id
          : undefined;

      const trimmedKeyword = debouncedKeyword.trim();
      const res = await employeeApi.getEmployeesPaged({
        branchId: currentBranchId,
        status: statusFilter !== 'all' ? statusFilter : undefined,
        page: trimmedKeyword ? 1 : page,
        pageSize: trimmedKeyword ? 1000 : pageSize,
      });

      const filteredItems = trimmedKeyword
        ? res.items.filter((emp) =>
            matchesAnyVietnameseSearch(
              [emp.fullName, emp.employeeCode, emp.phone, emp.citizenId, emp.email],
              trimmedKeyword
            )
          )
        : res.items;

      // Thứ tự Active trước / CreatedAt giảm dần đã được sắp xếp từ SQL (EmployeeRepository.GetPagedListAsync)
      if (trimmedKeyword) {
        const startIdx = (page - 1) * pageSize;
        setEmployees(filteredItems.slice(startIdx, startIdx + pageSize));
        setTotalItems(filteredItems.length);
      } else {
        setEmployees(filteredItems);
        setTotalItems(res.totalItems);
      }
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Không thể tải danh sách nhân viên.';
      setErrorMessage(msg);
    } finally {
      setIsLoading(false);
    }
  }, [debouncedKeyword, activeBranch, statusFilter, page, pageSize]);

  useEffect(() => {
    fetchEmployees();
  }, [fetchEmployees]);

  // Modals state
  const [showFormModal, setShowFormModal] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);
  const [selectedDetailEmployee, setSelectedDetailEmployee] = useState<Employee | null>(null);
  const [showApprovalModal, setShowApprovalModal] = useState(false);
  const [showActionDropdown, setShowActionDropdown] = useState(false);
  const actionDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    /** Đóng menu thao tác mở rộng khi người dùng bấm ra ngoài vùng dropdown. */
    const handleClickOutside = (event: MouseEvent) => {
      if (actionDropdownRef.current && !actionDropdownRef.current.contains(event.target as Node)) {
        setShowActionDropdown(false);
      }
    };
    if (showActionDropdown) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showActionDropdown]);

  // Selection
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  /** Chọn hoặc bỏ chọn toàn bộ nhân viên đang hiển thị trên trang hiện tại */
  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      setSelectedIds(employees.map((item) => item.id));
    } else {
      setSelectedIds([]);
    }
  };

  /** Bật/tắt chọn một dòng nhân viên (chặn nổi bọt sự kiện để không mở modal chi tiết) */
  const handleToggleSelect = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (selectedIds.includes(id)) {
      setSelectedIds(selectedIds.filter((item) => item !== id));
    } else {
      setSelectedIds([...selectedIds, id]);
    }
  };

  /** Mở modal tạo mới hồ sơ nhân viên với dữ liệu form trống */
  const handleCreateNew = () => {
    setEditingEmployee(null);
    setShowFormModal(true);
  };

  /**
   * Mở modal chỉnh sửa nhân viên: hiển thị ngay dữ liệu tóm tắt từ bảng,
   * đồng thời gọi `GET /api/employees/{id}` để nạp đầy đủ chi tiết (lương, phụ cấp, ngân hàng).
   */
  const handleEdit = async (emp: Employee) => {
    setEditingEmployee(emp);
    setShowFormModal(true);
    try {
      const fullDetail = await employeeApi.getEmployeeById(emp.id);
      setEditingEmployee(fullDetail);
    } catch (err) {
      console.warn('Lỗi khi tải thông tin chi tiết nhân viên để sửa:', err);
    }
  };

  /**
   * Callback sau khi lưu hồ sơ thành công từ `EmployeeFormModal`:
   * tải lại danh sách, đồng bộ modal chi tiết nếu đang mở, đóng modal (trừ chế độ Lưu & Thêm mới)
   * và hiển thị thông báo thành công hoặc cảnh báo khi bước tự cấp tài khoản thất bại.
   */
  const handleSaveEmployee = (savedEmp: Employee, isAddNew: boolean = false, warning?: string) => {
    fetchEmployees();

    if (selectedDetailEmployee?.id === savedEmp.id) {
      setSelectedDetailEmployee(savedEmp);
    }

    if (!isAddNew) {
      setShowFormModal(false);
      setEditingEmployee(null);
    }

    if (warning) {
      setNotification({
        isOpen: true,
        type: 'warning',
        title: 'Đã lưu nhân viên nhưng chưa cấp được tài khoản',
        message: `Hồ sơ nhân viên "${savedEmp.fullName}" đã được lưu vào hệ thống, nhưng tự động cấp tài khoản đăng nhập thất bại: ${warning} Vui lòng mở chi tiết nhân viên để cấp lại tài khoản.`,
        itemCode: savedEmp.employeeCode,
      });
      return;
    }

    if (!isAddNew) {
      setNotification({
        isOpen: true,
        type: 'success',
        title: 'Cập nhật nhân viên thành công',
        message: `Thông tin nhân viên "${savedEmp.fullName}" đã được cập nhật thành công vào hệ thống.`,
        itemCode: savedEmp.employeeCode,
      });
    } else {
      setNotification({
        isOpen: true,
        type: 'success',
        title: 'Thêm mới nhân viên thành công',
        message: `Hồ sơ nhân viên "${savedEmp.fullName}" đã được tạo mới thành công.`,
        itemCode: savedEmp.employeeCode,
      });
    }
  };

  /**
   * Chuyển đổi trạng thái làm việc của nhân viên (`active` ↔ `inactive`) qua `PATCH /api/employees/{id}/status`
   * và cập nhật tức thời UI (Backend tự đồng bộ khóa/mở tài khoản đăng nhập liên kết).
   */
  const handleToggleEmployeeStatus = async (employeeId: string) => {
    const currentEmp = employees.find((e) => e.id === employeeId) || selectedDetailEmployee;
    if (!currentEmp) return;
    const newStatus: EmployeeStatus = currentEmp.status === 'active' ? 'inactive' : 'active';
    try {
      await employeeApi.updateEmployeeStatus(employeeId, newStatus);
      setEmployees((prev) =>
        prev.map((e) => (e.id === employeeId ? { ...e, status: newStatus } : e))
      );
      if (selectedDetailEmployee?.id === employeeId) {
        setSelectedDetailEmployee({ ...selectedDetailEmployee, status: newStatus });
      }
      const lockAccountNote = currentEmp.userId
        ? newStatus === 'inactive'
          ? ' Tài khoản đăng nhập liên kết đã bị khóa.'
          : ' Tài khoản đăng nhập liên kết đã được mở khóa.'
        : '';
      setNotification({
        isOpen: true,
        type: 'success',
        title: 'Cập nhật trạng thái thành công',
        message: `Trạng thái của nhân viên "${currentEmp.fullName}" đã chuyển sang ${newStatus === 'active' ? 'Đang làm việc' : 'Tạm dừng hoạt động'}.${lockAccountNote}`,
        itemCode: currentEmp.employeeCode,
      });
    } catch (err: any) {
      setNotification({
        isOpen: true,
        type: 'error',
        title: 'Cập nhật trạng thái thất bại',
        message: err?.response?.data?.message || err?.message || 'Cập nhật trạng thái nhân viên thất bại.',
      });
    }
  };

  /**
   * Xử lý xác nhận xóa nhân viên (`DELETE /api/employees/{id}`):
   * - Nếu nhân viên đã có lịch làm việc hoặc phiếu lương (`action === 'deactivated'` hoặc `EMPLOYEE_HAS_WORK_HISTORY`):
   *   chuyển trạng thái sang `inactive` (Đã nghỉ) để bảo toàn lịch sử và thông báo cảnh báo.
   * - Nếu chưa có lịch sử: loại bỏ khỏi danh sách và thông báo xóa thành công.
   */
  const handleConfirmDeleteEmployee = async () => {
    if (!employeeToDelete) return;
    setIsDeleting(true);
    const target = employeeToDelete;
    try {
      const result = await employeeApi.deleteEmployee(target.id);
      setEmployeeToDelete(null);

      if (result.action === 'deactivated') {
        setEmployees((prev) =>
          prev.map((e) => (e.id === target.id ? { ...e, status: 'inactive' } : e))
        );
        if (selectedDetailEmployee?.id === target.id) {
          setSelectedDetailEmployee({ ...selectedDetailEmployee, status: 'inactive' });
        }
        await fetchEmployees();
        setNotification({
          isOpen: true,
          type: 'warning',
          title: 'Đã chuyển sang trạng thái Đã nghỉ',
          message:
            result.message ||
            `Nhân viên "${target.fullName}" đã có dữ liệu lịch làm việc hoặc phiếu lương nên hệ thống không xóa cứng, mà đã chuyển sang trạng thái "Đã nghỉ" (Ngừng làm việc).`,
          itemCode: target.employeeCode,
        });
      } else {
        setEmployees((prev) => prev.filter((e) => e.id !== target.id));
        setTotalItems((prev) => Math.max(0, prev - 1));
        setSelectedIds((prev) => prev.filter((id) => id !== target.id));
        if (selectedDetailEmployee?.id === target.id) {
          setSelectedDetailEmployee(null);
        }
        await fetchEmployees();
        setNotification({
          isOpen: true,
          type: 'success',
          title: 'Xóa nhân viên thành công',
          message: `Đã xóa nhân viên "${target.fullName}" khỏi hệ thống thành công.`,
          itemCode: target.employeeCode,
        });
      }
    } catch (err: any) {
      const errCode = err?.response?.data?.errorCode;
      if (errCode === 'EMPLOYEE_HAS_WORK_HISTORY') {
        setEmployeeToDelete(null);
        setEmployees((prev) =>
          prev.map((e) => (e.id === target.id ? { ...e, status: 'inactive' } : e))
        );
        if (selectedDetailEmployee?.id === target.id) {
          setSelectedDetailEmployee({ ...selectedDetailEmployee, status: 'inactive' });
        }
        await fetchEmployees();
        setNotification({
          isOpen: true,
          type: 'warning',
          title: 'Đã chuyển sang trạng thái Đã nghỉ',
          message:
            err?.response?.data?.message ||
            `Nhân viên "${target.fullName}" đã có dữ liệu lịch làm việc hoặc phiếu lương nên đã được chuyển sang trạng thái "Đã nghỉ".`,
          itemCode: target.employeeCode,
        });
      } else {
        setNotification({
          isOpen: true,
          type: 'error',
          title: 'Xóa nhân viên thất bại',
          message: err?.response?.data?.message || err?.message || 'Có lỗi xảy ra khi xóa nhân viên.',
        });
      }
    } finally {
      setIsDeleting(false);
    }
  };

  /** Đếm số lượng đơn yêu cầu phê duyệt đang ở trạng thái Pending theo chi nhánh để hiển thị badge */
  const fetchPendingApprovalCount = useCallback(async () => {
    try {
      const branchParam = activeBranch && activeBranch.id !== 'ALL' ? activeBranch.id : undefined;
      const res = await scheduleApprovalApi.getPendingRequests(branchParam);
      setPendingRequestCount(res.total ?? res.items.length);
    } catch {
      // Giữ nguyên số lượng hiện tại nếu lỗi mạng tạm thời
    }
  }, [activeBranch]);

  useEffect(() => {
    fetchPendingApprovalCount();
  }, [fetchPendingApprovalCount]);

  /**
   * Xuất toàn bộ danh sách nhân viên khớp bộ lọc hiện tại ra file Excel (`.xlsx`),
   * ưu tiên sắp xếp nhân viên đang làm việc (`active`) lên đầu.
   */
  const handleExportExcel = async () => {
    setShowActionDropdown(false);
    try {
      const currentBranchId =
        activeBranch && activeBranch.id && activeBranch.id !== 'ALL'
          ? activeBranch.id
          : undefined;

      const trimmedKeyword = (searchTerm || debouncedKeyword).trim();
      const res = await employeeApi.getEmployeesPaged({
        branchId: currentBranchId,
        status: statusFilter !== 'all' ? statusFilter : undefined,
        page: 1,
        pageSize: 10000,
      });

      const filteredItems = trimmedKeyword
        ? res.items.filter((emp) =>
            matchesAnyVietnameseSearch(
              [emp.fullName, emp.employeeCode, emp.phone, emp.citizenId, emp.email],
              trimmedKeyword
            )
          )
        : res.items;

      const sortedItems = [...filteredItems].sort((a, b) => {
        const aActive = a.status === 'active' ? 0 : 1;
        const bActive = b.status === 'active' ? 0 : 1;
        return aActive - bActive;
      });

      if (sortedItems.length === 0) {
        setNotification({
          isOpen: true,
          type: 'warning',
          title: 'Không có dữ liệu',
          message: 'Không có nhân viên nào phù hợp với bộ lọc hiện tại để xuất file Excel.',
        });
        return;
      }

      const statusLabel =
        statusFilter === 'active'
          ? 'Đang làm việc'
          : statusFilter === 'inactive'
            ? 'Đã nghỉ việc'
            : 'Tất cả trạng thái';

      await exportEmployeesToExcel(sortedItems, {
        branchName: activeBranch?.name,
        statusLabel,
      });

      setNotification({
        isOpen: true,
        type: 'success',
        title: 'Xuất Excel thành công',
        message: `Đã xuất danh sách ${sortedItems.length} nhân viên ra file Excel (.xlsx).`,
      });
    } catch (err: any) {
      setNotification({
        isOpen: true,
        type: 'error',
        title: 'Xuất Excel thất bại',
        message: err?.response?.data?.message || err?.message || 'Không thể xuất file Excel danh sách nhân viên.',
      });
    }
  };

  /** Kích hoạt tìm kiếm ngay lập tức khi người dùng nhấn Enter (bỏ qua độ trễ debounce) */
  const handleSearchEnter = () => {
    setDebouncedKeyword(searchTerm);
    setPage(1);
  };

  /** Xóa nhanh từ khóa tìm kiếm và đưa danh sách về trang 1 */
  const handleClearSearch = () => {
    setSearchTerm('');
    setDebouncedKeyword('');
    setPage(1);
  };

  /** Thay đổi bộ lọc trạng thái làm việc (`all` / `active` / `inactive`) và reset về trang 1 */
  const handleStatusFilterChange = (nextStatus: 'all' | 'active' | 'inactive') => {
    setStatusFilter(nextStatus);
    setPage(1);
  };

  /** Đặt lại toàn bộ bộ lọc tìm kiếm, trạng thái và phân trang về mặc định */
  const handleResetFilters = () => {
    setSearchTerm('');
    setDebouncedKeyword('');
    setStatusFilter('all');
    setPage(1);
  };

  const hasActiveFilters = Boolean(searchTerm.trim()) || statusFilter !== 'all';

  return (
    <div className="emp-page-container">
      {/* ─── TITLE BAR ─── */}
      <div style={{ marginBottom: 16 }}>
        <h2 className="emp-header-title" style={{ margin: 0 }}>
          <span>Danh sách nhân viên</span>
        </h2>
      </div>

      {/* ─── TOP FILTER BAR ─── */}
      <div className="elv-toolbar">
        <div className="elv-filter-row">
          {/* 1. Thanh tìm kiếm */}
          <div className="emp-search-box elv-search-box">
            <span className="emp-search-icon">
              <Search size={16} />
            </span>
            <input
              type="text"
              placeholder="Tìm theo mã, tên, SĐT nhân viên..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  handleSearchEnter();
                }
              }}
              className={searchTerm ? 'elv-search-input elv-search-input--has-clear' : 'elv-search-input'}
            />
            {searchTerm && (
              <button
                type="button"
                onClick={handleClearSearch}
                className="elv-search-clear-btn"
                title="Xóa tìm kiếm"
              >
                &times;
              </button>
            )}
          </div>

          {/* 2. Lọc Trạng thái (Dropdown) */}
          <div className="elv-status-filter">
            <select
              className="emp-form-select elv-status-select"
              value={statusFilter}
              onChange={(e) => handleStatusFilterChange(e.target.value as 'all' | 'active' | 'inactive')}
            >
              <option value="all">Tất cả trạng thái</option>
              <option value="active">Đang làm việc</option>
              <option value="inactive">Đã nghỉ</option>
            </select>
          </div>

          {/* 3. Nút Đặt lại bộ lọc */}
          <button
            type="button"
            disabled={!hasActiveFilters}
            onClick={handleResetFilters}
            className={`elv-reset-btn ${hasActiveFilters ? 'elv-reset-btn--active' : 'elv-reset-btn--disabled'}`}
            title="Xóa toàn bộ bộ lọc và từ khóa"
          >
            <RotateCw size={13} />
            <span>Đặt lại bộ lọc</span>
          </button>
        </div>

        {/* Nhóm nút thao tác chính và menu mở rộng */}
        <div className="emp-header-actions">
          <button type="button" className="emp-btn emp-btn-primary" onClick={handleCreateNew}>
            <Plus size={16} />
            <span>Nhân viên</span>
          </button>

          <button
            type="button"
            className="emp-btn emp-btn-secondary emp-approval-btn"
            onClick={() => setShowApprovalModal(true)}
          >
            <ClipboardCheck size={16} />
            <span>Duyệt yêu cầu</span>
            {pendingRequestCount > 0 && (
              <span className="emp-pending-badge">{pendingRequestCount}</span>
            )}
          </button>

          {/* Menu thao tác mở rộng (Xuất Excel, Cấu hình ca) */}
          <div ref={actionDropdownRef} className="elv-action-dropdown">
            <button
              type="button"
              className="emp-btn emp-btn-secondary elv-more-btn"
              onClick={() => setShowActionDropdown(!showActionDropdown)}
            >
              <MoreHorizontal size={18} />
            </button>

            {showActionDropdown && (
              <div className="elv-action-menu">
                <button
                  type="button"
                  className="elv-action-menu-item"
                  onClick={handleExportExcel}
                >
                  <Download size={15} />
                  <span>Xuất file Excel</span>
                </button>
                <button
                  type="button"
                  className="elv-action-menu-item elv-action-menu-item--divided"
                  onClick={() => {
                    navigate('/store-owner/employees/shifts');
                    setShowActionDropdown(false);
                  }}
                >
                  <Clock size={15} color="#0F766E" />
                  <span>Cấu hình ca</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Error Alert Banner if fetch fails */}
      {errorMessage && (
        <div
          style={{
            margin: '0 0 16px',
            padding: '12px 16px',
            backgroundColor: '#FEE2E2',
            border: '1px solid #FCA5A5',
            color: '#B91C1C',
            borderRadius: 8,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: 13,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <AlertTriangle size={18} />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => fetchEmployees()}
            style={{
              background: '#FFFFFF',
              border: '1px solid #F87171',
              color: '#B91C1C',
              borderRadius: 6,
              padding: '4px 10px',
              fontSize: 12,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
            }}
          >
            <RotateCw size={12} />
            Thử lại
          </button>
        </div>
      )}

      {/* ─── FULL-WIDTH TABLE CONTAINER ─── */}
      <div className="emp-table-container elv-table-container">
        <div className="emp-table-scroll supplier-table-scroll-container">
          <table className="emp-table elv-table">
            <colgroup>
              <col className="elv-col-checkbox" />
              <col className="elv-col-avatar" />
              <col className="elv-col-code" />
              <col className="elv-col-name" />
              <col className="elv-col-branch" />
              <col className="elv-col-phone" />
              <col className="elv-col-debt" />
              <col className="elv-col-status" />
              <col className="elv-col-action" />
            </colgroup>
            <thead>
              <tr>
                <th className="elv-cell-center">
                  <input
                    type="checkbox"
                    onChange={handleSelectAll}
                    checked={employees.length > 0 && selectedIds.length === employees.length}
                    className="elv-checkbox"
                  />
                </th>
                <th className="elv-cell-center"></th>
                <th>Mã NV</th>
                <th>Tên nhân viên</th>
                <th>Chi nhánh</th>
                <th>Số điện thoại</th>
                <th className="align-right">Tạm ứng</th>
                <th>Trạng thái</th>
                <th className="elv-cell-center">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={9} className="elv-state-cell elv-state-cell--loading">
                    <div className="elv-loading-inline">
                      <RotateCw className="emp-spin-icon" size={18} />
                      <span>Đang tải danh sách nhân viên từ máy chủ...</span>
                    </div>
                  </td>
                </tr>
              ) : employees.length ? (
                employees.map((emp) => (
                  <tr
                    key={emp.id}
                    onClick={() => setSelectedDetailEmployee(emp)}
                    title="Nhấn để xem chi tiết nhân viên 360 độ"
                  >
                    <td
                      className="elv-cell-center"
                      onClick={(e) => handleToggleSelect(emp.id, e)}
                    >
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(emp.id)}
                        onChange={() => { }}
                        className="elv-checkbox"
                      />
                    </td>
                    <td className="elv-cell-center">
                      <div className="emp-avatar-cell">
                        {emp.avatarUrl ? (
                          <img src={emp.avatarUrl} alt={emp.fullName} />
                        ) : (
                          <User size={18} color="#64748B" />
                        )}
                      </div>
                    </td>
                    <td className="elv-code-cell">{emp.employeeCode}</td>
                    <td>
                      <div className="emp-name-badge">
                        <span>{emp.fullName}</span>
                        {emp.hasWarning && (
                          <span className="emp-warning-icon" title="Có cảnh báo">
                            <AlertTriangle size={14} color="#F59E0B" />
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="elv-branch-cell">{emp.salaryBranchName || 'Chưa gán'}</td>
                    <td className="elv-phone-cell">{emp.phone}</td>
                    <td className="align-right">
                      <span className={`emp-debt-value ${emp.debtAmount === 0 ? 'zero' : ''}`}>
                        {formatVND(emp.debtAmount)}
                      </span>
                    </td>
                    <td>
                      <span
                        className={`emp-status-pill ${emp.status === 'active' ? 'active' : 'inactive'}`}
                      >
                        {emp.status === 'active' ? 'Đang làm việc' : 'Đã nghỉ'}
                      </span>
                    </td>
                    <td
                      className="elv-cell-center"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        className="elv-delete-btn"
                        title={`Xóa nhân viên ${emp.fullName}`}
                        onClick={() => setEmployeeToDelete(emp)}
                      >
                        <Trash2 size={16} />
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={9} className="elv-state-cell elv-state-cell--empty">
                    <p className="elv-empty-title">
                      Không tìm thấy nhân viên nào phù hợp với bộ lọc hiện tại
                    </p>
                    <p className="elv-empty-subtitle">
                      Thử thay đổi từ khóa tìm kiếm hoặc đặt lại bộ lọc chi nhánh / trạng thái.
                    </p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Thanh phân trang chuẩn dùng chung của hệ thống */}
        <TablePagination
          currentPage={page}
          pageSize={pageSize}
          totalItems={totalItems}
          pageSizeOptions={[10, 20, 50]}
          onPageChange={(newPage) => setPage(newPage)}
          onPageSizeChange={(newSize) => {
            setPageSize(newSize);
            setPage(1);
          }}
          itemLabel="nhân viên"
          isLoading={isLoading}
        />
      </div>

      {/* ─── MODALS ─── */}
      <EmployeeFormModal
        isOpen={showFormModal}
        onClose={() => {
          setShowFormModal(false);
          setEditingEmployee(null);
        }}
        employee={editingEmployee}
        onSave={handleSaveEmployee}
        branches={branches}
        existingEmployees={employees}
      />

      <EmployeeDetailModal
        isOpen={!!selectedDetailEmployee}
        onClose={() => setSelectedDetailEmployee(null)}
        employee={selectedDetailEmployee}
        onEdit={(emp) => {
          setSelectedDetailEmployee(null);
          handleEdit(emp);
        }}
        onToggleStatus={handleToggleEmployeeStatus}
        onDelete={(empId) => {
          const target =
            employees.find((e) => e.id === empId) || selectedDetailEmployee;
          if (target) {
            setEmployeeToDelete(target);
          }
        }}
      />

      <ApprovalRequestsModal
        isOpen={showApprovalModal}
        onClose={() => setShowApprovalModal(false)}
        branchId={
          activeBranch && activeBranch.id !== 'ALL'
            ? activeBranch.id
            : undefined
        }
        onSuccess={() => {
          fetchPendingApprovalCount();
          setNotification({
            isOpen: true,
            type: 'success',
            title: 'Đã xử lý yêu cầu',
            message: 'Trạng thái phiếu yêu cầu đã được cập nhật vào hệ thống.',
          });
        }}
      />

      <ConfirmModal
        isOpen={Boolean(employeeToDelete)}
        onClose={() => setEmployeeToDelete(null)}
        onConfirm={handleConfirmDeleteEmployee}
        title="Xác nhận xóa nhân viên"
        itemName={employeeToDelete?.fullName}
        itemCode={employeeToDelete?.employeeCode}
        message={
          <>
            <p style={{ margin: 0 }}>
              Bạn có chắc chắn muốn xóa nhân viên <b>"{employeeToDelete?.fullName}"</b> khỏi hệ thống? Thao tác này sẽ ẩn nhân viên khỏi danh sách làm việc.
            </p>
            <p style={{ margin: '10px 0 0', fontSize: 12.5, color: '#B45309', backgroundColor: '#FEF3C7', padding: '8px 12px', borderRadius: 6, lineHeight: 1.5 }}>
              ⚠️ <b>Lưu ý:</b> Nếu nhân viên đã phát sinh lịch làm việc hoặc phiếu lương, hệ thống sẽ <b>không xóa cứng</b> mà tự động chuyển trạng thái nhân viên sang <b>"Đã nghỉ" (Ngừng làm việc)</b> để bảo toàn lịch sử dữ liệu.
            </p>
          </>
        }
        isLoading={isDeleting}
        confirmText="Đồng ý xóa"
        cancelText="Hủy bỏ"
      />

      {notification && (
        <NotificationModal
          isOpen={notification.isOpen}
          onClose={() => setNotification(null)}
          type={notification.type}
          title={notification.title}
          message={notification.message}
          itemCode={notification.itemCode}
        />
      )}
    </div>
  );
};
