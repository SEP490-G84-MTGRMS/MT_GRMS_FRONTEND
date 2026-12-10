import { useState, useMemo, useRef, useEffect, useCallback, type FC, type FormEvent } from 'react';
import {
  Loader2,
  Plus,
  Search,
  RotateCw,
  RotateCcw,
  X,
} from 'lucide-react';
import { AdminToast, type ToastState } from '../../admin/components';
import { ConfirmDialog } from '../../../components/common';
import { employeeApi } from '../../employee/api/employeeApi';
import { useBranchScope } from '../../../hooks/useBranchScope';
import { VoucherBatchTable } from '../components/vouchers/VoucherBatchTable';
import { VoucherBatchModal } from '../components/vouchers/VoucherBatchModal';
import { GenerateCodesModal } from '../components/vouchers/GenerateCodesModal';
import {
  promotionApi,
  extractPromotionApiError,
  toLocalDateInput,
  stripVoucherConfigTag,
  type VoucherBatchDto,
} from '../api/promotionApi';
import type {
  VoucherBatchItem,
  VoucherFilterState,
} from '../types/promotion.types';
import '../promotion.css';

/** Màn hình quản lý Đợt phát hành Voucher: tạo/sửa/xóa đợt, lọc theo chi nhánh, sinh mã hàng loạt và in phiếu 58mm. */
export const VoucherListPage: FC = () => {
  const { topbarBranch: activeBranch } = useBranchScope('store_owner');
  const [dbBranches, setDbBranches] = useState<Array<{ id: string; name: string }>>([]);
  const [batches, setBatches] = useState<VoucherBatchItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [filter, setFilter] = useState<VoucherFilterState>({
    searchTerm: '',
    discountType: 'ALL',
    status: 'ALL',
  });
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [editingBatch, setEditingBatch] = useState<VoucherBatchItem | null>(null);
  const [generateTargetBatch, setGenerateTargetBatch] = useState<VoucherBatchItem | null>(null);
  const [codesRefreshSignal, setCodesRefreshSignal] = useState<{ batchId: string; version: number } | null>(null);
  const [draftSearchTerm, setDraftSearchTerm] = useState('');
  const [deleteTargetBatch, setDeleteTargetBatch] = useState<VoucherBatchItem | null>(null);
  const loadRequestIdRef = useRef(0);

  useEffect(() => {
    employeeApi
      .getBranches()
      .then((list) => {
        if (Array.isArray(list)) {
          setDbBranches(list.map((b) => ({ id: b.id, name: b.name })));
        }
      })
      .catch(() => {});
  }, []);

  const branchMap = useMemo(() => {
    const map = new Map<string, string>();
    dbBranches.forEach((b) => map.set(b.id, b.name));
    return map;
  }, [dbBranches]);

  /** Ánh xạ DTO đợt voucher BE sang VoucherBatchItem (gỡ thẻ [CONFIG_JSON], suy luận cờ gộp KM và danh sách chi nhánh). */
  const mapDtoToBatch = useCallback((dto: VoucherBatchDto): VoucherBatchItem => {
    const rawDesc = dto.description || '';
    const cleanDescription = stripVoucherConfigTag(rawDesc);
    const allowWithPromotions =
      dto.allowWithPromotions !== undefined
        ? dto.allowWithPromotions
        : !rawDesc.includes('"allowWithPromotions":false');
    const branches = dto.targetBranches
      ? dto.targetBranches.split(',').map((b) => b.trim()).filter(Boolean)
      : ['ALL'];

    return {
      id: dto.id,
      batchCode: dto.batchCode,
      name: dto.name,
      discountType: dto.discountType,
      discountValue: dto.discountValue,
      minOrderValue: dto.minOrderValue,
      maxDiscount: dto.maxDiscountAmount ?? undefined,
      totalQuantity: dto.totalQuantity,
      usedQuantity: dto.usedQuantity,
      startDate: toLocalDateInput(dto.startDate),
      endDate: toLocalDateInput(dto.endDate),
      status: dto.status,
      prefix: dto.prefix,
      description: cleanDescription,
      allowWithPromotions,
      branches,
      codes: [],
    };
  }, []);

  /** Tải danh sách đợt voucher từ BE (dùng requestId guard tránh dữ liệu request cũ ghi đè). */
  const loadBatches = useCallback(async () => {
    const requestId = ++loadRequestIdRef.current;
    setIsLoading(true);
    setLoadError(null);
    try {
      const res = await promotionApi.getVoucherBatches({
        pageIndex: 1,
        pageSize: 100,
        searchTerm: filter.searchTerm || undefined,
        status: filter.status !== 'ALL' ? filter.status : undefined,
      });
      if (requestId !== loadRequestIdRef.current) return;
      if (res?.items) {
        setBatches(res.items.map(mapDtoToBatch));
      }
    } catch (err: unknown) {
      if (requestId !== loadRequestIdRef.current) return;
      setLoadError(extractPromotionApiError(err, 'Không thể tải danh sách đợt voucher từ máy chủ.'));
    } finally {
      if (requestId === loadRequestIdRef.current) {
        setIsLoading(false);
      }
    }
  }, [filter.searchTerm, filter.status, mapDtoToBatch]);

  useEffect(() => {
    void loadBatches();
  }, [loadBatches]);

  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const showToast = (message: string, type: ToastState['type'] = 'success') => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    setToast({ id: String(Date.now()), message, type });
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
    }, 3500);
  };

  // Lọc cục bộ theo từ khóa (mã đợt/tên/tiền tố), kiểu giảm giá, trạng thái và chi nhánh đang chọn trên thanh điều hướng
  const filteredBatches = useMemo(() => {
    return batches.filter((b) => {
      if (filter.searchTerm.trim()) {
        const query = filter.searchTerm.trim().toLowerCase();
        const matchCode = b.batchCode.toLowerCase().includes(query);
        const matchName = b.name.toLowerCase().includes(query);
        const matchPrefix = b.prefix.toLowerCase().includes(query);
        if (!matchCode && !matchName && !matchPrefix) return false;
      }
      if (filter.discountType !== 'ALL' && b.discountType !== filter.discountType) {
        return false;
      }
      if (filter.status !== 'ALL' && b.status !== filter.status) {
        return false;
      }
      if (activeBranch.id !== 'ALL') {
        const targetList = b.branches && b.branches.length > 0 ? b.branches : ['ALL'];
        const activeIdLower = activeBranch.id.toLowerCase();
        const activeNameLower = (activeBranch.name || '').toLowerCase();
        const matchesBranch = targetList.some((token) => {
          const t = token.toLowerCase();
          return t === 'all' || t === activeIdLower || (Boolean(activeNameLower) && t === activeNameLower);
        });
        if (!matchesBranch) return false;
      }
      return true;
    });
  }, [batches, filter, activeBranch.id, activeBranch.name]);

  /** Bật/tắt lưu hành đợt voucher theo kết quả trả về từ BE (khóa đối với đợt hết hạn hoặc hết mã). */
  const handleToggleBatchStatus = async (batchId: string) => {
    const target = batches.find((b) => b.id === batchId);
    if (!target) return;
    if (target.status === 'EXPIRED' || target.status === 'DEPLETED') {
      showToast('Đợt voucher đã hết hạn hoặc đã phát hết mã, không thể thay đổi trạng thái.', 'error');
      return;
    }

    try {
      const serverActive = await promotionApi.toggleVoucherBatchStatus(batchId);
      const nextIsActive = typeof serverActive === 'boolean' ? serverActive : target.status !== 'ACTIVE';
      const nextStatus = nextIsActive ? 'ACTIVE' : 'PAUSED';
      setBatches((prev) =>
        prev.map((b) => (b.id === batchId ? { ...b, status: nextStatus } : b))
      );
      showToast(
        nextIsActive
          ? `Đã kích hoạt lưu hành đợt "${target.name}"!`
          : `Đã tạm dừng đợt "${target.name}"!`,
        'info'
      );
    } catch (err: unknown) {
      showToast(extractPromotionApiError(err, 'Không thể cập nhật trạng thái đợt voucher.'), 'error');
    }
  };

  const handleOpenCreate = () => {
    setEditingBatch(null);
    setIsCreateModalOpen(true);
  };

  const handleOpenEdit = (batch: VoucherBatchItem) => {
    setEditingBatch(batch);
    setIsCreateModalOpen(true);
  };

  /** Mở hộp thoại xác nhận xóa đợt voucher (chặn xóa khi đợt đang ở trạng thái ACTIVE). */
  const handleDeleteBatch = (batchId: string) => {
    const target = batches.find((b) => b.id === batchId);
    if (!target) return;
    if (target.status === 'ACTIVE') {
      showToast('Không thể xóa đợt voucher đang lưu hành. Hãy tạm dừng trước khi xóa.', 'error');
      return;
    }
    setDeleteTargetBatch(target);
  };

  /** Xóa đợt voucher: chỉ đóng hộp thoại xác nhận sau khi BE xóa thành công. */
  const confirmDeleteBatch = async () => {
    if (!deleteTargetBatch || isDeleting) return;
    const target = deleteTargetBatch;
    try {
      setIsDeleting(true);
      await promotionApi.deleteVoucherBatch(target.id);
      setBatches((prev) => prev.filter((b) => b.id !== target.id));
      setDeleteTargetBatch(null);
      showToast(`Đã xóa đợt voucher "${target.name}" thành công!`);
    } catch (err: unknown) {
      showToast(
        extractPromotionApiError(err, 'Không thể xóa đợt voucher. Nếu đang chạy, hãy tạm dừng trước.'),
        'error'
      );
    } finally {
      setIsDeleting(false);
    }
  };

  /** Callback sau khi VoucherBatchModal tự lưu thành công lên BE. */
  const handleBatchSaved = async (batchName: string, isEdit: boolean) => {
    await loadBatches();
    showToast(
      isEdit
        ? `Đã cập nhật đợt voucher "${batchName}" thành công!`
        : `Đã phát hành đợt voucher "${batchName}" thành công!`
    );
  };

  /** Callback sau khi GenerateCodesModal tự sinh mã thành công lên BE. */
  const handleCodesGenerated = async (batchId: string, generatedCount: number) => {
    await loadBatches();
    setCodesRefreshSignal((prev) => ({
      batchId,
      version: (prev?.version ?? 0) + 1,
    }));
    showToast(`Đã sinh thành công ${generatedCount} mã voucher mới cho đợt!`);
  };

  const handleApplySearch = (e?: FormEvent) => {
    e?.preventDefault();
    setFilter((prev) => ({ ...prev, searchTerm: draftSearchTerm.trim() }));
  };

  const isFiltered = Boolean(
    draftSearchTerm || filter.searchTerm || filter.discountType !== 'ALL' || filter.status !== 'ALL'
  );

  return (
    <div className="promotion-page">
      {toast && (
        <AdminToast
          toast={toast}
          onClose={() => {
            if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
            setToast(null);
          }}
        />
      )}

      <div className="so-list-header">
        <h1 className="so-list-title">
          <span>Voucher</span>
          {isLoading && <Loader2 size={16} className="animate-spin promo-header-spinner" />}
        </h1>
        <div className="so-list-header-actions">
          <button type="button" onClick={handleOpenCreate} className="promo-btn-primary">
            <Plus size={14} />
            <span>Tạo đợt voucher</span>
          </button>
        </div>
      </div>

      <div className="promo-filter-wrap">
        <form onSubmit={handleApplySearch} className="so-list-filter">
          <div className="promo-filter-row">
            <div className="promo-filter-left">
              <div className="promo-search-wrap">
                <Search size={14} className="promo-search-icon" />
                <input
                  type="text"
                  value={draftSearchTerm}
                  onChange={(e) => setDraftSearchTerm(e.target.value)}
                  placeholder="Tìm mã đợt, tiền tố, tên đợt..."
                  className={`promo-search-input ${draftSearchTerm ? 'is-filled' : ''}`}
                />
                {draftSearchTerm && (
                  <button
                    type="button"
                    onClick={() => setDraftSearchTerm('')}
                    className="promo-search-clear"
                    aria-label="Xóa từ khóa"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>

              <div className="so-list-filter-field">
                <label htmlFor="voucher-filter-type" className="so-list-filter-label">
                  Loại ưu đãi:
                </label>
                <select
                  id="voucher-filter-type"
                  value={filter.discountType}
                  onChange={(e) => setFilter({ ...filter, discountType: e.target.value })}
                  className={`so-list-filter-select ${filter.discountType !== 'ALL' ? 'so-list-filter-select--active' : ''}`}
                >
                  <option value="ALL">Tất cả loại ưu đãi</option>
                  <option value="FIXED_AMOUNT">Giảm tiền mặt (VNĐ)</option>
                  <option value="PERCENT">Giảm phần trăm (%)</option>
                </select>
              </div>

              <div className="so-list-filter-field">
                <label htmlFor="voucher-filter-status" className="so-list-filter-label">
                  Trạng thái:
                </label>
                <select
                  id="voucher-filter-status"
                  value={filter.status}
                  onChange={(e) => setFilter({ ...filter, status: e.target.value })}
                  className={`so-list-filter-select ${filter.status !== 'ALL' ? 'so-list-filter-select--active' : ''}`}
                >
                  <option value="ALL">Tất cả trạng thái</option>
                  <option value="ACTIVE">Đang lưu hành</option>
                  <option value="PAUSED">Tạm dừng</option>
                  <option value="EXPIRED">Đã hết hạn</option>
                </select>
              </div>
            </div>

            <div className="so-list-filter-actions">
              <button type="submit" className="so-list-filter-search">
                <Search size={13} />
                <span>Tìm kiếm</span>
              </button>
              <button
                type="button"
                disabled={!isFiltered}
                onClick={() => {
                  setDraftSearchTerm('');
                  setFilter({ searchTerm: '', discountType: 'ALL', status: 'ALL' });
                }}
                className="so-list-filter-reset"
              >
                <RotateCcw size={13} />
                <span>Đặt lại</span>
              </button>
              <button
                type="button"
                onClick={() => void loadBatches()}
                className="so-list-filter-reset"
                title="Tải lại danh sách"
              >
                <RotateCw size={13} />
                <span>Làm mới</span>
              </button>
            </div>
          </div>
        </form>
      </div>

      {loadError && (
        <div role="alert" className="promo-validation-summary">
          {loadError}
        </div>
      )}

      <VoucherBatchTable
        batches={filteredBatches}
        isLoading={isLoading && batches.length === 0}
        branchMap={branchMap}
        codesRefreshSignal={codesRefreshSignal}
        onOpenGenerateCodes={(batch) => setGenerateTargetBatch(batch)}
        onToggleBatchStatus={handleToggleBatchStatus}
        onEdit={handleOpenEdit}
        onDelete={handleDeleteBatch}
      />

      {/* Create / Edit Batch Modal */}
      <VoucherBatchModal
        isOpen={isCreateModalOpen}
        onClose={() => {
          setIsCreateModalOpen(false);
          setEditingBatch(null);
        }}
        onSaved={handleBatchSaved}
        editingBatch={editingBatch}
        branches={dbBranches}
      />

      {/* Generate Extra Codes Modal */}
      <GenerateCodesModal
        isOpen={!!generateTargetBatch}
        onClose={() => setGenerateTargetBatch(null)}
        batch={generateTargetBatch}
        onGenerated={handleCodesGenerated}
      />

      <ConfirmDialog
        isOpen={!!deleteTargetBatch}
        title="Xác nhận xóa đợt voucher"
        message={deleteTargetBatch ? `Bạn có chắc chắn muốn xóa đợt voucher "${deleteTargetBatch.name}"?` : ''}
        confirmLabel={isDeleting ? 'Đang xóa...' : 'Xóa đợt voucher'}
        onConfirm={confirmDeleteBatch}
        onCancel={() => {
          if (!isDeleting) setDeleteTargetBatch(null);
        }}
      />
    </div>
  );
};
