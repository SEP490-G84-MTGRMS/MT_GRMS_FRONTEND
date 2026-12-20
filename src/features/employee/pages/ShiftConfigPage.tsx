/**
 * Trang Quản lý Cấu hình Ca làm việc & Chính sách Chấm công (`ShiftConfigPage`).
 * Quản lý trạng thái, bộ lọc, đồng bộ chi nhánh, phân trang, bật/tắt trạng thái, xóa ca
 * và điều phối 4 modal: `ShiftConfigModal`, `ConfirmModal`, `AttendanceConfigModal`, `NotificationModal`.
 */
import React, { useState, useEffect, useCallback } from 'react';
import {
  AlertTriangle,
  Search,
  Plus,
  RotateCw,
  Sliders,
  Clock,
  Edit2,
  Trash2,
} from 'lucide-react';
import type { Branch } from '../types';
import { employeeApi } from '../api/employeeApi';
import { shiftConfigApi, type ShiftConfigDto } from '../api/shiftConfigApi';
import { matchesAnyVietnameseSearch } from '../lib/vietnamTime';
import { ConfirmModal, NotificationModal, TablePagination } from '../../../components/common';
import { useActiveBranchStore } from '../../../stores/useActiveBranchStore';
import {
  ShiftConfigModal,
  AttendanceConfigModal,
} from '../components/shift-config';
import { calculateShiftDuration, formatTimeHHmm } from '../components/shift-config/shared/shiftTimeUtils';
import '../css/employee.css';
import '../css/pages/ShiftConfigPage.css';

/**
 * Kiểu giá trị bộ lọc trạng thái hoạt động của ca làm việc trên thanh công cụ.
 * - `'all'`: Tất cả trạng thái.
 * - `'active'`: Chỉ các ca đang hoạt động.
 * - `'inactive'`: Chỉ các ca đã ngừng hoạt động.
 */
export type ShiftStatusFilter = 'all' | 'active' | 'inactive';

/** Trạng thái hiển thị modal thông báo kết quả thao tác trên trang Cấu hình ca làm việc. */
export interface ShiftNotificationState {
  isOpen: boolean;
  type?: 'success' | 'error' | 'warning' | 'info';
  title: string;
  message: string | React.ReactNode;
}

/** Component trang Cấu hình ca làm việc, quản lý danh sách ca mẫu, trạng thái hoạt động và chính sách chấm công. */
export const ShiftConfigPage: React.FC = () => {
  const [shifts, setShifts] = useState<ShiftConfigDto[]>([]);
  const [allBranchShifts, setAllBranchShifts] = useState<ShiftConfigDto[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Bộ lọc & phân trang
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState<ShiftStatusFilter>('all');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);
  const [totalItems, setTotalItems] = useState<number>(0);

  // Đồng bộ chi nhánh đang chọn từ thanh điều hướng
  const activeBranch = useActiveBranchStore((s) => s.activeBranch);

  useEffect(() => {
    setCurrentPage(1);
  }, [activeBranch?.id]);

  // Modal state
  const [showFormModal, setShowFormModal] = useState(false);
  const [editingShift, setEditingShift] = useState<ShiftConfigDto | null>(null);
  const [deletingShift, setDeletingShift] = useState<ShiftConfigDto | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showAttendanceConfigModal, setShowAttendanceConfigModal] = useState(false);
  const [notification, setNotification] = useState<ShiftNotificationState | null>(null);

  // Tải danh sách chi nhánh
  useEffect(() => {
    employeeApi
      .getBranches()
      .then((bList) => {
        setBranches(bList || []);
      })
      .catch((err) => {
        console.error('Lỗi tải danh sách chi nhánh:', err);
      });
  }, []);

  /**
   * Tải song song danh sách ca làm việc phân trang và danh sách đầy đủ ca của chi nhánh
   * (phục vụ validate trùng ca); tự lọc tiếng Việt không dấu phía Client khi có từ khóa.
   */
  const fetchShifts = useCallback(async () => {
    try {
      setIsLoading(true);
      setErrorMessage(null);

      // Bước 1: Chuẩn hóa tham số trạng thái/chi nhánh và gọi song song API phân trang cùng danh sách đầy đủ của chi nhánh
      const statusParam =
        filterStatus === 'active' ? true : filterStatus === 'inactive' ? false : undefined;
      const branchIdParam = activeBranch && activeBranch.id !== 'ALL' ? activeBranch.id : undefined;

      const trimmedKeyword = appliedSearch.trim();
      const [pagedResult, fullBranchList] = await Promise.all([
        shiftConfigApi.getShiftConfigsPaged({
          branchId: branchIdParam,
          isActive: statusParam,
          page: trimmedKeyword ? 1 : currentPage,
          pageSize: trimmedKeyword ? 1000 : pageSize,
        }),
        shiftConfigApi.getShiftConfigsByBranch(branchIdParam),
      ]);

      // Bước 2: Lưu danh sách đầy đủ ca của chi nhánh để phục vụ kiểm tra trùng ca trong ShiftConfigModal
      setAllBranchShifts(fullBranchList);

      // Bước 3: Nếu có từ khóa, lọc không dấu tiếng Việt và cắt trang phía Client; ngược lại dùng trực tiếp dữ liệu Server
      const rawItems = pagedResult.items || [];
      if (trimmedKeyword) {
        const matchedItems = rawItems.filter((s) =>
          matchesAnyVietnameseSearch([s.shiftCode, s.shiftName], trimmedKeyword)
        );
        const startIdx = (currentPage - 1) * pageSize;
        setShifts(matchedItems.slice(startIdx, startIdx + pageSize));
        setTotalItems(matchedItems.length);
      } else {
        setShifts(rawItems);
        setTotalItems(pagedResult.totalItems || 0);
      }
    } catch (err: any) {
      console.error('Lỗi tải ca làm việc:', err);
      setErrorMessage(
        err?.response?.data?.message || err?.message || 'Không thể tải danh sách cấu hình ca làm việc.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [appliedSearch, activeBranch, filterStatus, currentPage, pageSize]);

  useEffect(() => {
    fetchShifts();
  }, [fetchShifts]);

  /** Áp dụng từ khóa tìm kiếm ca khi nhấn Enter hoặc bấm Tìm kiếm */
  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAppliedSearch(searchInput.trim());
    setCurrentPage(1);
  };

  /** Xóa nhanh từ khóa tìm kiếm ca và đưa về trang 1 */
  const handleClearSearch = () => {
    setSearchInput('');
    setAppliedSearch('');
    setCurrentPage(1);
  };

  /** Thay đổi bộ lọc trạng thái hoạt động của ca và đưa về trang 1 */
  const handleStatusFilterChange = (status: ShiftStatusFilter) => {
    setFilterStatus(status);
    setCurrentPage(1);
  };

  /** Đặt lại từ khóa, trạng thái lọc và phân trang về mặc định */
  const handleResetFilters = () => {
    setSearchInput('');
    setAppliedSearch('');
    setFilterStatus('all');
    setCurrentPage(1);
  };

  /** Đổi số bản ghi trên mỗi trang và quay về trang 1 */
  const handlePageSizeChange = (newSize: number) => {
    setPageSize(newSize);
    setCurrentPage(1);
  };

  /** Mở `ShiftConfigModal` ở chế độ tạo ca mẫu mới */
  const handleOpenCreate = () => {
    setEditingShift(null);
    setShowFormModal(true);
  };

  /** Mở `ShiftConfigModal` ở chế độ chỉnh sửa ca mẫu đã chọn */
  const handleOpenEdit = (shift: ShiftConfigDto) => {
    setEditingShift(shift);
    setShowFormModal(true);
  };

  /** Đóng `ShiftConfigModal` và xóa dữ liệu ca đang sửa */
  const handleCloseFormModal = () => {
    setShowFormModal(false);
    setEditingShift(null);
  };

  /** Callback sau khi lưu ca thành công: tải lại danh sách và hiển thị thông báo kết quả */
  const handleShiftSaved = async (savedShift?: ShiftConfigDto) => {
    const isEdit = Boolean(editingShift);
    const shiftName = savedShift?.shiftName || editingShift?.shiftName || '';
    await fetchShifts();
    setNotification({
      isOpen: true,
      type: 'success',
      title: isEdit ? 'Cập nhật thành công' : 'Tạo ca thành công',
      message: isEdit
        ? `Đã cập nhật ca làm việc "${shiftName}" thành công.`
        : `Đã tạo ca làm việc "${shiftName}" thành công.`,
    });
  };

  /** Bật/tắt trạng thái hoạt động (`isActive`) của ca mẫu qua `PATCH /api/shift-configs/{id}/status` */
  const handleToggleStatus = async (shift: ShiftConfigDto) => {
    try {
      // Bước 1: Xác định trạng thái đích và gọi API cập nhật trạng thái hoạt động của ca
      const nextStatus = !shift.isActive;
      await shiftConfigApi.updateShiftConfigStatus(shift.id, nextStatus);
      // Bước 2: Đồng bộ trạng thái mới lên bảng và hiển thị thông báo thành công
      setShifts((prev) =>
        prev.map((item) => (item.id === shift.id ? { ...item, isActive: nextStatus } : item))
      );
      setNotification({
        isOpen: true,
        type: 'success',
        title: 'Cập nhật thành công',
        message: `Đã ${nextStatus ? 'kích hoạt' : 'tạm ngưng'} ca làm việc "${shift.shiftName}".`,
      });
    } catch (err: any) {
      setNotification({
        isOpen: true,
        type: 'error',
        title: 'Cập nhật thất bại',
        message: err?.response?.data?.message || err?.message || 'Không thể cập nhật trạng thái ca.',
      });
    }
  };

  /** Xác nhận xóa ca làm việc qua `DELETE /api/shift-configs/{id}` và tải lại bảng */
  const handleConfirmDelete = async () => {
    if (!deletingShift) return;
    const deletedName = deletingShift.shiftName;
    try {
      // Bước 1: Gọi API xóa mềm cấu hình ca làm việc
      setIsDeleting(true);
      await shiftConfigApi.deleteShiftConfig(deletingShift.id);
      // Bước 2: Đóng modal xác nhận, tải lại danh sách ca và thông báo xóa thành công
      setDeletingShift(null);
      await fetchShifts();
      setNotification({
        isOpen: true,
        type: 'success',
        title: 'Xóa ca thành công',
        message: `Đã xóa ca làm việc "${deletedName}" khỏi hệ thống.`,
      });
    } catch (err: any) {
      console.error('Lỗi xóa ca làm việc:', err);
      setDeletingShift(null);
      setNotification({
        isOpen: true,
        type: 'error',
        title: 'Xóa ca thất bại',
        message: err?.response?.data?.message || err?.message || 'Không thể xóa ca làm việc.',
      });
    } finally {
      setIsDeleting(false);
    }
  };

  /** Callback sau khi lưu chính sách chấm công chi nhánh thành công */
  const handleAttendancePolicySaved = (branchId: string) => {
    const branchName = branches.find((b) => b.id === branchId)?.name || 'Chi nhánh';
    setNotification({
      isOpen: true,
      type: 'success',
      title: 'Lưu cài đặt thành công',
      message: `Đã cập nhật các thiết lập chấm công cho ${branchName} thành công.`,
    });
  };

  /** Ánh xạ danh sách `branchIds` của ca mẫu sang tên các chi nhánh áp dụng để hiển thị trên bảng */
  const getBranchNamesDisplay = useCallback(
    (shift: ShiftConfigDto): string[] => {
      const ids = shift.branchIds && shift.branchIds.length > 0 ? shift.branchIds : [shift.branchId];
      return ids.map((id) => {
        const b = branches.find((item) => (item.id || '').toLowerCase() === (id || '').toLowerCase());
        return b ? b.name : shift.branchName || 'Chi nhánh';
      });
    },
    [branches]
  );

  const defaultBranchId =
    activeBranch && activeBranch.id !== 'ALL' ? activeBranch.id : branches[0]?.id;

  /** Cờ xác định có ít nhất một điều kiện lọc/tìm kiếm đang bật để kích hoạt nút Đặt lại */
  const hasActiveFilters =
    Boolean(searchInput.trim() || appliedSearch.trim()) || filterStatus !== 'all';

  return (
    <div className="emp-page-container">
      {/* Header tiêu đề trang */}
      <div className="emp-page-header">
        <h2 className="emp-header-title">
          <span>Cấu hình ca làm việc</span>
        </h2>
      </div>

      {/* Thanh công cụ & bộ lọc */}
      <div className="scl-toolbar">
        <div className="scl-filters">
          {/* 1. Ô tìm kiếm theo tên/mã ca làm việc */}
          <form onSubmit={handleSearchSubmit} className="emp-search-form">
            <div className="emp-search-box scl-search-box">
              <span className="emp-search-icon">
                <Search size={16} />
              </span>
              <input
                type="text"
                placeholder="Tìm theo ca làm việc..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className={`scl-search-input${searchInput ? ' scl-search-input--has-value' : ''}`}
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={handleClearSearch}
                  className="scl-search-clear"
                  title="Xóa tìm kiếm"
                >
                  &times;
                </button>
              )}
            </div>
            <button type="submit" className="emp-btn emp-btn-secondary emp-search-submit-btn">
              <Search size={14} />
              <span>Tìm kiếm</span>
            </button>
          </form>

          {/* 2. Dropdown lọc trạng thái hoạt động */}
          <div className="scl-status-wrap">
            <select
              className="emp-form-select scl-status-select"
              value={filterStatus}
              onChange={(e) => handleStatusFilterChange(e.target.value as ShiftStatusFilter)}
            >
              <option value="all">Tất cả hoạt động</option>
              <option value="active">Đang hoạt động</option>
              <option value="inactive">Ngừng hoạt động</option>
            </select>
          </div>

          {/* 4. Nút Đặt lại bộ lọc */}
          <button
            type="button"
            disabled={!hasActiveFilters}
            onClick={handleResetFilters}
            className={`scl-reset-btn${hasActiveFilters ? ' scl-reset-btn--active' : ''}`}
            title="Xóa toàn bộ bộ lọc và từ khóa"
          >
            <RotateCw size={13} />
            <span>Đặt lại bộ lọc</span>
          </button>
        </div>

        {/* Nhóm nút thao tác chính: Thêm ca làm việc & Cài đặt chấm công */}
        <div className="emp-header-actions">
          <button
            type="button"
            className="emp-btn emp-btn-primary scl-primary-btn"
            onClick={handleOpenCreate}
          >
            <Plus size={16} />
            <span>Thêm ca làm việc</span>
          </button>
          <button
            type="button"
            className="emp-btn emp-btn-secondary scl-config-btn"
            onClick={() => setShowAttendanceConfigModal(true)}
          >
            <Sliders size={16} />
            <span>Cài đặt chấm công</span>
          </button>
        </div>
      </div>

      {/* Thông báo lỗi tải danh sách */}
      {errorMessage && (
        <div
          style={{
            padding: '12px 16px',
            background: '#FEF2F2',
            border: '1px solid #FCA5A5',
            borderRadius: 8,
            color: '#B91C1C',
            marginBottom: 16,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <AlertTriangle size={18} />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={fetchShifts}
            style={{
              background: '#FFFFFF',
              border: '1px solid #FCA5A5',
              borderRadius: 6,
              padding: '4px 10px',
              fontSize: 12,
              cursor: 'pointer',
              color: '#B91C1C',
            }}
          >
            Thử lại
          </button>
        </div>
      )}

      {/* Bảng danh sách ca làm việc + phân trang */}
      <div className="emp-table-container">
        {isLoading ? (
          /* Trạng thái đang tải dữ liệu */
          <div className="scl-loading">
            <RotateCw size={32} className="spin-icon scl-loading-icon" />
            <div>Đang tải danh sách ca làm việc...</div>
          </div>
        ) : totalItems === 0 ? (
          /* Trạng thái danh sách trống kèm nút CTA thêm ca nhanh */
          <div className="emp-empty-state scl-empty-state">
            <Clock size={48} color="#94A3B8" className="scl-empty-icon" />
            <h4 className="scl-empty-title">
              Không tìm thấy ca làm việc nào
            </h4>
            <button
              type="button"
              className="emp-btn emp-btn-primary scl-empty-cta"
              onClick={handleOpenCreate}
            >
              <Plus size={16} />
              <span>Thêm ca làm việc</span>
            </button>
          </div>
        ) : (
          /* Bảng dữ liệu 7 cột danh sách ca làm việc */
          <table className="emp-table">
            <thead>
              <tr>
                <th className="scl-col-stt">STT</th>
                <th className="scl-col-name">Ca làm việc</th>
                <th className="scl-col-time">Thời gian</th>
                <th className="scl-col-duration">Tổng giờ làm việc</th>
                <th className="scl-col-branch">Chi nhánh làm việc</th>
                <th className="scl-col-status">Hoạt động</th>
                <th className="align-right scl-col-actions">
                  Thao tác
                </th>
              </tr>
            </thead>
            <tbody>
              {shifts.map((s, index) => {
                const stt = (currentPage - 1) * pageSize + index + 1;
                const branchNames = getBranchNamesDisplay(s);
                const durText = `${s.durationHours || calculateShiftDuration(s.startTime, s.endTime).hours}h`;

                return (
                  <tr key={s.id} onClick={() => handleOpenEdit(s)}>
                    {/* 1. STT */}
                    <td className="scl-cell-stt">{stt}</td>

                    {/* 2. Ca làm việc */}
                    <td>
                      <span className="scl-shift-name">
                        {s.shiftName}
                      </span>
                    </td>

                    {/* 3. Thời gian */}
                    <td>
                      <div className="scl-time-wrap">
                        <Clock size={14} color="#64748B" />
                        <span>
                          {formatTimeHHmm(s.startTime)} - {formatTimeHHmm(s.endTime)}
                        </span>
                      </div>
                    </td>

                    {/* 4. Tổng giờ làm việc */}
                    <td>
                      <span className="scl-duration">{durText}</span>
                    </td>

                    {/* 5. Chi nhánh làm việc */}
                    <td className="scl-cell-branch">
                      <span
                        title={branchNames.join(', ')}
                        className="scl-branch-text"
                      >
                        {branchNames.length > 0 ? branchNames.join(', ') : '---'}
                      </span>
                    </td>

                    {/* 6. Hoạt động (Switch / Toggle - chặn nổi bọt click để không mở modal Sửa) */}
                    <td className="scl-cell-status" onClick={(e) => e.stopPropagation()}>
                      <label className="scl-switch">
                        <input
                          type="checkbox"
                          checked={s.isActive}
                          onChange={() => handleToggleStatus(s)}
                          className="scl-switch-input"
                        />
                        <span
                          className={`scl-switch-track${s.isActive ? ' scl-switch-track--active' : ''}`}
                        >
                          <span
                            className={`scl-switch-thumb${s.isActive ? ' scl-switch-thumb--active' : ''}`}
                          />
                        </span>
                      </label>
                    </td>

                    {/* 7. Thao tác (Sửa / Xóa - chặn nổi bọt click dòng) */}
                    <td className="align-right" onClick={(e) => e.stopPropagation()}>
                      <div className="scl-actions">
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(s)}
                          className="scl-action-btn scl-action-btn--edit"
                          title="Chỉnh sửa ca"
                        >
                          <Edit2 size={14} />
                        </button>

                        <button
                          type="button"
                          onClick={() => setDeletingShift(s)}
                          className="scl-action-btn scl-action-btn--delete"
                          title="Xóa ca"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}

        {/* Thanh phân trang */}
        {!isLoading && totalItems > 0 && (
          <TablePagination
            currentPage={currentPage}
            pageSize={pageSize}
            totalItems={totalItems}
            pageSizeOptions={[10, 20, 50]}
            onPageChange={setCurrentPage}
            onPageSizeChange={handlePageSizeChange}
            itemLabel="ca làm việc"
            isLoading={isLoading}
          />
        )}
      </div>

      {/* Modal Tạo mới / Chỉnh sửa ca làm việc */}
      <ShiftConfigModal
        isOpen={showFormModal}
        onClose={handleCloseFormModal}
        branchId={defaultBranchId}
        branches={branches}
        shiftToEdit={editingShift}
        existingShifts={allBranchShifts}
        onSaved={handleShiftSaved}
      />

      {/* Modal Xác nhận xóa ca */}
      <ConfirmModal
        isOpen={Boolean(deletingShift)}
        onClose={() => setDeletingShift(null)}
        onConfirm={handleConfirmDelete}
        title="Xác nhận xóa ca làm việc"
        itemName={deletingShift?.shiftName}
        message={
          <>
            <p style={{ margin: 0 }}>
              Bạn có chắc chắn muốn xóa ca làm việc <b>"{deletingShift?.shiftName}"</b> khỏi hệ thống?
            </p>
            <p
              style={{
                margin: '10px 0 0',
                fontSize: 12.5,
                color: '#B45309',
                backgroundColor: '#FEF3C7',
                padding: '8px 12px',
                borderRadius: 6,
                lineHeight: 1.5,
              }}
            >
              ⚠️ <b>Lưu ý:</b> Ca làm việc sau khi xóa sẽ không còn hiển thị khi xếp lịch mới.
            </p>
          </>
        }
        isLoading={isDeleting}
        confirmText="Xóa ca"
        cancelText="Hủy"
      />

      {/* Modal Cấu hình chính sách chấm công chi nhánh */}
      <AttendanceConfigModal
        isOpen={showAttendanceConfigModal}
        onClose={() => setShowAttendanceConfigModal(false)}
        branches={branches}
        initialBranchId={defaultBranchId}
        onSaveSuccess={handleAttendancePolicySaved}
      />

      {/* Modal Thông báo kết quả */}
      {notification && (
        <NotificationModal
          isOpen={notification.isOpen}
          onClose={() => setNotification(null)}
          type={notification.type}
          title={notification.title}
          message={notification.message}
        />
      )}
    </div>
  );
};
