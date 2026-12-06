import { useEffect, useMemo, useState } from 'react';
import type { FC, MouseEvent } from 'react';
import {
  ChevronRight,
  Eye,
  Loader2,
  Printer,
  RotateCcw,
  Split,
} from 'lucide-react';
import { SortableHeader, TablePagination, useTableSort } from '../../../../components/common';
import type { InvoiceDTO } from '../../types/inventory.types';
import {
  cleanStaffName,
  formatShortOrderDateTime,
  getAllocationsReturnedQty,
  mapBackendOrderToInvoice,
  type ReturnRecord,
} from '../../api/posOrderApi';

/** Xóa các thẻ kỹ thuật nội bộ hệ thống ra khỏi ghi chú hiển thị. */
const stripInternalOrderTags = (value?: string | null): string =>
  (value || '')
    .replace(/\[ĐÃ VÀO KÉT SẮT\]/gi, '')
    .replace(/\[ĐÃ VÀO NGÂN HÀNG\]/gi, '')
    .replace(/\[CHỐT CUỐI NGÀY:[^\]]+\]/gi, '')
    .trim();

/** Phân tách lý do hủy, ghi chú hủy và ghi chú cũ của hóa đơn đã hủy. */
export const parseCancelOrderNote = (rawNote?: string | null) => {
  const raw = (rawNote || '').trim();
  if (!raw) return { reason: null, detailNote: null, previousNote: null };
  const [mainPart, prevPart] = raw.split(/\s*\|\s*Trước đó:\s*/i);
  const cleanedPrev = stripInternalOrderTags(prevPart);
  const previousNote = cleanedPrev.length > 0 ? cleanedPrev : null;
  const cleanedMain = stripInternalOrderTags((mainPart || '').replace(/^Đã hủy:\s*/i, ''));
  if (!cleanedMain) return { reason: null, detailNote: null, previousNote };
  const dotIdx = cleanedMain.indexOf('.');
  if (dotIdx !== -1) {
    return {
      reason: cleanedMain.slice(0, dotIdx).trim() || null,
      detailNote: cleanedMain.slice(dotIdx + 1).trim() || null,
      previousNote,
    };
  }
  return { reason: cleanedMain, detailNote: null, previousNote };
};

/** Tạo tooltip diễn giải giá vốn bình quân theo từng lô đã xuất. */
const formatCostAllocationTooltip = (
  allocations?: Array<{ batchCode?: string; quantityBase: number; costPerBase?: number }>,
  unitName?: string,
  conversionRate?: number
): string => {
  if (!Array.isArray(allocations) || allocations.length <= 1) {
    return 'Giá vốn chốt tại thời điểm bán';
  }
  const rate = Number(conversionRate || 0) > 0 ? Number(conversionRate) : 1;
  const parts = allocations
    .filter((a) => Number(a.quantityBase || 0) > 0 && Number(a.costPerBase || 0) > 0)
    .map((a) => {
      const qtyInUnit = Number((a.quantityBase / rate).toFixed(3));
      const unitCost = Math.round(Number(a.costPerBase || 0) * rate);
      return `${a.batchCode || 'Lô'}: ${qtyInUnit} ${unitName || ''} × ${unitCost.toLocaleString('vi-VN')} đ`;
    });
  return parts.length > 0 ? `Bình quân theo lô: ${parts.join(' | ')}` : 'Giá vốn chốt tại thời điểm bán';
};

interface InvoiceListTabProps {
  invoices: InvoiceDTO[];
  returnRecordsByOrder: Record<string, ReturnRecord[]>;
  isLoading: boolean;
  loadError: string | null;
  isStoreOwner: boolean;
  filterKey: string;
  onPrintInvoice: (invoice: InvoiceDTO, e?: MouseEvent) => void;
  onOpenReturnExchange: (invoice: InvoiceDTO) => void;
  onOpenCancelInvoice: (invoice: InvoiceDTO) => void;
  onOpenReturnDetail: (record: ReturnRecord) => void;
  onRefundOverpayment?: (invoice: InvoiceDTO) => void;
}

/** Tab danh sách hóa đơn: tự quản lý sắp xếp, phân trang và đóng/mở chi tiết dòng. */
export const InvoiceListTab: FC<InvoiceListTabProps> = ({
  invoices,
  returnRecordsByOrder,
  isLoading,
  loadError,
  isStoreOwner,
  filterKey,
  onPrintInvoice,
  onOpenReturnExchange,
  onOpenCancelInvoice,
  onOpenReturnDetail,
  onRefundOverpayment,
}) => {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [expandedInvoiceId, setExpandedInvoiceId] = useState<string | null>(null);

  useEffect(() => {
    setPage(1);
  }, [filterKey]);

  const { sort, handleSort, sortedItems } = useTableSort(invoices, {
    invoiceId: (i) => i.invoiceId,
    branchName: (i) => i.branchName || '',
    createdAtIso: (i) => i.createdAtIso || i.createdAt,
    customerName: (i) => i.customerName,
    customerPhone: (i) => i.customerPhone || '',
    cashierName: (i) => i.cashierName || '',
    totalMerchandiseAmount: (i) => i.totalMerchandiseAmount,
    totalDiscount: (i) => i.totalDiscount,
    finalPaidAmount: (i) => i.finalPaidAmount,
    paymentMethodLabel: (i) => i.paymentMethodLabel,
    status: (i) => i.status,
  });

  const paginatedInvoices = useMemo(() => {
    const start = (page - 1) * pageSize;
    return sortedItems.slice(start, start + pageSize);
  }, [sortedItems, page, pageSize]);

  const totalNetRevenue = useMemo(
    () =>
      Math.round(
        invoices.reduce((sum, inv) => {
          if (inv.status !== 'COMPLETED') return sum;
          const returnedFromRecords = (returnRecordsByOrder[inv.invoiceId] || []).reduce(
            (rs, rec) => rs + (rec.returnedAmount || 0),
            0
          );
          return sum + Math.max(0, inv.finalPaidAmount + (inv.debtAmount || 0) - returnedFromRecords);
        }, 0)
      ),
    [invoices, returnRecordsByOrder]
  );

  const toggleExpand = (invoiceId: string) => {
    setExpandedInvoiceId((prev) => (prev === invoiceId ? null : invoiceId));
  };

  return (
    <div className="inv-table-card">
      <div className="inv-card-header">
        <h3 className="inv-card-title">Danh sách hóa đơn</h3>
        <div className="inv-card-summary">
          <span>{invoices.length} hóa đơn</span>
          <span className="inv-card-summary-sep">·</span>
          <span>
            Doanh thu: <strong>{totalNetRevenue.toLocaleString('vi-VN')} đ</strong>
          </span>
        </div>
      </div>

      <div className="inv-table-scroll">
        <table className="inv-list-table">
          <colgroup>
            <col className="inv-col-w-145" />
            <col className="inv-col-w-145" />
            <col className="inv-col-w-12" />
            <col className="inv-col-w-95" />
            <col className="inv-col-w-8" />
            <col className="inv-col-w-95" />
            <col className="inv-col-w-85" />
            <col className="inv-col-w-105" />
            <col className="inv-col-w-13" />
          </colgroup>
          <thead>
            <tr>
              <th className="inv-th-left">
                <SortableHeader label="Mã hóa đơn" active={sort.key === 'invoiceId'} direction={sort.direction} onClick={() => handleSort('invoiceId')} />
              </th>
              <th className="inv-th-left">
                <SortableHeader label="Khách hàng" active={sort.key === 'customerName'} direction={sort.direction} onClick={() => handleSort('customerName')} />
              </th>
              <th className="inv-th-left">
                <SortableHeader label="Người tạo" active={sort.key === 'cashierName'} direction={sort.direction} onClick={() => handleSort('cashierName')} />
              </th>
              <th className="inv-th-right">
                <SortableHeader label="Tổng tiền" align="right" active={sort.key === 'totalMerchandiseAmount'} direction={sort.direction} onClick={() => handleSort('totalMerchandiseAmount')} />
              </th>
              <th className="inv-th-right">
                <SortableHeader label="Giảm giá" align="right" active={sort.key === 'totalDiscount'} direction={sort.direction} onClick={() => handleSort('totalDiscount')} />
              </th>
              <th className="inv-th-right">
                <SortableHeader label="Khách trả" align="right" active={sort.key === 'finalPaidAmount'} direction={sort.direction} onClick={() => handleSort('finalPaidAmount')} />
              </th>
              <th className="inv-th-left">
                <SortableHeader label="Phương thức" active={sort.key === 'paymentMethodLabel'} direction={sort.direction} onClick={() => handleSort('paymentMethodLabel')} />
              </th>
              <th className="inv-th-left">
                <SortableHeader label="Trạng thái" active={sort.key === 'status'} direction={sort.direction} onClick={() => handleSort('status')} />
              </th>
              <th className="inv-th-right">Thao tác</th>
            </tr>
          </thead>

          {isLoading ? (
            <tbody>
              <tr>
                <td colSpan={9} className="inv-state-cell">
                  <div className="inv-loading-inline">
                    <Loader2 size={18} className="animate-spin inv-text-teal" />
                    <span>Đang tải danh sách hóa đơn...</span>
                  </div>
                </td>
              </tr>
            </tbody>
          ) : loadError ? (
            <tbody>
              <tr>
                <td colSpan={9} className="inv-state-cell inv-text-danger">
                  {loadError}
                </td>
              </tr>
            </tbody>
          ) : paginatedInvoices.length === 0 ? (
            <tbody>
              <tr>
                <td colSpan={9} className="inv-state-cell">
                  Không tìm thấy hóa đơn nào phù hợp với bộ lọc.
                </td>
              </tr>
            </tbody>
          ) : (
            paginatedInvoices.map((inv) => {
              const isExpanded = expandedInvoiceId === inv.invoiceId;
              const isDebt =
                inv.status !== 'CANCELLED' &&
                ((inv.debtAmount !== undefined && inv.debtAmount > 0) ||
                  (inv.status === 'DEBT' && (!inv.debtAmount || inv.debtAmount > 0)));
              const isDebtMethod = inv.paymentMethod === 'DEBT' || inv.paymentMethod === 'CREDIT';
              const isCompleted = inv.status === 'COMPLETED';
              const hasReturns = (returnRecordsByOrder[inv.invoiceId]?.length ?? 0) > 0;
              const statusVariant = isCompleted
                ? hasReturns
                  ? 'inv-status--returned'
                  : 'inv-status--completed'
                : inv.status === 'PENDING_PAYMENT' || isDebt
                  ? 'inv-status--pending'
                  : 'inv-status--cancelled';
              const statusText = isCompleted
                ? hasReturns
                  ? 'Đã đổi/trả'
                  : 'Hoàn thành'
                : inv.status === 'PENDING_PAYMENT'
                  ? 'Chờ TT'
                  : isDebt
                    ? 'Còn nợ'
                    : 'Đã hủy';
              const displayStaff = cleanStaffName(inv.cashierName);
              const displayDate = formatShortOrderDateTime(inv.createdAtIso, inv.createdAt);
              const cleanOrderNote = stripInternalOrderTags(inv.note);

              return (
                <tbody key={inv.invoiceId}>
                  <tr
                    className={`inv-row ${isExpanded ? 'is-expanded' : ''}`}
                    title={isExpanded ? 'Bấm để đóng chi tiết' : 'Bấm để xem chi tiết hóa đơn'}
                    onClick={() => toggleExpand(inv.invoiceId)}
                  >
                    <td>
                      <div className="inv-code-cell">
                        <ChevronRight size={15} className="inv-chevron" />
                        <div className="inv-min-w-0">
                          <div className="inv-code-text" title={inv.invoiceId}>
                            {inv.invoiceId}
                          </div>
                          <div className="inv-sub-text">
                            {displayDate}
                            {inv.isOutsideShift ? ' · Ngoài ca' : ''}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div className="inv-primary-text" title={inv.customerName}>
                        {inv.customerName}
                      </div>
                      {inv.customerPhone && <div className="inv-sub-text">{inv.customerPhone}</div>}
                    </td>
                    <td>
                      <div className="inv-muted-text" title={displayStaff}>
                        {displayStaff}
                      </div>
                    </td>
                    <td className="inv-num inv-num--muted">
                      {inv.totalMerchandiseAmount.toLocaleString('vi-VN')} đ
                    </td>
                    <td className={`inv-num ${inv.totalDiscount > 0 ? 'inv-num--discount' : 'inv-num--zero'}`}>
                      {inv.totalDiscount > 0 ? `-${inv.totalDiscount.toLocaleString('vi-VN')} đ` : '—'}
                    </td>
                    <td className={`inv-num ${isDebt ? 'inv-num--debt' : 'inv-num--paid'}`}>
                      <div>
                        {(isDebt
                          ? inv.paidDebtAmount || inv.finalPaidAmount || 0
                          : inv.finalPaidAmount
                        ).toLocaleString('vi-VN')}{' '}
                        đ
                      </div>
                      {isDebt && (inv.debtAmount || 0) > 0 && (
                        <div className="inv-sub-text inv-sub-text--warn">
                          Nợ: {(inv.debtAmount || 0).toLocaleString('vi-VN')} đ
                        </div>
                      )}
                    </td>
                    <td>
                      <div
                        className={`inv-muted-text ${isDebtMethod ? 'inv-method-debt' : 'inv-method-normal'}`}
                      >
                        {inv.paymentMethod === 'MIXED'
                          ? 'Kết hợp'
                          : inv.paymentMethod === 'VIETQR' || inv.paymentMethod === 'BANK'
                            ? 'Chuyển khoản'
                            : inv.paymentMethodLabel}
                      </div>
                      {inv.paymentMethod === 'MIXED' &&
                        inv.paymentSplits &&
                        inv.paymentSplits.length > 0 && (
                          <div className="inv-sub-text">
                            {inv.paymentSplits
                              .map((s) =>
                                s.method === 'CASH'
                                  ? 'TM'
                                  : s.method === 'BANK' || s.method === 'VIETQR'
                                    ? 'CK'
                                    : 'Nợ'
                              )
                              .join(' + ')}
                          </div>
                        )}
                    </td>
                    <td className="inv-status-cell">
                      <span className={`inv-status ${statusVariant}`}>{statusText}</span>
                    </td>
                    <td className="inv-action-cell" onClick={(e) => e.stopPropagation()}>
                      <div className="inv-row-actions">
                        <button
                          type="button"
                          className="inv-act-btn"
                          title="In hóa đơn"
                          onClick={(e) => onPrintInvoice(inv, e)}
                        >
                          <Printer size={13} />
                          <span>In</span>
                        </button>
                        {isCompleted && (inv.overpaidAmount ?? 0) > 0 && !inv.overpaidRefunded && onRefundOverpayment && (
                          <button
                            type="button"
                            className="inv-act-btn inv-act-btn--amber"
                            title={`Thối lại ${Math.round(inv.overpaidAmount ?? 0).toLocaleString('vi-VN')} đ chuyển khoản dư`}
                            onClick={(e) => {
                              e.stopPropagation();
                              onRefundOverpayment(inv);
                            }}
                          >
                            Thối thừa
                          </button>
                        )}
                        {isCompleted && (
                          <button
                            type="button"
                            className="inv-act-btn inv-act-btn--teal"
                            title="Đổi hoặc trả hàng"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenReturnExchange(inv);
                            }}
                          >
                            <RotateCcw size={12} />
                            <span>Đổi/Trả</span>
                          </button>
                        )}
                        {!isCompleted && inv.status === 'PENDING_PAYMENT' && (
                          <button
                            type="button"
                            className="inv-act-btn inv-act-btn--danger"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenCancelInvoice(inv);
                            }}
                          >
                            Hủy
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>

                  {/* ACCORDION CHI TIẾT HÓA ĐƠN */}
                  {isExpanded && (
                    <tr>
                      <td colSpan={9} className="inv-detail-cell">
                        <div className="inv-detail-drawer">
                          <div className="inv-detail-top">
                            <div className="inv-detail-meta">
                              <span className="inv-detail-meta-item">
                                Hóa đơn: <strong>{inv.invoiceId}</strong>
                              </span>
                              <span className="inv-detail-meta-item">
                                Thu ngân:{' '}
                                <strong>
                                  {displayStaff}
                                  {inv.cashierId ? ` (${inv.cashierId})` : ''}
                                </strong>
                              </span>
                              {inv.branchName && inv.branchName !== '—' && (
                                <span className="inv-detail-meta-item">
                                  Chi nhánh: <strong>{inv.branchName}</strong>
                                </span>
                              )}
                              {inv.referenceCode && (
                                <span className="inv-detail-meta-item">
                                  Mã GD: <strong>{inv.referenceCode}</strong>
                                </span>
                              )}
                            </div>
                          </div>

                          {inv.status === 'CANCELLED' &&
                            (() => {
                              const cancelInfo = parseCancelOrderNote(inv.note);
                              return (
                                <div className="inv-detail-banner inv-detail-banner--danger">
                                  <div>
                                    <strong>Lý do hủy đơn:</strong>{' '}
                                    {cancelInfo.reason || 'Không ghi nhận lý do'}
                                  </div>
                                  {cancelInfo.detailNote && (
                                    <div>
                                      <strong>Giải trình:</strong> {cancelInfo.detailNote}
                                    </div>
                                  )}
                                  {cancelInfo.previousNote && (
                                    <div className="inv-cancel-prev-note">
                                      Ghi chú trước khi hủy: {cancelInfo.previousNote}
                                    </div>
                                  )}
                                </div>
                              );
                            })()}

                          {hasReturns && (
                            <div className="inv-detail-banner inv-detail-banner--info">
                              <div className="inv-return-history-title">
                                Lịch sử đổi/trả ({returnRecordsByOrder[inv.invoiceId].length} lần)
                              </div>
                              {returnRecordsByOrder[inv.invoiceId].map((record, idx) => (
                                <div key={record.code} className="inv-return-row">
                                  <div className="inv-return-row-info">
                                    <span className="inv-return-index">Lần {idx + 1}</span>
                                    <strong>{record.code}</strong>
                                    {record.sourceOrderCode !== inv.invoiceId && (
                                      <span className="inv-text-slate">
                                        (từ {record.sourceOrderCode})
                                      </span>
                                    )}
                                    <span className="inv-text-muted">· {record.createdAt}</span>
                                    <span>
                                      · Trả{' '}
                                      <strong className="inv-text-danger-dark">
                                        {record.returnedAmount.toLocaleString('vi-VN')} đ
                                      </strong>
                                    </span>
                                    <span>
                                      · Đổi mới{' '}
                                      <strong className="inv-text-teal">
                                        {record.newGoodsAmount.toLocaleString('vi-VN')} đ
                                      </strong>
                                    </span>
                                  </div>
                                  <div className="inv-return-row-actions">
                                    <button
                                      type="button"
                                      className="inv-act-btn"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onOpenReturnDetail(record);
                                      }}
                                    >
                                      <Eye size={12} />
                                      <span>Chi tiết</span>
                                    </button>
                                    {record.canExchangeAgain && (
                                      <button
                                        type="button"
                                        className="inv-act-btn inv-act-btn--teal"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          onOpenReturnExchange(
                                            mapBackendOrderToInvoice(record.rawOrder)
                                          );
                                        }}
                                        title="Đổi/trả tiếp các sản phẩm đổi mới trên phiếu này"
                                      >
                                        <RotateCcw size={12} />
                                        <span>Đổi/Trả tiếp</span>
                                      </button>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}

                          {inv.paymentMethod === 'MIXED' &&
                            inv.paymentSplits &&
                            inv.paymentSplits.length > 0 && (
                              <div className="inv-detail-banner inv-detail-banner--neutral">
                                <span className="inv-banner-lead">
                                  <Split size={13} className="inv-text-teal" /> Thanh toán kết hợp:
                                </span>
                                {inv.paymentSplits.map((sp, idx) => (
                                  <span key={idx} className="inv-tabular">
                                    {sp.method === 'CASH'
                                      ? 'Tiền mặt'
                                      : sp.method === 'BANK' || sp.method === 'VIETQR'
                                        ? 'Chuyển khoản'
                                        : 'Ghi nợ'}
                                    :{' '}
                                    <strong
                                      className={
                                        sp.method === 'CREDIT' || sp.method === 'DEBT'
                                          ? 'inv-text-warn'
                                          : 'inv-text-dark'
                                      }
                                    >
                                      {sp.amount.toLocaleString('vi-VN')} đ
                                    </strong>
                                  </span>
                                ))}
                              </div>
                            )}

                          {(inv.totalDiscount > 0 ||
                            Boolean(inv.appliedPromotionSummary) ||
                            Boolean(inv.appliedVoucherCode) ||
                            Boolean(inv.pointsRedeemed && inv.pointsRedeemed > 0) ||
                            inv.items.some((x) => x.isGift)) && (
                            <div className="inv-detail-banner inv-detail-banner--neutral">
                              <span className="inv-banner-lead">Ưu đãi áp dụng:</span>
                              {inv.appliedPromotionSummary && (
                                <span>
                                  {inv.appliedPromotionSummary}
                                  {inv.promotionDiscountAmount &&
                                  inv.promotionDiscountAmount > 0 &&
                                  !/\(-\s*[\d.,]+\s*đ\)/i.test(inv.appliedPromotionSummary)
                                    ? ` (-${inv.promotionDiscountAmount.toLocaleString('vi-VN')} đ)`
                                    : ''}
                                </span>
                              )}
                              {inv.appliedVoucherCode && (
                                <span>
                                  Voucher <strong>{inv.appliedVoucherCode}</strong> (-
                                  {(inv.voucherDiscountAmount || 0).toLocaleString('vi-VN')} đ)
                                </span>
                              )}
                              {Boolean(inv.pointsRedeemed && inv.pointsRedeemed > 0) && (
                                <span>
                                  Đổi <strong>{inv.pointsRedeemed} điểm</strong> (-
                                  {(inv.pointsDiscountAmount || 0).toLocaleString('vi-VN')} đ)
                                </span>
                              )}
                              {!inv.appliedPromotionSummary &&
                                !inv.appliedVoucherCode &&
                                !(inv.pointsRedeemed && inv.pointsRedeemed > 0) &&
                                inv.totalDiscount > 0 && (
                                  <span>
                                    Chiết khấu đơn:{' '}
                                    <strong>-{inv.totalDiscount.toLocaleString('vi-VN')} đ</strong>
                                  </span>
                                )}
                            </div>
                          )}

                          <div className="inv-detail-card">
                            <table className="inv-detail-table">
                              <thead>
                                <tr>
                                  <th className="inv-th-left">Mặt hàng</th>
                                  <th className="inv-th-left inv-w-130">Mã lô</th>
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
                                {inv.items.map((item) => {
                                  const returnedQty = getAllocationsReturnedQty(
                                    item.stockAllocations,
                                    item.quantity,
                                    item.conversionRate
                                  );
                                  const itemCostPrice = Number(item.costPriceAtSale || 0);
                                  const costTooltip = formatCostAllocationTooltip(
                                    item.stockAllocations,
                                    item.unitName,
                                    item.conversionRate
                                  );
                                  return (
                                    <tr key={item.itemId} className={item.isGift ? 'is-gift' : undefined}>
                                      <td className="inv-td-left">
                                        <div className="inv-item-name">
                                          {item.productName}
                                          {item.isGift && (
                                            <span className="inv-tag-gift">Quà tặng</span>
                                          )}
                                        </div>
                                        {item.sku && <div className="inv-item-sku">{item.sku}</div>}
                                      </td>
                                      <td className="inv-td-left inv-text-slate">
                                        {item.batchId || '—'}
                                      </td>
                                      <td className="inv-td-left inv-text-slate">
                                        {item.unitName}
                                      </td>
                                      <td className="inv-td-right inv-font-semibold">
                                        <span>{item.quantity}</span>
                                        {returnedQty > 0 && (
                                          <span className="inv-tag-return">
                                            Trả {Number(returnedQty.toFixed(3))}
                                          </span>
                                        )}
                                      </td>
                                      {isStoreOwner && (
                                        <td
                                          className={`inv-td-right ${itemCostPrice > 0 ? 'inv-text-muted' : 'inv-text-faint'}`}
                                          title={costTooltip}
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
                                        className={`inv-td-right ${item.discountAmount > 0 ? 'inv-text-danger' : 'inv-text-faint'}`}
                                      >
                                        {item.isGift || item.discountAmount <= 0
                                          ? '—'
                                          : `-${item.discountAmount.toLocaleString('vi-VN')} đ`}
                                      </td>
                                      <td className="inv-td-right inv-font-semibold inv-text-dark">
                                        {item.isGift
                                          ? '0 đ'
                                          : `${Math.round(item.totalAmount).toLocaleString('vi-VN')} đ`}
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
                                    {inv.items.reduce((sum, it) => sum + (it.quantity || 0), 0)}
                                  </strong>{' '}
                                  ({inv.items.length} dòng hàng)
                                </div>
                                {inv.status !== 'CANCELLED' && cleanOrderNote && (
                                  <div>Ghi chú: {cleanOrderNote}</div>
                                )}
                              </div>
                              <div className="inv-detail-summary-wrap">
                                {isStoreOwner &&
                                  (() => {
                                    const totalCost = inv.items.reduce(
                                      (sum, it) =>
                                        sum +
                                        Number(it.costPriceAtSale || 0) * Number(it.quantity || 0),
                                      0
                                    );
                                    if (totalCost <= 0) return null;
                                    const orderRevenue = Math.max(
                                      0,
                                      inv.totalMerchandiseAmount - inv.totalDiscount
                                    );
                                    const grossProfit = Math.round(orderRevenue - totalCost);
                                    const profitClass =
                                      grossProfit > 0
                                        ? 'inv-text-teal'
                                        : grossProfit < 0
                                          ? 'inv-text-danger'
                                          : 'inv-text-slate';
                                    return (
                                      <div className="inv-detail-cost-col">
                                        <div className="inv-detail-total-row">
                                          <span>Tổng giá vốn</span>
                                          <strong>
                                            {Math.round(totalCost).toLocaleString('vi-VN')} đ
                                          </strong>
                                        </div>
                                        {inv.status !== 'CANCELLED' && (
                                          <div className="inv-detail-total-row">
                                            <span>Lãi gộp</span>
                                            <strong className={profitClass}>
                                              {grossProfit.toLocaleString('vi-VN')} đ
                                            </strong>
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })()}
                                <div className="inv-detail-totals">
                                  <div className="inv-detail-total-row">
                                    <span>Tổng tiền hàng</span>
                                    <strong>
                                      {inv.totalMerchandiseAmount.toLocaleString('vi-VN')} đ
                                    </strong>
                                  </div>
                                  {inv.totalDiscount > 0 && (
                                    <div className="inv-detail-total-row">
                                      <span>Giảm giá</span>
                                      <strong className="inv-text-danger">
                                        -{inv.totalDiscount.toLocaleString('vi-VN')} đ
                                      </strong>
                                    </div>
                                  )}
                                  <div className="inv-detail-total-row inv-detail-total-row--final">
                                    <span>Khách đã trả</span>
                                    <strong>
                                      {(isDebt
                                        ? inv.paidDebtAmount || inv.finalPaidAmount || 0
                                        : inv.finalPaidAmount
                                      ).toLocaleString('vi-VN')}{' '}
                                      đ
                                    </strong>
                                  </div>
                                  {isDebt && (inv.debtAmount || 0) > 0 && (
                                    <div className="inv-detail-total-row">
                                      <span className="inv-text-warn">Còn ghi nợ</span>
                                      <strong className="inv-text-warn">
                                        {(inv.debtAmount || 0).toLocaleString('vi-VN')} đ
                                      </strong>
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              );
            })
          )}
        </table>
      </div>

      <TablePagination
        currentPage={page}
        pageSize={pageSize}
        totalItems={invoices.length}
        pageSizeOptions={[15, 24, 36, 48]}
        onPageChange={(p) => setPage(p)}
        onPageSizeChange={(s) => {
          setPageSize(s);
          setPage(1);
        }}
        itemLabel="hóa đơn"
      />
    </div>
  );
};
