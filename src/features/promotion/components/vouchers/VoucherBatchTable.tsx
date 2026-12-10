import { useState, useEffect, useRef, type FC, Fragment } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Copy,
  Plus,
  Check,
  Edit2,
  Trash2,
  RotateCw,
  Printer,
  Loader2,
} from 'lucide-react';
import type {
  VoucherBatchItem,
  VoucherBatchStatus,
  VoucherCodeStatus,
  VoucherCodeItem,
} from '../../types/promotion.types';
import { TablePagination, SortableHeader, useTableSort } from '../../../../components/common';
import { promotionApi, extractPromotionApiError, stripVoucherConfigTag } from '../../api/promotionApi';
import { VoucherPrintModal } from './VoucherPrintModal';

interface VoucherBatchTableProps {
  batches: VoucherBatchItem[];
  isLoading?: boolean;
  branchMap?: Map<string, string>;
  codesRefreshSignal?: { batchId: string; version: number } | null;
  onOpenGenerateCodes: (batch: VoucherBatchItem) => void;
  onToggleBatchStatus: (batchId: string) => void;
  onEdit: (batch: VoucherBatchItem) => void;
  onDelete: (batchId: string) => void;
}

const BATCH_STATUS_META: Record<VoucherBatchStatus, { label: string; tone: string }> = {
  ACTIVE: { label: 'Đang lưu hành', tone: 'active' },
  PAUSED: { label: 'Tạm dừng', tone: 'paused' },
  EXPIRED: { label: 'Đã hết hạn', tone: 'expired' },
  DEPLETED: { label: 'Đã phát hết', tone: 'neutral' },
};

const CODE_STATUS_META: Record<VoucherCodeStatus, { label: string; tone: string }> = {
  UNUSED: { label: 'Chưa dùng', tone: 'active' },
  USED: { label: 'Đã sử dụng', tone: 'neutral' },
  EXPIRED: { label: 'Hết hạn', tone: 'expired' },
  LOCKED: { label: 'Đang khóa', tone: 'paused' },
};

/** Định dạng ngày YYYY-MM-DD sang dd/MM/yyyy để hiển thị trên bảng. */
function formatDateVn(raw?: string): string {
  return raw ? raw.replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$3/$2/$1') : '—';
}

/** Chuyển mốc thời gian sử dụng voucher (ISO UTC) sang chuỗi dd/MM/yyyy HH:mm theo giờ local. */
function formatUsedAtLocal(raw?: string): string | undefined {
  if (!raw) return undefined;
  const normalized = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(raw) ? raw : `${raw}Z`;
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) return raw.slice(0, 16).replace('T', ' ');
  const dd = String(parsed.getDate()).padStart(2, '0');
  const mm = String(parsed.getMonth() + 1).padStart(2, '0');
  const yyyy = parsed.getFullYear();
  const hh = String(parsed.getHours()).padStart(2, '0');
  const min = String(parsed.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
}

/** Bảng danh sách đợt phát hành voucher kèm mở rộng xem danh sách mã con, sao chép mã và in phiếu nhiệt 58mm. */
export const VoucherBatchTable: FC<VoucherBatchTableProps> = ({
  batches,
  isLoading = false,
  branchMap,
  codesRefreshSignal,
  onOpenGenerateCodes,
  onToggleBatchStatus,
  onEdit,
  onDelete,
}) => {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [batchCodesMap, setBatchCodesMap] = useState<Record<string, VoucherCodeItem[]>>({});
  const [loadingCodesMap, setLoadingCodesMap] = useState<Record<string, boolean>>({});
  const [codesErrorMap, setCodesErrorMap] = useState<Record<string, string | null>>({});
  const copyTimerRef = useRef<number | null>(null);
  const [printModalState, setPrintModalState] = useState<{
    isOpen: boolean;
    batch: VoucherBatchItem | null;
    selectedCode: VoucherCodeItem | null;
  }>({
    isOpen: false,
    batch: null,
    selectedCode: null,
  });

  /** Tải danh sách mã voucher con của 1 đợt khi mở rộng dòng hoặc khi vừa sinh thêm mã mới. */
  const fetchCodesForBatch = async (batchId: string) => {
    setLoadingCodesMap((prev) => ({ ...prev, [batchId]: true }));
    setCodesErrorMap((prev) => ({ ...prev, [batchId]: null }));
    try {
      const res = await promotionApi.getVoucherCodes(batchId, { pageSize: 200 });
      if (res?.items) {
        const mapped: VoucherCodeItem[] = res.items.map((dto) => ({
          id: dto.id,
          code: dto.code,
          status: dto.status,
          customerName: dto.customerName,
          customerPhone: dto.customerPhone,
          orderCode: dto.orderCode,
          usedAt: formatUsedAtLocal(dto.usedAt),
          createdAt: dto.createdAt?.slice(0, 10),
        }));
        setBatchCodesMap((prev) => ({ ...prev, [batchId]: mapped }));
      }
    } catch (err: unknown) {
      setCodesErrorMap((prev) => ({
        ...prev,
        [batchId]: extractPromotionApiError(err, 'Không thể tải danh sách mã voucher.'),
      }));
    } finally {
      setLoadingCodesMap((prev) => ({ ...prev, [batchId]: false }));
    }
  };

  const { sort, handleSort, sortedItems } = useTableSort(batches, {
    batchCode: (b) => b.batchCode,
    name: (b) => b.name,
    discountValue: (b) => b.discountValue,
    usedQuantity: (b) => b.usedQuantity,
    startDate: (b) => b.startDate,
    status: (b) => b.status,
  });

  const totalPages = Math.max(1, Math.ceil(sortedItems.length / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const paginatedBatches = sortedItems.slice(
    (safeCurrentPage - 1) * pageSize,
    safeCurrentPage * pageSize
  );

  /** Mở rộng hoặc thu gọn danh sách mã con của 1 đợt voucher. */
  const toggleExpand = (id: string) => {
    const next = expandedId === id ? null : id;
    setExpandedId(next);
    if (next) {
      void fetchCodesForBatch(next);
    }
  };

  useEffect(() => {
    if (codesRefreshSignal?.batchId) {
      void fetchCodesForBatch(codesRefreshSignal.batchId);
    }
  }, [codesRefreshSignal]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  /** Sao chép mã voucher vào clipboard và hiện trạng thái đã chép trong 2 giây. */
  const handleCopy = (code: string) => {
    navigator.clipboard?.writeText(code);
    setCopiedCode(code);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => setCopiedCode(null), 2000);
  };

  return (
    <div className="so-list-table-card promo-table-card">
      <div className="promo-table-scroll">
        <table className="promo-list-table">
          <colgroup>
            <col style={{ width: '3.5%' }} />
            <col style={{ width: '12.5%' }} />
            <col style={{ width: '21%' }} />
            <col style={{ width: '21.5%' }} />
            <col style={{ width: '8%' }} />
            <col style={{ width: '11%' }} />
            <col style={{ width: '10.5%' }} />
            <col style={{ width: '12%' }} />
          </colgroup>
          <thead>
            <tr>
              <th className="promo-th-center" aria-label="Mở rộng" />
              <th>
                <SortableHeader
                  label="Mã đợt"
                  active={sort.key === 'batchCode'}
                  direction={sort.direction}
                  onClick={() => handleSort('batchCode')}
                />
              </th>
              <th>
                <SortableHeader
                  label="Tên đợt Voucher"
                  active={sort.key === 'name'}
                  direction={sort.direction}
                  onClick={() => handleSort('name')}
                />
              </th>
              <th>
                <SortableHeader
                  label="Ưu đãi & Điều kiện"
                  active={sort.key === 'discountValue'}
                  direction={sort.direction}
                  onClick={() => handleSort('discountValue')}
                />
              </th>
              <th className="promo-th-center">
                <SortableHeader
                  label="Sử dụng"
                  align="center"
                  active={sort.key === 'usedQuantity'}
                  direction={sort.direction}
                  onClick={() => handleSort('usedQuantity')}
                />
              </th>
              <th>
                <SortableHeader
                  label="Hiệu lực"
                  active={sort.key === 'startDate'}
                  direction={sort.direction}
                  onClick={() => handleSort('startDate')}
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
                <td colSpan={8} className="promo-table-empty">
                  <span className="promo-loading-inline">
                    <Loader2 size={16} className="animate-spin" />
                    <span>Đang tải danh sách đợt voucher...</span>
                  </span>
                </td>
              </tr>
            ) : batches.length === 0 ? (
              <tr>
                <td colSpan={8} className="promo-table-empty">
                  Không có đợt voucher nào phù hợp với bộ lọc.
                </td>
              </tr>
            ) : (
              paginatedBatches.map((batch) => {
                const isExpanded = expandedId === batch.id;
                const cleanDescription = stripVoucherConfigTag(batch.description);
                const canToggleBatch = batch.status !== 'EXPIRED' && batch.status !== 'DEPLETED';
                const statusMeta = BATCH_STATUS_META[batch.status];
                const expandedCodes = isExpanded ? (batchCodesMap[batch.id] ?? batch.codes ?? []) : [];
                const isLoadingCodes = isExpanded ? (loadingCodesMap[batch.id] ?? false) : false;
                const codesError = isExpanded ? (codesErrorMap[batch.id] ?? null) : null;
                const combineLabel = batch.allowWithPromotions !== false ? 'Gộp KM' : 'Độc lập';
                const branchLabel =
                  !batch.branches || batch.branches.length === 0 || batch.branches.includes('ALL')
                    ? 'Toàn hệ thống'
                    : batch.branches.map((b) => branchMap?.get(b) || b).join(', ');
                const metaLine = `${branchLabel} · ${combineLabel}`;

                return (
                  <Fragment key={batch.id}>
                    <tr className={isExpanded ? 'is-expanded' : undefined}>
                      <td className="promo-td-center">
                        <button
                          type="button"
                          onClick={() => toggleExpand(batch.id)}
                          className="promo-expand-btn"
                          title="Xem danh sách mã voucher"
                          aria-expanded={isExpanded}
                        >
                          {isExpanded ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                        </button>
                      </td>

                      <td>
                        <span className="promo-code-link" title={batch.batchCode}>
                          {batch.batchCode}
                        </span>
                      </td>

                      <td>
                        <div className="promo-cell-primary" title={batch.name}>
                          {batch.name}
                        </div>
                        <div className="promo-cell-sub" title={cleanDescription ? `${metaLine} — ${cleanDescription}` : metaLine}>
                          {metaLine}
                          {cleanDescription ? ` · ${cleanDescription}` : ''}
                        </div>
                      </td>

                      <td>
                        <div className="promo-money-main">
                          {batch.discountType === 'PERCENT'
                            ? `Giảm ${batch.discountValue}%`
                            : `Giảm ${batch.discountValue.toLocaleString('vi-VN')} đ`}
                        </div>
                        <div className="promo-cell-sub promo-tabular">
                          Đơn từ {batch.minOrderValue.toLocaleString('vi-VN')} đ
                          {batch.maxDiscount
                            ? ` · Tối đa ${batch.maxDiscount.toLocaleString('vi-VN')} đ`
                            : ''}
                        </div>
                      </td>

                      <td className="promo-td-center">
                        <span className="promo-money-main">
                          {batch.usedQuantity} / {batch.totalQuantity}
                        </span>
                      </td>

                      <td>
                        <div className="promo-date-main">{formatDateVn(batch.startDate)}</div>
                        <div className="promo-cell-sub promo-tabular">
                          → {formatDateVn(batch.endDate)}
                        </div>
                      </td>

                      <td className="promo-td-center">
                        <select
                          value={batch.status}
                          aria-label={`Trạng thái đợt ${batch.batchCode}`}
                          disabled={!canToggleBatch}
                          onChange={(e) => {
                            const nextStatus = e.target.value as VoucherBatchStatus;
                            if (canToggleBatch && nextStatus !== batch.status) {
                              onToggleBatchStatus(batch.id);
                            }
                          }}
                          className={`promo-status-select promo-status-select--${statusMeta.tone}`}
                          title={
                            !canToggleBatch
                              ? 'Đợt đã hết hạn hoặc hết mã'
                              : 'Đổi trạng thái đợt voucher'
                          }
                        >
                          {canToggleBatch ? (
                            <>
                              <option value="ACTIVE">Đang lưu hành</option>
                              <option value="PAUSED">Tạm dừng</option>
                            </>
                          ) : (
                            <option value={batch.status}>{statusMeta.label}</option>
                          )}
                        </select>
                      </td>

                      <td className="promo-td-right">
                        <div className="promo-row-actions">
                          <button
                            type="button"
                            onClick={() => onOpenGenerateCodes(batch)}
                            className="so-list-action-btn promo-gen-btn"
                            title="Phát hành thêm mã cho đợt này"
                          >
                            <Plus size={12} />
                            <span>Thêm mã</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onEdit(batch)}
                            className="so-list-action-btn so-list-action-btn--icon"
                            title="Chỉnh sửa đợt voucher"
                            aria-label={`Sửa ${batch.name}`}
                          >
                            <Edit2 size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDelete(batch.id)}
                            className="so-list-action-btn so-list-action-btn--icon so-list-action-btn--danger"
                            disabled={batch.status === 'ACTIVE'}
                            title={
                              batch.status === 'ACTIVE'
                                ? 'Tạm dừng đợt voucher trước khi xóa'
                                : 'Xóa đợt voucher'
                            }
                            aria-label={`Xóa ${batch.name}`}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>

                    {isExpanded && (
                      <tr className="promo-accordion-row">
                        <td colSpan={8}>
                          <div className="accordion-wrapper">
                            <div className="promo-accordion-head">
                              <div className="promo-accordion-title-group">
                                <strong>Danh sách mã trong đợt ({expandedCodes.length})</strong>
                                <span className="promo-cell-sub">
                                  Tiền tố: <code className="promo-inline-code">{batch.prefix}</code>
                                </span>
                                <button
                                  type="button"
                                  onClick={() => void fetchCodesForBatch(batch.id)}
                                  className="promo-sub-icon-btn"
                                  title="Tải lại danh sách mã"
                                  aria-label="Tải lại danh sách mã"
                                >
                                  <RotateCw size={13} className={isLoadingCodes ? 'animate-spin' : ''} />
                                </button>
                              </div>

                              {expandedCodes.some((c) => c.status === 'UNUSED') && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPrintModalState({
                                      isOpen: true,
                                      batch,
                                      selectedCode: null,
                                    })
                                  }
                                  className="so-list-action-btn so-list-action-btn--success"
                                  title="Xem trước và in phiếu voucher chưa dùng khổ 58mm"
                                >
                                  <Printer size={13} />
                                  <span>In phiếu voucher</span>
                                </button>
                              )}
                            </div>

                            {isLoadingCodes ? (
                              <div className="promo-sub-empty">
                                <span className="promo-loading-inline">
                                  <Loader2 size={15} className="animate-spin" />
                                  <span>Đang tải danh sách mã voucher...</span>
                                </span>
                              </div>
                            ) : codesError ? (
                              <div className="promo-sub-empty is-error">{codesError}</div>
                            ) : expandedCodes.length === 0 ? (
                              <div className="promo-sub-empty">
                                Chưa có mã voucher nào. Bấm <strong>Thêm mã</strong> để phát hành.
                              </div>
                            ) : (
                              <div className="voucher-codes-table-container">
                                <table className="promo-sub-table">
                                  <thead>
                                    <tr>
                                      <th>Mã voucher</th>
                                      <th style={{ width: 120 }}>Trạng thái</th>
                                      <th>Khách hàng</th>
                                      <th style={{ width: 155 }}>Hóa đơn</th>
                                      <th style={{ width: 145 }}>Thời điểm dùng</th>
                                      <th style={{ width: 135 }} className="promo-th-right">
                                        Thao tác
                                      </th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {expandedCodes.map((c) => {
                                      const codeMeta = CODE_STATUS_META[c.status];
                                      return (
                                        <tr key={c.id}>
                                          <td>
                                            <span className="promo-inline-code">{c.code}</span>
                                          </td>
                                          <td>
                                            <span
                                              className={`promo-status-tag promo-status-tag--${codeMeta.tone}`}
                                            >
                                              {codeMeta.label}
                                            </span>
                                          </td>
                                          <td>
                                            {c.customerName ? (
                                              <>
                                                <div className="promo-cell-primary">
                                                  {c.customerName}
                                                </div>
                                                {c.customerPhone && (
                                                  <div className="promo-cell-sub">
                                                    {c.customerPhone}
                                                  </div>
                                                )}
                                              </>
                                            ) : (
                                              <span className="promo-muted">—</span>
                                            )}
                                          </td>
                                          <td>
                                            {c.orderCode ? (
                                              <span className="promo-code-link">{c.orderCode}</span>
                                            ) : (
                                              <span className="promo-muted">—</span>
                                            )}
                                          </td>
                                          <td className="promo-cell-sub promo-tabular">
                                            {c.usedAt || '—'}
                                          </td>
                                          <td className="promo-td-right">
                                            <div className="promo-row-actions">
                                              {c.status === 'UNUSED' && (
                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    setPrintModalState({
                                                      isOpen: true,
                                                      batch,
                                                      selectedCode: c,
                                                    })
                                                  }
                                                  className="btn-copy-mini"
                                                  title="In phiếu voucher này"
                                                >
                                                  <Printer size={12} />
                                                  <span>In</span>
                                                </button>
                                              )}
                                              <button
                                                type="button"
                                                onClick={() => handleCopy(c.code)}
                                                className="btn-copy-mini"
                                                title="Sao chép mã"
                                              >
                                                {copiedCode === c.code ? (
                                                  <>
                                                    <Check size={12} color="#059669" />
                                                    <span>Đã chép</span>
                                                  </>
                                                ) : (
                                                  <>
                                                    <Copy size={12} />
                                                    <span>Chép</span>
                                                  </>
                                                )}
                                              </button>
                                            </div>
                                          </td>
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
        totalItems={batches.length}
        pageSizeOptions={[10, 20, 30, 50]}
        itemLabel="đợt voucher"
        onPageChange={setCurrentPage}
        onPageSizeChange={(newSize) => {
          setPageSize(newSize);
          setCurrentPage(1);
        }}
      />

      {printModalState.isOpen && printModalState.batch && (
        <VoucherPrintModal
          isOpen={printModalState.isOpen}
          onClose={() => setPrintModalState((prev) => ({ ...prev, isOpen: false }))}
          batch={printModalState.batch}
          branchMap={branchMap}
          initialCode={printModalState.selectedCode}
          availableCodes={batchCodesMap[printModalState.batch.id] ?? printModalState.batch.codes ?? []}
        />
      )}
    </div>
  );
};
