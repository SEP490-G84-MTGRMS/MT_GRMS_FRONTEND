import React, { useState, useEffect, useCallback } from 'react';
import {
  Factory,
  Plus,
  Search,
  Loader2,
  ChevronDown,
  ChevronRight,
  Package,
  RefreshCw,
  Pencil,
  Trash2,
} from 'lucide-react';
import type { ProductResponse } from '../types';
import type { ProductionOrderItem } from '../types/production.types';
import { productApi } from '../api/productApi';
import { productionApi } from '../api/productionApi';
import { branchApi } from '../../purchase-order/api/branchApi';
import { useBranchScope } from '../../../hooks/useBranchScope';
import { TablePagination, ConfirmModal } from '../../../components/common';
import { AdminToast, type ToastState } from '../../admin/components';
import {
  CreateProductionOrderModal,
  EditProductionOrderModal,
  type ProductionBranchOption,
} from '../components/production';
import '../../purchase-order/purchase-order.css';
import '../product.css';
import './ProductionListPage.css';

/** Định dạng số lượng sản xuất/nguyên liệu (tối đa 3 chữ số thập phân, bỏ phần thập phân nếu là số nguyên). */
const formatQty = (num: number): string => {
  if (!Number.isFinite(num)) return '0';
  const rounded = Math.round(num * 1000) / 1000;
  if (Number.isInteger(rounded)) return rounded.toLocaleString('vi-VN');
  return rounded.toFixed(3);
};

/** Định dạng chuỗi thời gian ISO sang ngày giờ Việt Nam (`dd/MM/yyyy HH:mm`). */
const formatDateTime = (iso?: string): string => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

/**
 * Trang quản lý danh sách phiếu sản xuất (`ProductionListPage`).
 * Cho phép tra cứu phiếu sản xuất theo chi nhánh/từ khóa, xem chi tiết nguyên liệu đã trừ kho và tạo phiếu sản xuất mới.
 */
export const ProductionListPage: React.FC = () => {
  const { scopedBranchId } = useBranchScope('store_owner');

  const [orders, setOrders] = useState<ProductionOrderItem[]>([]);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [pageIndex, setPageIndex] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(20);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const [searchInput, setSearchInput] = useState<string>('');
  const [appliedSearch, setAppliedSearch] = useState<string>('');

  const [branches, setBranches] = useState<ProductionBranchOption[]>([]);
  const [allProducts, setAllProducts] = useState<ProductResponse[]>([]);

  const [expandedOrderIds, setExpandedOrderIds] = useState<Record<string, boolean>>({});
  const [isCreateModalOpen, setIsCreateModalOpen] = useState<boolean>(false);
  const [editingOrder, setEditingOrder] = useState<ProductionOrderItem | null>(null);
  const [orderToDelete, setOrderToDelete] = useState<ProductionOrderItem | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  /** Hiển thị thông báo toast nổi góc màn hình và tự đóng sau 3.5 giây. */
  const showToast = (message: string, type: ToastState['type'] = 'success') => {
    setToast({ id: Date.now().toString(), message, type });
    setTimeout(() => setToast(null), 3500);
  };

  /** Tải song song danh sách chi nhánh đang hoạt động và toàn bộ hàng hóa Active để phục vụ modal tạo phiếu sản xuất. */
  const fetchReferenceData = useCallback(async () => {
    try {
      const [branchRes, productsRes] = await Promise.all([
        branchApi.getBranches({ status: 'active', pageIndex: 1, pageSize: 100 }),
        productApi.getAllManageProducts({ status: 'Active' }),
      ]);
      setBranches(
        (branchRes.items ?? []).map((b) => ({
          id: b.id,
          code: b.code || '',
          name: b.name,
        }))
      );
      setAllProducts(productsRes);
    } catch (err) {
      console.error('Lỗi khi tải dữ liệu chi nhánh / hàng hóa:', err);
    }
  }, []);

  /** Tải danh sách phiếu sản xuất có phân trang theo chi nhánh và từ khóa tìm kiếm hiện tại. */
  const fetchOrders = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await productionApi.getProductionOrders({
        searchTerm: appliedSearch || undefined,
        branchId: scopedBranchId || undefined,
        pageIndex,
        pageSize,
      });
      setOrders(res.items || []);
      setTotalCount(res.totalCount || 0);
    } catch (err: any) {
      console.error('Lỗi khi tải danh sách sản xuất:', err);
      setOrders([]);
      setTotalCount(0);
      showToast(err?.response?.data?.message || err?.message || 'Không thể tải danh sách sản xuất.', 'error');
    } finally {
      setIsLoading(false);
    }
  }, [appliedSearch, scopedBranchId, pageIndex, pageSize]);

  useEffect(() => {
    setPageIndex(1);
  }, [scopedBranchId]);

  useEffect(() => {
    void fetchReferenceData();
  }, [fetchReferenceData]);

  useEffect(() => {
    void fetchOrders();
  }, [fetchOrders]);

  /** Mở rộng hoặc thu gọn dòng chi tiết nguyên liệu đã trừ kho của một phiếu sản xuất. */
  const toggleExpand = (id: string) => {
    setExpandedOrderIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  /** Callback sau khi tạo phiếu sản xuất thành công: đưa về trang 1, tải lại danh sách và hiển thị thông báo kết quả. */
  const handleOrderCreated = async (order: ProductionOrderItem) => {
    setPageIndex(1);
    await fetchOrders();
    showToast(
      `Đã sản xuất +${formatQty(order.quantity)} ${order.baseUnit} "${order.productName}" (đã trừ tồn kho ${order.components.length} nguyên liệu).`,
      'success'
    );
  };

  /** Callback sau khi cập nhật ngày tạo/ghi chú phiếu sản xuất thành công: tải lại danh sách và thông báo. */
  const handleOrderUpdated = async (order: ProductionOrderItem) => {
    await fetchOrders();
    showToast(`Đã cập nhật phiếu sản xuất ${order.code}.`, 'success');
  };

  /** Xác nhận xóa mềm phiếu sản xuất (`DELETE /api/productions/{id}`), tải lại danh sách và thông báo kết quả. */
  const handleConfirmSoftDelete = async () => {
    if (!orderToDelete) return;
    const target = orderToDelete;
    setIsDeleting(true);
    try {
      await productionApi.softDeleteProductionOrder(target.id);
      setOrderToDelete(null);
      await fetchOrders();
      showToast(`Đã xóa phiếu sản xuất ${target.code}.`, 'success');
    } catch (err: any) {
      showToast(err?.response?.data?.message || err?.message || 'Không thể xóa phiếu sản xuất.', 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  const activeBranchId = scopedBranchId || branches[0]?.id || '';

  return (
    <div className="po-matrix-container plp-page-container">
      <AdminToast toast={toast} onClose={() => setToast(null)} />

      {/* Header */}
      <div className="so-list-header">
        <div>
          <h1 className="so-list-title">
            <Factory size={22} color="var(--blue-primary, #0f766e)" />
            <span>Sản xuất</span>
            {isLoading && (
              <Loader2 size={16} className="animate-spin plp-header-spinner" />
            )}
          </h1>
        </div>

        <div className="so-list-header-actions">
          <button
            type="button"
            className="po-btn po-btn-secondary"
            onClick={() => void fetchOrders()}
            disabled={isLoading}
          >
            <RefreshCw size={14} />
            <span>Làm mới</span>
          </button>
          <button
            type="button"
            className="po-btn po-btn-primary"
            onClick={() => setIsCreateModalOpen(true)}
          >
            <Plus size={14} />
            <span>Tạo phiếu sản xuất</span>
          </button>
        </div>
      </div>

      {/* KPI Strip + Filter */}
      <div className="plp-filter-bar">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setAppliedSearch(searchInput.trim());
            setPageIndex(1);
          }}
          className="plp-search-form"
        >
          <div className="plp-search-box">
            <Search size={15} color="#94A3B8" className="plp-search-icon" />
            <input
              type="text"
              placeholder="Tìm mã phiếu, mã hàng, tên sản phẩm đã sản xuất..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="plp-search-input"
            />
          </div>

          <button type="submit" className="po-btn po-btn-secondary plp-search-btn">
            <Search size={13} />
            <span>Tìm kiếm</span>
          </button>
        </form>
      </div>

      {/* Table Card */}
      <div className="so-list-table-card so-list-table-card--fit plp-table-card">
        <div className="plp-table-scroll">
          <table className="so-list-table plp-table">
            <colgroup>
              <col className="plp-col-expand" />
              <col className="plp-col-code" />
              <col className="plp-col-time" />
              <col className="plp-col-sku" />
              <col className="plp-col-name" />
              <col className="plp-col-qty" />
              <col className="plp-col-status" />
              <col className="plp-col-action" />
            </colgroup>
            <thead>
              <tr className="plp-thead-row">
                <th className="plp-th-expand" />
                <th className="plp-th">Mã sản xuất</th>
                <th className="plp-th">Thời gian</th>
                <th className="plp-th">Mã hàng</th>
                <th className="plp-th">Tên hàng</th>
                <th className="plp-th plp-th--right">Số lượng</th>
                <th className="plp-th plp-th--center">Trạng thái</th>
                <th className="plp-th plp-th--center">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {!isLoading && orders.length === 0 ? (
                <tr>
                  <td colSpan={8} className="plp-empty-cell">
                    <div className="plp-empty-inner">
                      <Package size={38} color="#CBD5E1" />
                      <div className="plp-empty-title">
                        Chưa có sản phẩm nào được sản xuất
                      </div>
                      <div className="plp-empty-subtitle">
                        Tạo phiếu sản xuất để cộng tồn kho thành phẩm và tự động trừ tồn kho hàng nguyên liệu.
                      </div>
                      <button
                        type="button"
                        className="po-btn po-btn-primary plp-empty-btn"
                        onClick={() => setIsCreateModalOpen(true)}
                      >
                        <Plus size={14} />
                        <span>Tạo phiếu sản xuất</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                orders.map((order) => {
                  const isExpanded = Boolean(expandedOrderIds[order.id]);
                  return (
                    <React.Fragment key={order.id}>
                      <tr
                        onClick={() => toggleExpand(order.id)}
                        className={`plp-row ${isExpanded ? 'plp-row--expanded' : ''}`}
                      >
                        <td className="plp-cell-expand">
                          {isExpanded ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                        </td>
                        <td className="plp-cell-code">{order.code}</td>
                        <td className="plp-cell-time">{formatDateTime(order.createdAt)}</td>
                        <td className="plp-cell-sku">{order.productCode || '—'}</td>
                        <td className="plp-cell-name">
                          {order.productName}
                          {order.baseUnit ? ` (${order.baseUnit})` : ''}
                        </td>
                        <td className="plp-cell-qty">{formatQty(order.quantity)}</td>
                        <td className="plp-cell-status">
                          <span className="plp-status-badge">
                            {order.status === 'Cancelled' ? 'Đã hủy' : 'Hoàn thành'}
                          </span>
                        </td>
                        <td
                          className="plp-cell-action"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="plp-action-group">
                            <button
                              type="button"
                              className="plp-icon-btn plp-icon-btn--edit"
                              title="Sửa ngày tạo / ghi chú"
                              onClick={() => setEditingOrder(order)}
                            >
                              <Pencil size={14} />
                            </button>
                            <button
                              type="button"
                              className="plp-icon-btn plp-icon-btn--delete"
                              title="Xóa phiếu sản xuất"
                              onClick={() => setOrderToDelete(order)}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="plp-detail-row">
                          <td colSpan={8} className="plp-detail-cell">
                            {order.note && (
                              <div className="plp-detail-note">
                                <strong>Ghi chú:</strong> {order.note}
                              </div>
                            )}
                            <div className="plp-detail-heading">
                              Chi tiết nguyên liệu đã trừ kho ({order.components.length} thành phần)
                            </div>
                            <div className="plp-detail-card">
                              <table className="plp-detail-table">
                                <thead>
                                  <tr>
                                    <th>Mã thành phần</th>
                                    <th>Tên thành phần</th>
                                    <th className="plp-detail-th--right">Định mức / 1 SP</th>
                                    <th className="plp-detail-th--right">Đã trừ kho</th>
                                    <th className="plp-detail-th--right">Tồn trước → Sau</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {order.components.map((comp) => (
                                    <tr key={comp.productId}>
                                      <td className="plp-detail-code">{comp.productCode}</td>
                                      <td className="plp-detail-name">
                                        {comp.productName} ({comp.baseUnit})
                                      </td>
                                      <td className="plp-detail-num">{formatQty(comp.perUnitQty)}</td>
                                      <td className="plp-detail-deducted">-{formatQty(comp.requiredQty)}</td>
                                      <td className="plp-detail-stock">
                                        {formatQty(comp.stockBefore)} → <strong>{formatQty(comp.stockAfter)}</strong>
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <TablePagination
          currentPage={pageIndex}
          totalItems={totalCount}
          pageSize={pageSize}
          onPageChange={setPageIndex}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setPageIndex(1);
          }}
          itemLabel="phiếu sản xuất"
        />
      </div>

      <CreateProductionOrderModal
        isOpen={isCreateModalOpen}
        branches={branches}
        defaultBranchId={activeBranchId}
        products={allProducts}
        onClose={() => setIsCreateModalOpen(false)}
        onCreated={handleOrderCreated}
      />

      <EditProductionOrderModal
        order={editingOrder}
        onClose={() => setEditingOrder(null)}
        onUpdated={handleOrderUpdated}
      />

      <ConfirmModal
        isOpen={Boolean(orderToDelete)}
        onClose={() => setOrderToDelete(null)}
        onConfirm={handleConfirmSoftDelete}
        title="Xác nhận xóa phiếu sản xuất"
        itemName={orderToDelete?.productName}
        itemCode={orderToDelete?.code}
        message={
          <>
            <p style={{ margin: 0 }}>
              Bạn có chắc chắn muốn xóa phiếu sản xuất <b>"{orderToDelete?.code}"</b> khỏi danh sách?
            </p>
            <p className="plp-delete-warning">
              Lưu ý: Hệ thống sẽ xóa mềm phiếu sản xuất, trừ lại tồn kho thành phẩm đã sản xuất và hoàn trả tồn kho nguyên liệu đã sử dụng.
            </p>
          </>
        }
        isLoading={isDeleting}
        confirmText="Đồng ý xóa"
        cancelText="Hủy bỏ"
      />
    </div>
  );
};
