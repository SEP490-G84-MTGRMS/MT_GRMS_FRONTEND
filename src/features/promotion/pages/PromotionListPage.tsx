import { useState, useMemo, useRef, useEffect, useCallback, type FC } from 'react';
import { Loader2, Plus } from 'lucide-react';
import { AdminToast, type ToastState } from '../../admin/components';
import { ConfirmDialog } from '../../../components/common';
import { PromotionFilterBar } from '../components/promotions/PromotionFilterBar';
import { PromotionTable } from '../components/promotions/PromotionTable';
import { PromotionModal } from '../components/promotions/PromotionModal';
import {
  promotionApi,
  extractPromotionApiError,
  toLocalDateInput,
  type PromotionDto,
} from '../api/promotionApi';
import { employeeApi } from '../../employee/api/employeeApi';
import type {
  PromotionItem,
  PromotionFilterState,
  PromotionType,
  PromotionStatus,
  PromotionTier,
} from '../types/promotion.types';
import {
  BRANCH_CHANGED_EVENT,
  readSessionActiveBranch,
  useActiveBranchStore,
} from '../../../stores/useActiveBranchStore';
import '../promotion.css';

/** Tính trạng thái hiển thị của CTKM từ trạng thái kích hoạt và khoảng ngày áp dụng theo giờ local. */
const computePromotionStatus = (isActive: boolean, startDate?: string, endDate?: string): PromotionStatus => {
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  if (endDate && today > endDate) return 'EXPIRED';
  if (!isActive) return 'PAUSED';
  if (startDate && today < startDate) return 'UPCOMING';
  return 'ACTIVE';
};

/** Màn hình quản lý Chương trình khuyến mãi: lọc theo chi nhánh/loại/trạng thái, tạo/sửa/bật-tắt và xóa mềm. */
export const PromotionListPage: FC = () => {
  const [promotions, setPromotions] = useState<PromotionItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [dbBranches, setDbBranches] = useState<Array<{ id: string; name: string }>>([]);
  const [filter, setFilter] = useState<PromotionFilterState>({
    searchTerm: '',
    type: 'ALL',
    status: 'ALL',
    branch: 'ALL',
  });
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingPromo, setEditingPromo] = useState<PromotionItem | null>(null);
  const [deleteTargetPromo, setDeleteTargetPromo] = useState<PromotionItem | null>(null);
  const loadRequestIdRef = useRef(0);

  const storeActiveBranch = useActiveBranchStore((s) => s.activeBranch);

  useEffect(() => {
    const branch = storeActiveBranch ?? readSessionActiveBranch();
    if (branch) {
      setFilter((prev) => ({
        ...prev,
        branch: branch.id === 'ALL' ? 'ALL' : (branch.name || branch.id),
      }));
    }
  }, [storeActiveBranch]);

  useEffect(() => {
    employeeApi.getBranches().then((list) => {
      if (Array.isArray(list)) {
        setDbBranches(list.map((b) => ({ id: b.id, name: b.name })));
      }
    }).catch(() => { });

    // Đồng bộ chi nhánh đang chọn từ TopNav
    const handleGlobalBranchChange = (e: Event) => {
      const customEvent = e as CustomEvent;
      const branch = customEvent.detail;
      if (branch) {
        setFilter((prev) => ({
          ...prev,
          branch: branch.id === 'ALL' ? 'ALL' : (branch.name || branch.id),
        }));
      }
    };

    window.addEventListener(BRANCH_CHANGED_EVENT, handleGlobalBranchChange);
    return () => {
      window.removeEventListener(BRANCH_CHANGED_EVENT, handleGlobalBranchChange);
    };
  }, []);

  const branchNames = useMemo(() => dbBranches.map((b) => b.name), [dbBranches]);
  const branchMap = useMemo(() => {
    const map = new Map<string, string>();
    dbBranches.forEach((b) => map.set(b.id, b.name));
    return map;
  }, [dbBranches]);

  /** Ánh xạ DTO khuyến mãi BE sang PromotionItem (giải mã bậc thang từ [TIERS_JSON], fallback sang dto.conditions nếu dữ liệu cũ). */
  const mapDtoToItem = useCallback((dto: PromotionDto): PromotionItem => {
    let parsedTiers: PromotionTier[] | null = null;
    let cleanDescription = dto.description || '';
    if (dto.description && dto.description.includes('[TIERS_JSON]')) {
      const match = dto.description.match(/\[TIERS_JSON\]([\s\S]*?)\[\/TIERS_JSON\]/);
      if (match && match[1]) {
        try {
          parsedTiers = JSON.parse(match[1]) as PromotionTier[];
          cleanDescription = dto.description.replace(/\[TIERS_JSON\][\s\S]*?\[\/TIERS_JSON\]/g, '').trim();
        } catch (e) {
          console.warn('Failed to parse tiers from description:', e);
        }
      }
    }

    let fallbackTiers: PromotionTier[] = [];
    if (!parsedTiers && dto.conditions?.length) {
      if (dto.type === 'BUY_X_GET_Y') {
        const buyCond = dto.conditions.find((c) => c.productRole === 'BUY');
        const giftConds = dto.conditions.filter((c) => c.productRole === 'GIFT');
        const targetGiftConds = giftConds.length > 0 ? giftConds : dto.conditions;
        fallbackTiers = targetGiftConds.map((c, i) => {
          let unit = 'Cái';
          if (c.note && c.note.startsWith('ĐVT: ')) {
            unit = c.note.replace('ĐVT: ', '').trim();
          }
          return {
            id: c.id || `tier-${i}`,
            tierLevel: i + 1,
            discountType: 'PERCENT' as const,
            discountValue: 0,
            buyProductId:
              buyCond?.productId && buyCond.productId !== '00000000-0000-0000-0000-000000000000'
                ? buyCond.productId
                : undefined,
            buyProductName: buyCond?.productName,
            requiredQty: buyCond?.minQty || c.minQty || 1,
            giftProductId:
              c.productId && c.productId !== '00000000-0000-0000-0000-000000000000' ? c.productId : undefined,
            giftProductName: c.productName,
            giftUnit: unit,
            giftQty: buyCond ? c.minQty || 1 : 1,
          };
        });
      } else {
        fallbackTiers = dto.conditions.map((c, i) => {
          let unit = 'Cái';
          if (c.note && c.note.startsWith('ĐVT: ')) {
            unit = c.note.replace('ĐVT: ', '').trim();
          }
          return {
            id: c.id || `tier-${i}`,
            tierLevel: i + 1,
            minOrderValue: dto.minOrderValue,
            discountType: (dto.discountValue <= 100 ? 'PERCENT' : 'FIXED_AMOUNT') as 'PERCENT' | 'FIXED_AMOUNT',
            discountValue: c.discountValue ?? dto.discountValue,
            maxDiscount: dto.maxDiscountAmount,
            requiredQty: c.minQty,
            giftProductId:
              c.productId && c.productId !== '00000000-0000-0000-0000-000000000000' ? c.productId : undefined,
            giftProductName: c.productName,
            giftUnit: unit,
            giftQty: c.minQty,
          };
        });
      }
    }

    const tiers = parsedTiers && parsedTiers.length > 0
      ? parsedTiers
      : fallbackTiers.length > 0
        ? fallbackTiers
        : [
          {
            id: `tier-1`,
            tierLevel: 1,
            minOrderValue: dto.minOrderValue,
            discountType: (dto.discountValue <= 100 ? 'PERCENT' : 'FIXED_AMOUNT') as 'PERCENT' | 'FIXED_AMOUNT',
            discountValue: dto.discountValue,
            maxDiscount: dto.maxDiscountAmount,
            giftUnit: 'Cái',
          },
        ];

    const start = toLocalDateInput(dto.startDate);
    const end = toLocalDateInput(dto.endDate);
    const computedStatus = computePromotionStatus(Boolean(dto.isActive), start, end);

    const branches = dto.targetBranches
      ? dto.targetBranches.split(',').map((b: string) => b.trim()).filter(Boolean)
      : ['ALL'];

    return {
      id: dto.id,
      code: dto.promotionCode,
      name: dto.promotionName,
      type: (dto.type as PromotionType) || 'ORDER_DISCOUNT',
      startDate: start,
      endDate: end,
      status: computedStatus,
      isActive: Boolean(dto.isActive),
      branches,
      tiers,
      usageCount: dto.usedCount,
      budgetLimit: dto.budgetLimit,
      totalDiscountGiven: dto.totalDiscountGiven,
      description: cleanDescription,
      createdAt: dto.createdAt?.slice(0, 10) || '',
    };
  }, []);

  /** Tải danh sách chương trình khuyến mãi từ BE (dùng requestId guard tránh response cũ ghi đè). */
  const loadPromotions = useCallback(async () => {
    const requestId = ++loadRequestIdRef.current;
    setIsLoading(true);
    setLoadError(null);
    try {
      const res = await promotionApi.getPromotions({
        pageIndex: 1,
        pageSize: 100,
        searchTerm: filter.searchTerm || undefined,
        type: filter.type !== 'ALL' ? filter.type : undefined,
        status: filter.status !== 'ALL' ? filter.status : undefined,
      });
      if (requestId !== loadRequestIdRef.current) return;
      if (res?.items) {
        setPromotions(res.items.map(mapDtoToItem));
      }
    } catch (err: unknown) {
      if (requestId !== loadRequestIdRef.current) return;
      setLoadError(extractPromotionApiError(err, 'Không thể tải danh sách chương trình khuyến mãi.'));
    } finally {
      if (requestId === loadRequestIdRef.current) {
        setIsLoading(false);
      }
    }
  }, [filter.searchTerm, filter.type, filter.status, mapDtoToItem]);

  useEffect(() => {
    void loadPromotions();
  }, [loadPromotions]);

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

  // Lọc cục bộ theo mã/tên, loại CTKM, trạng thái và chi nhánh (so khớp linh hoạt theo cả ID lẫn tên chi nhánh)
  const filteredPromotions = useMemo(() => {
    return promotions.filter((item) => {
      if (filter.searchTerm.trim()) {
        const query = filter.searchTerm.trim().toLowerCase();
        const matchCode = item.code.toLowerCase().includes(query);
        const matchName = item.name.toLowerCase().includes(query);
        if (!matchCode && !matchName) return false;
      }
      if (filter.type !== 'ALL' && item.type !== filter.type) {
        return false;
      }
      if (filter.status !== 'ALL' && item.status !== filter.status) {
        return false;
      }
      if (filter.branch !== 'ALL' && !item.branches.includes('ALL')) {
        const filterStr = filter.branch.toLowerCase();
        const matchedBranchObj = dbBranches.find(
          (b) => b.id.toLowerCase() === filterStr || b.name.toLowerCase().includes(filterStr) || filterStr.includes(b.name.toLowerCase())
        );
        const branchIdsToMatch = [filterStr];
        const branchNamesToMatch = [filterStr];
        if (matchedBranchObj) {
          branchIdsToMatch.push(matchedBranchObj.id.toLowerCase());
          branchNamesToMatch.push(matchedBranchObj.name.toLowerCase());
        }

        const matchesBranch = item.branches.some((b) => {
          const bLower = b.toLowerCase();
          if (bLower === 'all') return true;
          if (branchIdsToMatch.includes(bLower)) return true;
          if (branchNamesToMatch.some((name) => bLower.includes(name) || name.includes(bLower))) return true;
          const mappedName = branchMap.get(b)?.toLowerCase();
          if (mappedName && branchNamesToMatch.some((name) => mappedName.includes(name) || name.includes(mappedName))) return true;
          return false;
        });
        if (!matchesBranch) return false;
      }
      return true;
    });
  }, [promotions, filter, dbBranches, branchMap]);

  // Handlers
  const handleOpenCreate = () => {
    setEditingPromo(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (item: PromotionItem) => {
    setEditingPromo(item);
    setIsModalOpen(true);
  };

  /** Bật/tắt trạng thái kích hoạt CTKM (khóa đổi trạng thái khi chương trình đã EXPIRED). */
  const handleToggleStatus = async (id: string) => {
    const target = promotions.find((p) => p.id === id);
    if (!target) return;
    if (target.status === 'EXPIRED') {
      showToast('Chương trình đã hết hạn, không thể thay đổi trạng thái.', 'error');
      return;
    }
    try {
      const serverActive = await promotionApi.togglePromotionStatus(id);
      const nextActive = typeof serverActive === 'boolean' ? serverActive : !target.isActive;
      const nextStatus = computePromotionStatus(nextActive, target.startDate, target.endDate);
      setPromotions((prev) =>
        prev.map((item) => (item.id === id ? { ...item, isActive: nextActive, status: nextStatus } : item))
      );
      showToast(
        nextActive
          ? `Đã kích hoạt chương trình "${target.name}"!`
          : `Đã tạm dừng chương trình "${target.name}"!`,
        'info'
      );
    } catch (err: unknown) {
      showToast(
        extractPromotionApiError(err, 'Không thể cập nhật trạng thái chương trình khuyến mãi.'),
        'error'
      );
    }
  };

  /** Mở hộp thoại xác nhận xóa CTKM (chặn xóa khi chương trình đang ở trạng thái ACTIVE). */
  const handleDelete = (id: string) => {
    const promo = promotions.find((p) => p.id === id);
    if (!promo) return;
    if (promo.status === 'ACTIVE') {
      showToast('Không thể xóa chương trình đang chạy. Hãy tạm ngưng chương trình trước.', 'error');
      return;
    }
    setDeleteTargetPromo(promo);
  };

  /** Xóa chương trình khuyến mãi: chỉ đóng hộp thoại sau khi BE xác nhận xóa thành công. */
  const confirmDeletePromo = async () => {
    if (!deleteTargetPromo || isDeleting) return;
    const target = deleteTargetPromo;
    try {
      setIsDeleting(true);
      await promotionApi.deletePromotion(target.id);
      setPromotions((prev) => prev.filter((item) => item.id !== target.id));
      setDeleteTargetPromo(null);
      showToast(`Đã xóa chương trình "${target.name}" thành công!`, 'warning');
    } catch (err: unknown) {
      showToast(
        extractPromotionApiError(err, 'Không thể xóa chương trình. Vui lòng kiểm tra trạng thái và thử lại.'),
        'error'
      );
    } finally {
      setIsDeleting(false);
    }
  };

  /** Callback sau khi PromotionModal tự lưu thành công lên BE. */
  const handlePromoSaved = async (promoName: string, isEdit: boolean) => {
    await loadPromotions();
    setEditingPromo(null);
    showToast(
      isEdit
        ? `Đã cập nhật chương trình "${promoName}" thành công!`
        : `Đã tạo chương trình "${promoName}" thành công!`
    );
  };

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
          <span>Khuyến mãi</span>
          {isLoading && <Loader2 size={16} className="animate-spin promo-header-spinner" />}
        </h1>
        <div className="so-list-header-actions">
          <button type="button" onClick={handleOpenCreate} className="promo-btn-primary">
            <Plus size={14} />
            <span>Tạo chương trình</span>
          </button>
        </div>
      </div>

      <div className="promo-filter-wrap">
        <PromotionFilterBar
          filter={filter}
          onFilterChange={setFilter}
          onRefresh={loadPromotions}
        />
      </div>

      {loadError && (
        <div role="alert" className="promo-validation-summary">
          {loadError}
        </div>
      )}

      <PromotionTable
        promotions={filteredPromotions}
        isLoading={isLoading}
        onEdit={handleOpenEdit}
        onToggleStatus={handleToggleStatus}
        onDelete={handleDelete}
        branchMap={branchMap}
      />

      {/* Create / Edit Modal */}
      <PromotionModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingPromo(null);
        }}
        onSaved={handlePromoSaved}
        editingPromo={editingPromo}
        branches={branchNames}
      />

      {/* Confirm Delete Dialog */}
      <ConfirmDialog
        isOpen={Boolean(deleteTargetPromo)}
        title="Xóa chương trình khuyến mãi"
        message={`Bạn có chắc chắn muốn xóa chương trình "${deleteTargetPromo?.name || ''}" (${deleteTargetPromo?.code || ''})? Hành động này không thể hoàn tác.`}
        confirmLabel={isDeleting ? 'Đang xóa...' : 'Xóa chương trình'}
        variant="danger"
        onConfirm={confirmDeletePromo}
        onCancel={() => {
          if (!isDeleting) setDeleteTargetPromo(null);
        }}
      />
    </div>
  );
};
