import { useBranchScope } from '../../../hooks/useBranchScope';
import { SupplierDetailModal } from '../components/SupplierDetailModal';
import { useState, useRef, useEffect, useLayoutEffect, useCallback } from 'react';
import type { FC } from 'react';
import { Building2, Plus, Loader2 } from 'lucide-react';
import { useAuthStore } from '../../../stores/useAuthStore';
import type {
  SupplierSummary,
  SupplierFilterState,
} from '../types/supplier.types';
import { SupplierFilterBar } from '../components/SupplierFilterBar';
import { SupplierTable } from '../components/SupplierTable';
import { CreateSupplierModal } from '../components/CreateSupplierModal';
import { EditSupplierModal } from '../components/EditSupplierModal';
import { AdminToast, type ToastState } from '../../admin/components';
import { supplierApi } from '../api/supplierApi';
import {
  exportSuppliersToExcel,
  type SupplierExportDeliveryInfo,
} from '../lib/supplierExcelExporter';
import '../../purchase-order/purchase-order.css';
import '../supplier.css';

const DEFAULT_FILTERS: SupplierFilterState = {
  searchTerm: '',
  code: '',
  name: '',
  contactPerson: '',
  phone: '',
  codes: [],
  names: [],
  contactPersons: [],
  phones: [],
  debtStatus: '',

  status: '',
  pageIndex: 1,
  pageSize: 15,
};

/** Điều phối màn hình danh sách NCC: tải dữ liệu backend, tìm kiếm, phân trang, thêm/sửa, đổi trạng thái và xuất Excel. */
export const SupplierListPage: FC = () => {
  const { scopedBranchId } = useBranchScope();
  const role = useAuthStore((s) => s.user?.role);
  const currentUserFullName = useAuthStore((s) => s.user?.fullName);
  const isStoreOwner = role === 'STORE_OWNER' || role === 'ADMIN' || !role;

  const [suppliers, setSuppliers] = useState<SupplierSummary[]>([]);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Filters are only applied when user clicks "Tìm kiếm" or "Đặt lại"
  const [appliedFilters, setAppliedFilters] = useState<SupplierFilterState>(() => ({ ...DEFAULT_FILTERS, branchId: scopedBranchId }));

  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<SupplierSummary | null>(null);
  const [selectedSupplier, setSelectedSupplier] = useState<SupplierSummary | null>(null);

  const [toast, setToast] = useState<ToastState | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const requestIdRef = useRef(0);
  const branchVersionRef = useRef(0);

  // Vô hiệu kết quả request cũ ngay khi chuyển chi nhánh, kể cả chuyển A → B → A.
  useLayoutEffect(() => {
    branchVersionRef.current++;
    requestIdRef.current++;
  }, [scopedBranchId]);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  /** Hiển thị thông báo thành công/lỗi trên màn hình và tự ẩn sau thời gian chờ; không gọi API. */
  const showToast = (message: string, type: ToastState['type'] = 'success') => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    setToast({ id: Date.now().toString(), message, type });
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
    }, 3200);
  };

  /** Gọi supplierApi.getSuppliers bằng bộ lọc đang áp dụng, cập nhật danh sách/tổng số dòng, quản lý loading và hiển thị lỗi nếu tải thất bại. */
  const fetchSuppliers = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    setIsLoading(true);
    try {
      const res = await supplierApi.getSuppliers({ ...appliedFilters, branchId: scopedBranchId });
      if (requestId !== requestIdRef.current) return;
      const lastPage = Math.max(1, Math.ceil(res.total / appliedFilters.pageSize));
      if (appliedFilters.pageIndex > lastPage) {
        setAppliedFilters(previous => ({ ...previous, pageIndex: lastPage }));
        return;
      }
      setSuppliers(res.items);
      setTotalCount(res.total);
    } catch (err: any) {
      if (requestId === requestIdRef.current) showToast(err.message || 'Không thể tải danh sách nhà cung cấp từ máy chủ.', 'error');
    } finally {
      if (requestId === requestIdRef.current) setIsLoading(false);
    }
  }, [appliedFilters, scopedBranchId]);

  /** Tải danh sách khi mở màn hình hoặc khi bộ lọc/phân trang làm fetchSuppliers thay đổi. */
  useEffect(() => {
    fetchSuppliers();
  }, [fetchSuppliers]);

  /** Áp dụng bộ lọc nhận từ thanh tìm kiếm; state thay đổi sẽ khiến useEffect tải lại danh sách backend. */
  const handleSearch = (newFilters: SupplierFilterState) => {
    setAppliedFilters({ ...newFilters, branchId: scopedBranchId });
  };

  /** Đưa bộ lọc về mặc định; useEffect sẽ gọi backend để tải lại trang đầu. */
  const handleReset = () => {
    setAppliedFilters({ ...DEFAULT_FILTERS, branchId: scopedBranchId });
  };

  /** Đổi số trang trong bộ lọc; useEffect sẽ tải dữ liệu trang tương ứng từ backend. */
  const handlePageChange = (page: number) => {
    setAppliedFilters((prev) => ({ ...prev, pageIndex: page }));
  };

  /** Đổi số dòng mỗi trang và đưa về trang 1 để useEffect tải lại dữ liệu backend. */
  const handlePageSizeChange = (size: number) => {
    setAppliedFilters((prev) => ({ ...prev, pageSize: size, pageIndex: 1 }));
  };

  /** Form đã lưu NCC; trang chỉ báo kết quả và cập nhật danh sách. */
  const handleSupplierSaved = (saved: SupplierSummary) => {
    showToast(`Đã lưu nhà cung cấp ${saved.name} thành công!`, 'success');
    setSelectedSupplier(previous => previous?.id === saved.id ? saved : previous);
    void fetchSuppliers();
  };

  /** Đổi Active/Inactive qua API; cảnh báo nếu NCC còn nợ, sau khi lưu tải lại danh sách và đồng bộ hồ sơ đang chọn. */
  const handleToggleStatus = async (supplier: SupplierSummary) => {
    const branchVersion = branchVersionRef.current;
    const newStatus = supplier.status === 'Active' ? 'Inactive' : 'Active';
    if (newStatus === 'Inactive' && supplier.currentDebt > 0) {
      showToast(`${supplier.name} vẫn còn dư nợ AP. Hệ thống sẽ ngừng giao dịch mới, không tự hủy đơn đã xác nhận.`, 'warning');
    }
    try {
      await supplierApi.updateSupplierStatus(supplier.id, newStatus);
      if (branchVersion !== branchVersionRef.current) return;
      showToast(`Đã chuyển trạng thái ${supplier.name} sang [${newStatus}]!`, 'success');
      await fetchSuppliers();
      if (selectedSupplier && selectedSupplier.id === supplier.id) {
        setSelectedSupplier((prev) => (prev ? { ...prev, status: newStatus } : null));
      }
    } catch (err: any) {
      if (branchVersion !== branchVersionRef.current) return;
      showToast(err.message || 'Không thể đổi trạng thái nhà cung cấp.', 'error');
    }
  };

  /** Nhận kết quả xóa từ popup, đóng hồ sơ và tải lại danh sách. */
  const handleDeleteSupplier = (supplier: SupplierSummary) => {
    showToast(`Đã xóa nhà cung cấp ${supplier.name}!`, 'success');
    setSelectedSupplier(null);
    void fetchSuppliers();
  };

  /** Tải các NCC khớp bộ lọc theo từng trang tối đa 100 dòng từ backend rồi xuất toàn bộ kết quả ra Excel. */
  const handleExportExcel = async () => {
    setIsExporting(true);
    try {
      const res = await supplierApi.getSuppliers({
        ...appliedFilters,
        branchId: scopedBranchId,
        pageIndex: 1,
        pageSize: 100,
      });
      const exportItems = [...res.items];
      for (let page = 2; page <= Math.ceil(res.total / 100); page++) {
        const next = await supplierApi.getSuppliers({ ...appliedFilters, branchId: scopedBranchId, pageIndex: page, pageSize: 100 });
        exportItems.push(...next.items);
      }
      if (exportItems.length === 0) {
        showToast('Không có nhà cung cấp để xuất file.', 'warning');
        return;
      }

      const deliveryBySupplierId: Record<string, SupplierExportDeliveryInfo> = {};

      exportSuppliersToExcel(exportItems, {
        storeName: 'HỆ THỐNG QUẢN LÝ BÁN LẺ MT-GRMS',
        exportedBy:
          currentUserFullName?.trim() ||
          (isStoreOwner ? 'Quản lý cửa hàng' : 'Nhân viên chi nhánh'),
        deliveryBySupplierId,
      });

      showToast(`Đã xuất ${exportItems.length} nhà cung cấp ra tệp Excel (.xlsx) chuẩn định dạng.`, 'success');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Không thể xuất danh sách nhà cung cấp.';
      showToast(msg, 'error');
    } finally {
      setIsExporting(false);
    }
  };


  /** Khi đổi chi nhánh trên thanh điều hướng, quay về trang đầu và đóng các hồ sơ/form đang mở. */
  useEffect(() => {
    setAppliedFilters(previous => previous.branchId === scopedBranchId ? previous : ({ ...previous, branchId: scopedBranchId, pageIndex: 1 }));
    setSelectedSupplier(null);
    setIsCreateModalOpen(false);
    setIsEditModalOpen(false);
  }, [scopedBranchId]);

  return (
    <div
      className="po-matrix-container"
      style={{
        width: '100%',
        height: '100%',
        maxHeight: '100%',
        display: 'flex',
        flexDirection: 'column',
        minHeight: 0,
        flex: 1,
        overflow: 'hidden',
      }}
    >
      {/* Toast Notification */}
      <AdminToast toast={toast} onClose={() => setToast(null)} />

      <div className="so-list-header">
        <div>
          <h1 className="so-list-title">
            <Building2 size={22} color="var(--blue-primary, #0f766e)" />
            <span>Quản lý Nhà Cung Cấp</span>
            {isLoading && <Loader2 size={16} className="animate-spin" style={{ color: 'var(--blue-primary, #0f766e)' }} />}
          </h1>
        </div>

        <div className="so-list-header-actions">
          {isStoreOwner && (
            <button
              type="button"
              className="po-btn po-btn-primary"
              onClick={() => {
                if (!scopedBranchId) {
                  showToast("Vui lòng chọn một chi nhánh cụ thể trên thanh trên cùng trước khi thêm nhà cung cấp.", "warning");
                  return;
                }
                setIsCreateModalOpen(true);
              }}
            >
              <Plus size={14} />
              <span>Thêm Nhà Cung Cấp</span>
            </button>
          )}
        </div>
      </div>

      {/* ── UNIFIED FILTER BAR ── */}
      <div style={{ flexShrink: 0, marginBottom: 8 }}>
        <SupplierFilterBar
          filters={{ ...appliedFilters, branchId: scopedBranchId }}
          onSearch={handleSearch}
          onReset={handleReset}
          onExportExcel={handleExportExcel}
          excelBusy={isExporting || isLoading}
        />
      </div>

      {/* ── MAIN DATA TABLE WITH PAGING ── */}
      <SupplierTable
        suppliers={suppliers}
        totalCount={totalCount}
        pageIndex={appliedFilters.pageIndex}
        pageSize={appliedFilters.pageSize}
        onPageChange={handlePageChange}
        onPageSizeChange={handlePageSizeChange}
        onViewDetail={(s) => {
          setSelectedSupplier(s);
        }}
        onEdit={(s) => {
          setEditingSupplier(s);
          setIsEditModalOpen(true);
        }}
        canEdit={isStoreOwner}
      />

      {/* Hồ sơ mở trên danh sách; đóng popup không mất bộ lọc và vị trí trang. */}
      {selectedSupplier && (
        <SupplierDetailModal supplier={selectedSupplier}
          onClose={() => setSelectedSupplier(null)}
          onSupplierUpdated={(updated) => {
            setSelectedSupplier(updated);
            void fetchSuppliers();
          }}
          onToggleStatus={handleToggleStatus}
          onDelete={handleDeleteSupplier}
        />
      )}

      {/* Modals */}
      <CreateSupplierModal key={`create-${scopedBranchId}`}
        initialBranchId={scopedBranchId}
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onSaved={handleSupplierSaved}
      />

      <EditSupplierModal key={`edit-${scopedBranchId}`}
        isOpen={isEditModalOpen}
        supplier={editingSupplier}
        onClose={() => {
          setIsEditModalOpen(false);
          setEditingSupplier(null);
        }}
        onSaved={handleSupplierSaved}
      />
    </div>
  );
};

export default SupplierListPage;
