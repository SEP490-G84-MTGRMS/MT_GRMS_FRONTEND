import React, { useEffect, useMemo, useState } from 'react';
import type { FC, MouseEvent } from 'react';
import {
  ChevronRight,
  CreditCard,
  Gift,
  Loader2,
  Printer,
  RotateCcw,
} from 'lucide-react';
import { SortableHeader, TablePagination, useTableSort } from '../../../../components/common';
import type { InvoiceDTO, PreOrderDTO } from '../../types/inventory.types';
import {
  cleanStaffName,
  formatShortOrderDateTime,
  mapPreOrderToInvoice,
} from '../../api/posOrderApi';

interface PreOrderListTabProps {
  preOrders: PreOrderDTO[];
  isLoading: boolean;
  loadError: string | null;
  isStoreOwner: boolean;
  filterKey: string;
  onPrintInvoice: (invoice: InvoiceDTO, e?: MouseEvent) => void;
  onOpenReturnExchange: (invoice: InvoiceDTO) => void;
  onOpenFulfill: (preOrder: PreOrderDTO) => void;
  onRequestCancelPreOrder: (preOrder: PreOrderDTO) => void;
}

/** Tab danh sách Đơn đặt trước & giữ kho: tự quản lý sắp xếp, phân trang và đóng/mở chi tiết dòng. */
export const PreOrderListTab: FC<PreOrderListTabProps> = ({
  preOrders,
  isLoading,
  loadError,
  isStoreOwner,
  filterKey,
  onPrintInvoice,
  onOpenReturnExchange,
  onOpenFulfill,
  onRequestCancelPreOrder,
}) => {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [expandedPreOrderId, setExpandedPreOrderId] = useState<string | null>(null);

  useEffect(() => {
    setPage(1);
  }, [filterKey]);

  const { sort, handleSort, sortedItems } = useTableSort(preOrders, {
    preOrderId: (p) => p.preOrderId,
    branchName: (p) => p.branchName || '',
    customerName: (p) => p.customerName,
    customerPhone: (p) => p.customerPhone,
    cashierName: (p) => p.cashierName || '',
    fulfilledByCashierName: (p) => p.fulfilledByCashierName || '',
    pickupAppointment: (p) => p.expectedPickupDate || p.pickupAppointment,
    totalOrderAmount: (p) => p.totalOrderAmount,
    depositAmount: (p) => p.depositAmount,
    remainingAmount: (p) => p.remainingAmount,
    status: (p) => p.status,
  });

  const paginatedPreOrders = useMemo(() => {
    const start = (page - 1) * pageSize;
    return sortedItems.slice(start, start + pageSize);
  }, [sortedItems, page, pageSize]);

  const totalRemainingReceivable = useMemo(
    () =>
      Math.round(
        preOrders
          .filter((p) => p.status !== 'CANCELLED' && p.status !== 'COMPLETED')
          .reduce((sum, p) => sum + (p.remainingAmount || 0), 0)
      ),
    [preOrders]
  );

  const toggleExpand = (preOrderId: string) => {
    setExpandedPreOrderId((prev) => (prev === preOrderId ? null : preOrderId));
  };

  return (
    <div className="inv-table-card">
      <div className="inv-card-header">
        <h3 className="inv-card-title">Đơn đặt trước &amp; giữ kho</h3>
        <div className="inv-card-summary">
          <span>{preOrders.length} đơn</span>
          <span className="inv-card-summary-sep">·</span>
          <span>
            Còn phải thu: <strong>{totalRemainingReceivable.toLocaleString('vi-VN')} đ</strong>
          </span>
        </div>
      </div>

      <div className="inv-table-scroll">
        <table className="inv-list-table">
          <colgroup>
            <col className="inv-col-w-135" />
            <col className="inv-col-w-135" />
            <col className="inv-col-w-11" />
            <col className="inv-col-w-12" />
            <col className="inv-col-w-95" />
            <col className="inv-col-w-85" />
            <col className="inv-col-w-85" />
            <col className="inv-col-w-105" />
            <col className="inv-col-w-13" />
          </colgroup>
          <thead>
            <tr>
              <th className="inv-th-left">
                <SortableHeader label="Mã đơn" active={sort.key === 'preOrderId'} direction={sort.direction} onClick={() => handleSort('preOrderId')} />
              </th>
              <th className="inv-th-left">
                <SortableHeader label="Khách hàng" active={sort.key === 'customerName'} direction={sort.direction} onClick={() => handleSort('customerName')} />
              </th>
              <th className="inv-th-left">
                <SortableHeader label="Nhân viên" active={sort.key === 'cashierName'} direction={sort.direction} onClick={() => handleSort('cashierName')} />
              </th>
              <th className="inv-th-left">
                <SortableHeader label="Hẹn nhận" active={sort.key === 'pickupAppointment'} direction={sort.direction} onClick={() => handleSort('pickupAppointment')} />
              </th>
              <th className="inv-th-right">
                <SortableHeader label="Tổng tiền" align="right" active={sort.key === 'totalOrderAmount'} direction={sort.direction} onClick={() => handleSort('totalOrderAmount')} />
              </th>
              <th className="inv-th-right">
                <SortableHeader label="Đã cọc" align="right" active={sort.key === 'depositAmount'} direction={sort.direction} onClick={() => handleSort('depositAmount')} />
              </th>
              <th className="inv-th-right">
                <SortableHeader label="Còn lại" align="right" active={sort.key === 'remainingAmount'} direction={sort.direction} onClick={() => handleSort('remainingAmount')} />
              </th>
              <th className="inv-th-left">
                <SortableHeader label="Trạng thái" active={sort.key === 'status'} direction={sort.direction} onClick={() => handleSort('status')} />
              </th>
              <th className="inv-th-right">Thao tác</th>
            </tr>
          </thead>

          <tbody>
            {isLoading ? (
              <tr>
                <td colSpan={9} className="inv-state-cell">
                  <div className="inv-loading-inline">
                    <Loader2 size={18} className="animate-spin inv-text-teal" />
                    <span>Đang tải danh sách đơn đặt trước...</span>
                  </div>
                </td>
              </tr>
            ) : loadError ? (
              <tr>
                <td colSpan={9} className="inv-state-cell inv-text-danger">
                  {loadError}
                </td>
              </tr>
            ) : paginatedPreOrders.length === 0 ? (
              <tr>
                <td colSpan={9} className="inv-state-cell">
                  Không tìm thấy đơn đặt trước nào phù hợp với bộ lọc.
                </td>
              </tr>
            ) : (
              paginatedPreOrders.map((pre) => {
                const isExpanded = expandedPreOrderId === pre.preOrderId;
                const merchandiseAmount = pre.totalMerchandiseAmount ?? pre.totalOrderAmount;
                const discountAmount = pre.discountAmount ?? 0;
                const preStatusVariant =
                  pre.status === 'COMPLETED'
                    ? 'inv-status--completed'
                    : pre.status === 'CANCELLED'
                      ? 'inv-status--cancelled'
                      : 'inv-status--pending';
                const preDisplayStaff = cleanStaffName(pre.cashierName || 'Thu ngân POS');
                const preDisplayDate = formatShortOrderDateTime(pre.createdAtIso, pre.createdAt);

                return (
                  <React.Fragment key={pre.preOrderId}>
                    <tr
                      className={`inv-row ${isExpanded ? 'is-expanded' : ''}`}
                      title={isExpanded ? 'Bấm để đóng chi tiết' : 'Bấm để xem chi tiết'}
                      onClick={() => toggleExpand(pre.preOrderId)}
                    >
                      <td>
                        <div className="inv-code-cell">
                          <ChevronRight size={15} className="inv-chevron" />
                          <div className="inv-min-w-0">
                            <div className="inv-code-text">{pre.preOrderId}</div>
                            <div className="inv-sub-text">{preDisplayDate}</div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="inv-primary-text" title={pre.customerName}>
                          {pre.customerName}
                        </div>
                        {pre.customerPhone && <div className="inv-sub-text">{pre.customerPhone}</div>}
                      </td>
                      <td>
                        <div className="inv-muted-text" title={preDisplayStaff}>
                          {preDisplayStaff}
                        </div>
                        {pre.fulfilledByCashierName ? (
                          <div className="inv-sub-text inv-sub-text--teal">
                            Giao: {cleanStaffName(pre.fulfilledByCashierName)}
                          </div>
                        ) : (
                          <div className="inv-sub-text">Chưa giao</div>
                        )}
                      </td>
                      <td>
                        <div className="inv-muted-text inv-pickup-text">
                          {pre.pickupAppointment}
                        </div>
                        {pre.notes && (
                          <div className="inv-sub-text" title={pre.notes}>
                            {pre.notes}
                          </div>
                        )}
                      </td>
                      <td className="inv-num inv-num--paid">
                        <div>{pre.totalOrderAmount.toLocaleString('vi-VN')} đ</div>
                        {discountAmount > 0 && (
                          <div className="inv-sub-text inv-text-danger">
                            -{discountAmount.toLocaleString('vi-VN')} đ
                          </div>
                        )}
                      </td>
                      <td className="inv-num inv-num--deposit">
                        {pre.depositAmount.toLocaleString('vi-VN')} đ
                      </td>
                      <td
                        className={`inv-num ${pre.remainingAmount > 0 ? 'inv-num--discount' : 'inv-num--zero'}`}
                      >
                        {pre.remainingAmount > 0
                          ? `${pre.remainingAmount.toLocaleString('vi-VN')} đ`
                          : '—'}
                      </td>
                      <td className="inv-status-cell">
                        <span className={`inv-status ${preStatusVariant}`}>{pre.statusLabel}</span>
                      </td>
                      <td className="inv-action-cell" onClick={(e) => e.stopPropagation()}>
                        <div className="inv-row-actions">
                          {pre.status === 'CANCELLED' ? null : pre.status === 'COMPLETED' ? (
                            <>
                              <button
                                type="button"
                                className="inv-act-btn"
                                title="In hóa đơn"
                                onClick={(e) => onPrintInvoice(mapPreOrderToInvoice(pre), e)}
                              >
                                <Printer size={13} />
                                <span>In</span>
                              </button>
                              <button
                                type="button"
                                className="inv-act-btn inv-act-btn--teal"
                                title="Đổi hoặc trả hàng đã giao"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onOpenReturnExchange(mapPreOrderToInvoice(pre));
                                }}
                              >
                                <RotateCcw size={12} />
                                <span>Đổi/Trả</span>
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                className="inv-act-btn inv-act-btn--primary"
                                onClick={() => onOpenFulfill(pre)}
                                title={`Thanh toán nốt ${pre.remainingAmount.toLocaleString('vi-VN')} đ và bàn giao hàng cho khách`}
                              >
                                <span>Bàn giao</span>
                              </button>
                              <button
                                type="button"
                                className="inv-act-btn inv-act-btn--danger"
                                onClick={() => onRequestCancelPreOrder(pre)}
                                title={
                                  pre.depositAmount > 0
                                    ? 'Đơn có tiền cọc cần đối soát hoàn tiền trước khi hủy'
                                    : 'Hủy đơn đặt trước và hoàn lại tồn kho đã giữ'
                                }
                              >
                                <span>Hủy</span>
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>

                    {/* ACCORDION CHI TIẾT ĐƠN ĐẶT TRƯỚC */}
                    {isExpanded && (
                      <tr>
                        <td colSpan={9} className="inv-detail-cell">
                          <div className="inv-detail-drawer">
                            <div className="inv-detail-top">
                              <div className="inv-detail-meta">
                                <span className="inv-detail-meta-item">
                                  Đơn đặt trước: <strong>{pre.preOrderId}</strong>
                                </span>
                                <span className="inv-detail-meta-item">
                                  Khách: <strong>{pre.customerName}</strong>
                                  {pre.customerPhone ? ` (${pre.customerPhone})` : ''}
                                </span>
                                <span className="inv-detail-meta-item">
                                  Hẹn nhận:{' '}
                                  <strong className="inv-text-warn">{pre.pickupAppointment}</strong>
                                </span>
                                <span className="inv-detail-meta-item">
                                  Người tạo: <strong>{preDisplayStaff}</strong>
                                </span>
                                {pre.branchName && pre.branchName !== '—' && (
                                  <span className="inv-detail-meta-item">
                                    Chi nhánh: <strong>{pre.branchName}</strong>
                                  </span>
                                )}
                              </div>

                              {pre.status !== 'COMPLETED' && pre.status !== 'CANCELLED' && (
                                <div className="inv-row-actions">
                                  <button
                                    type="button"
                                    className="inv-act-btn inv-act-btn--primary"
                                    onClick={() => onOpenFulfill(pre)}
                                  >
                                    <CreditCard size={13} />
                                    <span>
                                      Bàn giao &amp; Thu nốt (
                                      {pre.remainingAmount.toLocaleString('vi-VN')} đ)
                                    </span>
                                  </button>
                                  <button
                                    type="button"
                                    className="inv-act-btn inv-act-btn--danger"
                                    onClick={() => onRequestCancelPreOrder(pre)}
                                  >
                                    Hủy đơn
                                  </button>
                                </div>
                              )}
                            </div>

                            {(Boolean(pre.appliedPromotionSummary) ||
                              Boolean(pre.discountAmount && pre.discountAmount > 0)) && (
                              <div className="inv-detail-banner inv-detail-banner--neutral">
                                <Gift size={13} className="inv-text-teal" />
                                <span>
                                  Ưu đãi áp dụng:{' '}
                                  <strong>{pre.appliedPromotionSummary || 'Chiết khấu đơn'}</strong>{' '}
                                  (-{(pre.discountAmount || 0).toLocaleString('vi-VN')} đ)
                                </span>
                              </div>
                            )}

                            <div className="inv-detail-card">
                              <table className="inv-detail-table">
                                <thead>
                                  <tr>
                                    <th className="inv-th-left">Mặt hàng</th>
                                    <th className="inv-th-left inv-w-130">Lô giữ kho</th>
                                    <th className="inv-th-left inv-w-120">ĐVT</th>
                                    <th className="inv-th-right inv-w-80">SL</th>
                                    {isStoreOwner && (
                                      <th className="inv-th-right inv-w-105">Giá vốn</th>
                                    )}
                                    <th className="inv-th-right inv-w-115">Đơn giá</th>
                                    <th className="inv-th-right inv-w-100">Giảm giá</th>
                                    <th className="inv-th-right inv-w-125">Thành tiền</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {pre.items.map((item) => {
                                    const itemCostPrice = Number(item.costPriceAtSale || 0);
                                    return (
                                      <tr
                                        key={item.itemId || item.productId}
                                        className={item.isGift ? 'is-gift' : undefined}
                                      >
                                        <td className="inv-td-left">
                                          <div className="inv-item-name">
                                            {item.productName}
                                            {item.isGift && (
                                              <span className="inv-tag-gift">Quà tặng</span>
                                            )}
                                          </div>
                                          {item.sku && (
                                            <div className="inv-item-sku">{item.sku}</div>
                                          )}
                                        </td>
                                        <td className="inv-td-left inv-text-slate">
                                          {item.batchId || 'FEFO'}
                                        </td>
                                        <td className="inv-td-left inv-text-slate">
                                          {item.unitName || 'Cái'}
                                        </td>
                                        <td className="inv-td-right inv-font-semibold">
                                          {item.quantity}
                                        </td>
                                        {isStoreOwner && (
                                          <td
                                            className={`inv-td-right ${itemCostPrice > 0 ? 'inv-text-muted' : 'inv-text-faint'}`}
                                            title="Giá vốn chốt tại thời điểm tạo/xuất đơn"
                                          >
                                            {itemCostPrice > 0
                                              ? `${Math.round(itemCostPrice).toLocaleString('vi-VN')} đ`
                                              : '—'}
                                          </td>
                                        )}
                                        <td className="inv-td-right inv-text-slate">
                                          {item.isGift
                                            ? '0 đ'
                                            : `${item.unitPrice.toLocaleString('vi-VN')} đ`}
                                        </td>
                                        <td
                                          className={`inv-td-right ${item.discountAmount ? 'inv-text-danger' : 'inv-text-faint'}`}
                                        >
                                          {item.discountAmount
                                            ? `-${item.discountAmount.toLocaleString('vi-VN')} đ`
                                            : '—'}
                                        </td>
                                        <td className="inv-td-right inv-font-semibold inv-text-dark">
                                          {item.isGift
                                            ? '0 đ'
                                            : `${item.totalAmount.toLocaleString('vi-VN')} đ`}
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>

                              <div className="inv-detail-footer">
                                <div className="inv-detail-notes">
                                  <div>
                                    Tổng số lượng:{' '}
                                    <strong className="inv-text-dark">
                                      {pre.items.reduce((sum, it) => sum + (it.quantity || 0), 0)}
                                    </strong>
                                  </div>
                                  {pre.fulfillmentNote && (
                                    <div className="inv-text-teal">
                                      Xuất hàng: <strong>{pre.fulfillmentNote}</strong>
                                    </div>
                                  )}
                                  {pre.notes && <div>Ghi chú: {pre.notes}</div>}
                                </div>
                                <div className="inv-detail-summary-wrap">
                                  {isStoreOwner &&
                                    (() => {
                                      const totalPreCost = pre.items.reduce(
                                        (sum, it) =>
                                          sum +
                                          Number(it.costPriceAtSale || 0) *
                                            Number(it.quantity || 0),
                                        0
                                      );
                                      if (totalPreCost <= 0) return null;
                                      const preRevenue = Math.max(
                                        0,
                                        merchandiseAmount - discountAmount
                                      );
                                      const preGrossProfit = Math.round(preRevenue - totalPreCost);
                                      const profitClass =
                                        preGrossProfit > 0
                                          ? 'inv-text-teal'
                                          : preGrossProfit < 0
                                            ? 'inv-text-danger'
                                            : 'inv-text-slate';
                                      return (
                                        <div className="inv-detail-cost-col">
                                          <div className="inv-detail-total-row">
                                            <span>Tổng giá vốn</span>
                                            <strong>
                                              {Math.round(totalPreCost).toLocaleString('vi-VN')} đ
                                            </strong>
                                          </div>
                                          {pre.status !== 'CANCELLED' && (
                                            <div className="inv-detail-total-row">
                                              <span>Lãi gộp</span>
                                              <strong className={profitClass}>
                                                {preGrossProfit.toLocaleString('vi-VN')} đ
                                              </strong>
                                            </div>
                                          )}
                                        </div>
                                      );
                                    })()}
                                  <div className="inv-detail-totals">
                                    <div className="inv-detail-total-row">
                                      <span>Giá trị hàng</span>
                                      <strong>{merchandiseAmount.toLocaleString('vi-VN')} đ</strong>
                                    </div>
                                    {discountAmount > 0 && (
                                      <div className="inv-detail-total-row">
                                        <span>Khuyến mại</span>
                                        <strong className="inv-text-danger">
                                          -{discountAmount.toLocaleString('vi-VN')} đ
                                        </strong>
                                      </div>
                                    )}
                                    <div className="inv-detail-total-row">
                                      <span>Đã đặt cọc</span>
                                      <strong className="inv-text-teal">
                                        {pre.depositAmount.toLocaleString('vi-VN')} đ
                                      </strong>
                                    </div>
                                    <div className="inv-detail-total-row inv-detail-total-row--final">
                                      <span>Còn phải thu</span>
                                      <strong
                                        className={
                                          pre.remainingAmount > 0
                                            ? 'inv-text-danger'
                                            : 'inv-text-teal'
                                        }
                                      >
                                        {pre.remainingAmount.toLocaleString('vi-VN')} đ
                                      </strong>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            </div>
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
        currentPage={page}
        pageSize={pageSize}
        totalItems={preOrders.length}
        pageSizeOptions={[15, 24, 36, 48]}
        onPageChange={(p) => setPage(p)}
        onPageSizeChange={(s) => {
          setPageSize(s);
          setPage(1);
        }}
        itemLabel="đơn đặt trước"
      />
    </div>
  );
};
