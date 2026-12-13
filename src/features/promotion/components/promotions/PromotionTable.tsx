import { useState, type FC, Fragment } from 'react';
import { ChevronDown, ChevronRight, Edit2, Trash2, Loader2 } from 'lucide-react';
import type { PromotionItem, PromotionType, PromotionStatus } from '../../types/promotion.types';
import { TablePagination, SortableHeader, useTableSort } from '../../../../components/common';

interface PromotionTableProps {
  promotions: PromotionItem[];
  isLoading?: boolean;
  onEdit: (item: PromotionItem) => void;
  onToggleStatus: (id: string) => void;
  onDelete: (id: string) => void;
  branchMap?: Map<string, string>;
}

const PROMO_TYPE_LABELS: Record<PromotionType, string> = {
  ORDER_DISCOUNT: 'Chiết khấu đơn',
  BUY_X_GET_Y: 'Mua X tặng Y',
  PRODUCT_DISCOUNT: 'Giảm giá SP',
};

const PROMO_STATUS_META: Record<PromotionStatus, { label: string; tone: string }> = {
  ACTIVE: { label: 'Đang chạy', tone: 'active' },
  UPCOMING: { label: 'Sắp diễn ra', tone: 'upcoming' },
  PAUSED: { label: 'Tạm dừng', tone: 'paused' },
  EXPIRED: { label: 'Đã kết thúc', tone: 'expired' },
};

/** Định dạng ngày YYYY-MM-DD sang dd/MM/yyyy để hiển thị trên bảng. */
function formatDateVn(raw?: string): string {
  return raw ? raw.replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$3/$2/$1') : '—';
}

/** Bảng danh sách chương trình khuyến mãi (hỗ trợ sắp xếp, phân trang và mở rộng xem chi tiết các bậc thang). */
export const PromotionTable: FC<PromotionTableProps> = ({
  promotions,
  isLoading = false,
  onEdit,
  onToggleStatus,
  onDelete,
  branchMap,
}) => {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const { sort, handleSort, sortedItems } = useTableSort(promotions, {
    code: (item) => item.code,
    name: (item) => item.name,
    type: (item) => item.type,
    startDate: (item) => item.startDate,
    usageCount: (item) => item.usageCount,
    totalDiscountGiven: (item) => item.totalDiscountGiven,
    status: (item) => item.status,
  });

  const totalPages = Math.max(1, Math.ceil(sortedItems.length / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const paginatedPromotions = sortedItems.slice(
    (safeCurrentPage - 1) * pageSize,
    safeCurrentPage * pageSize
  );

  /** Mở rộng hoặc thu gọn dòng chi tiết bậc thang của 1 chương trình khuyến mãi. */
  const toggleExpand = (id: string) => {
    setExpandedId((prev) => (prev === id ? null : id));
  };

  return (
    <div className="so-list-table-card promo-table-card">
      <div className="promo-table-scroll">
        <table className="promo-list-table">
          <colgroup>
            <col style={{ width: '3.5%' }} />
            <col style={{ width: '11.5%' }} />
            <col style={{ width: '19.5%' }} />
            <col style={{ width: '11%' }} />
            <col style={{ width: '10.5%' }} />
            <col style={{ width: '13.5%' }} />
            <col style={{ width: '13.5%' }} />
            <col style={{ width: '10%' }} />
            <col style={{ width: '7%' }} />
          </colgroup>
          <thead>
            <tr>
              <th className="promo-th-center" aria-label="Mở rộng" />
              <th>
                <SortableHeader
                  label="Mã CTKM"
                  active={sort.key === 'code'}
                  direction={sort.direction}
                  onClick={() => handleSort('code')}
                />
              </th>
              <th>
                <SortableHeader
                  label="Tên chương trình"
                  active={sort.key === 'name'}
                  direction={sort.direction}
                  onClick={() => handleSort('name')}
                />
              </th>
              <th>
                <SortableHeader
                  label="Hình thức"
                  active={sort.key === 'type'}
                  direction={sort.direction}
                  onClick={() => handleSort('type')}
                />
              </th>
              <th>
                <SortableHeader
                  label="Thời gian"
                  active={sort.key === 'startDate'}
                  direction={sort.direction}
                  onClick={() => handleSort('startDate')}
                />
              </th>
              <th>Chi nhánh</th>
              <th className="promo-th-right">
                <SortableHeader
                  label="Ngân sách"
                  align="right"
                  active={sort.key === 'totalDiscountGiven'}
                  direction={sort.direction}
                  onClick={() => handleSort('totalDiscountGiven')}
                />
              </th>
              <th className="promo-th-center">
                <SortableHeader
                  label="Trạng thái"
                  align="center"
                  active={sort.key === 'status'}
                  direction={sort.direction}
                  onClick={() => handleSort('status')}
                />
              </th>
              <th className="promo-th-right">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr>
                <td colSpan={9} className="promo-table-empty">
                  <span className="promo-loading-inline">
                    <Loader2 size={16} className="animate-spin" />
                    <span>Đang tải danh sách khuyến mãi...</span>
                  </span>
                </td>
              </tr>
            ) : promotions.length === 0 ? (
              <tr>
                <td colSpan={9} className="promo-table-empty">
                  Không có chương trình khuyến mãi nào phù hợp với bộ lọc.
                </td>
              </tr>
            ) : (
              paginatedPromotions.map((item) => {
                const isExpanded = expandedId === item.id;
                const displayBranches = item.branches.map((b) => branchMap?.get(b) || b);
                const isAllBranches = item.branches.includes('ALL') || item.branches.length === 0;
                const statusMeta = PROMO_STATUS_META[item.status];
                const isExpired = item.status === 'EXPIRED';
                const isEnabled = item.status === 'ACTIVE' || item.status === 'UPCOMING';

                return (
                  <Fragment key={item.id}>
                    <tr className={isExpanded ? 'is-expanded' : undefined}>
                      <td className="promo-td-center">
                        <button
                          type="button"
                          onClick={() => toggleExpand(item.id)}
                          className="promo-expand-btn"
                          title="Xem chi tiết thể lệ áp dụng"
                          aria-expanded={isExpanded}
                        >
                          {isExpanded ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                        </button>
                      </td>

                      <td>
                        <span className="promo-code-link" title={item.code}>
                          {item.code}
                        </span>
                      </td>

                      <td>
                        <div className="promo-cell-primary" title={item.name}>
                          {item.name}
                        </div>
                        {item.description && (
                          <div className="promo-cell-sub" title={item.description}>
                            {item.description}
                          </div>
                        )}
                      </td>

                      <td>
                        <span className="promo-cell-text">{PROMO_TYPE_LABELS[item.type]}</span>
                      </td>

                      <td>
                        <div className="promo-date-main">{formatDateVn(item.startDate)}</div>
                        <div className="promo-cell-sub promo-tabular">
                          → {formatDateVn(item.endDate)}
                        </div>
                      </td>

                      <td>
                        <div
                          className="promo-cell-text"
                          title={
                            isAllBranches
                              ? 'Áp dụng toàn bộ chi nhánh'
                              : displayBranches.join(', ')
                          }
                        >
                          {isAllBranches ? (
                            'Toàn hệ thống'
                          ) : (
                            <>
                              {displayBranches[0]}
                              {displayBranches.length > 1 && (
                                <span className="promo-branch-extra">
                                  {' '}
                                  (+{displayBranches.length - 1})
                                </span>
                              )}
                            </>
                          )}
                        </div>
                      </td>

                      <td className="promo-td-right">
                        <div className="promo-money-main">
                          {item.totalDiscountGiven.toLocaleString('vi-VN')} đ
                        </div>
                        <div className="promo-cell-sub promo-tabular">
                          {item.usageCount.toLocaleString('vi-VN')} lượt
                          {item.budgetLimit && item.budgetLimit > 0
                            ? ` · / ${item.budgetLimit.toLocaleString('vi-VN')} đ`
                            : ' · Không giới hạn'}
                        </div>
                      </td>

                      <td className="promo-td-center">
                        <select
                          value={isExpired ? 'EXPIRED' : isEnabled ? 'ACTIVE' : 'PAUSED'}
                          aria-label={`Trạng thái CTKM ${item.code}`}
                          disabled={isExpired}
                          onChange={(e) => {
                            const wantEnabled = e.target.value === 'ACTIVE';
                            if (!isExpired && wantEnabled !== isEnabled) {
                              onToggleStatus(item.id);
                            }
                          }}
                          className={`promo-status-select promo-status-select--${statusMeta.tone}`}
                          title={
                            isExpired ? 'Chương trình đã hết hạn' : 'Đổi trạng thái chương trình'
                          }
                        >
                          {isExpired ? (
                            <option value="EXPIRED">{statusMeta.label}</option>
                          ) : (
                            <>
                              <option value="ACTIVE">
                                {item.status === 'UPCOMING' ? 'Sắp diễn ra' : 'Đang chạy'}
                              </option>
                              <option value="PAUSED">Tạm dừng</option>
                            </>
                          )}
                        </select>
                      </td>

                      <td className="promo-td-right">
                        <div className="promo-row-actions">
                          <button
                            type="button"
                            onClick={() => onEdit(item)}
                            className="so-list-action-btn so-list-action-btn--icon"
                            title="Chỉnh sửa chương trình"
                            aria-label={`Sửa ${item.name}`}
                          >
                            <Edit2 size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDelete(item.id)}
                            className="so-list-action-btn so-list-action-btn--icon so-list-action-btn--danger"
                            disabled={item.status === 'ACTIVE'}
                            title={
                              item.status === 'ACTIVE'
                                ? 'Tạm ngưng chương trình trước khi xóa'
                                : 'Xóa chương trình'
                            }
                            aria-label={`Xóa ${item.name}`}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>

                    {isExpanded && (
                      <tr className="promo-accordion-row">
                        <td colSpan={9}>
                          <div className="accordion-wrapper">
                            <div className="promo-accordion-head">
                              <strong>
                                {item.type === 'PRODUCT_DISCOUNT'
                                  ? 'Sản phẩm áp dụng giảm giá'
                                  : 'Thể lệ bậc thang'}
                                {' '}({item.tiers.length})
                              </strong>
                              <span className="promo-cell-sub">
                                Hình thức: {PROMO_TYPE_LABELS[item.type]}
                              </span>
                            </div>

                            {item.tiers.length === 0 ? (
                              <div className="promo-sub-empty">
                                Chưa có mức bậc thang nào được thiết lập cho chương trình này.
                              </div>
                            ) : (
                              <div className="voucher-codes-table-container">
                                <table className="promo-sub-table">
                                  <thead>
                                    <tr>
                                      <th style={{ width: 84 }}>
                                        {item.type === 'PRODUCT_DISCOUNT' ? 'STT' : 'Bậc'}
                                      </th>
                                      <th>Điều kiện áp dụng</th>
                                      <th>Mức ưu đãi</th>
                                      <th style={{ width: 130 }}>Giảm tối đa</th>
                                      <th>Chi tiết</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {item.tiers.map((tier) => {
                                      let tierDescription = `Trừ trực tiếp ${tier.discountValue.toLocaleString('vi-VN')} đ vào hóa đơn`;
                                      if (item.type === 'BUY_X_GET_Y') {
                                        const unitPart = tier.buyUnit ? `${tier.buyUnit} ` : '';
                                        tierDescription = `Mua đủ ${tier.requiredQty || 1} ${unitPart}${tier.buyProductName || 'sản phẩm bất kỳ'} tặng ${tier.giftQty || 1} ${tier.giftUnit || ''} ${tier.giftProductName || 'quà tặng'}`;
                                      } else {
                                        if (tier.discountType === 'PERCENT') {
                                          const capText = tier.maxDiscount ? ` (tối đa ${tier.maxDiscount.toLocaleString('vi-VN')} đ)` : '';
                                          tierDescription = `Giảm ${tier.discountValue}% tổng tiền hàng${capText}`;
                                        }
                                        if (tier.giftProductName) {
                                          tierDescription += ` kèm quà tặng ${tier.giftProductName}`;
                                        }
                                      }

                                      return (
                                      <tr key={tier.id}>
                                        <td className="promo-tabular">
                                          {item.type === 'PRODUCT_DISCOUNT'
                                            ? tier.tierLevel
                                            : `Bậc ${tier.tierLevel}`}
                                        </td>
                                        <td>
                                          {item.type === 'PRODUCT_DISCOUNT' ? (
                                            <strong>{tier.buyProductName || 'Chưa chọn sản phẩm'}</strong>
                                          ) : item.type === 'BUY_X_GET_Y' ? (
                                            <>
                                              Mua từ{' '}
                                              <strong>
                                                {tier.requiredQty || 1}{' '}
                                                {tier.buyUnit ? `${tier.buyUnit} ` : ''}×{' '}
                                                {tier.buyProductName || 'sản phẩm bất kỳ'}
                                              </strong>
                                            </>
                                          ) : tier.minOrderValue !== undefined ? (
                                            <>
                                              Đơn từ{' '}
                                              <strong>
                                                {tier.minOrderValue.toLocaleString('vi-VN')} đ
                                              </strong>
                                            </>
                                          ) : tier.requiredQty !== undefined ? (
                                            <>
                                              Mua từ <strong>{tier.requiredQty} sản phẩm</strong>
                                            </>
                                          ) : (
                                            'Áp dụng trực tiếp'
                                          )}
                                        </td>
                                        <td>
                                          {item.type !== 'BUY_X_GET_Y' && (
                                            <div className="promo-money-main">
                                              {tier.discountType === 'PERCENT'
                                                ? `Giảm ${tier.discountValue}%`
                                                : `Giảm ${tier.discountValue.toLocaleString('vi-VN')} đ`}
                                            </div>
                                          )}
                                          {(tier.giftProductName || item.type === 'BUY_X_GET_Y') && (
                                            <div className="promo-gift-text">
                                              Tặng {tier.giftQty || 1} {tier.giftUnit || 'Cái'}{' '}
                                              {tier.giftProductName || 'Quà tặng KM'}
                                            </div>
                                          )}
                                        </td>
                                        <td className="promo-tabular">
                                          {tier.maxDiscount !== undefined &&
                                          item.type !== 'BUY_X_GET_Y'
                                            ? `${tier.maxDiscount.toLocaleString('vi-VN')} đ`
                                            : 'Không giới hạn'}
                                        </td>
                                        <td className="promo-cell-sub">{tierDescription}</td>
                                      </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <TablePagination
        currentPage={safeCurrentPage}
        pageSize={pageSize}
        totalItems={promotions.length}
        pageSizeOptions={[10, 20, 30, 50]}
        itemLabel="chương trình"
        onPageChange={setCurrentPage}
        onPageSizeChange={(newSize) => {
          setPageSize(newSize);
          setCurrentPage(1);
        }}
      />
    </div>
  );
};
