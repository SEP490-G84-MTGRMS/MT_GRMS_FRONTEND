import { useState, useEffect, useCallback } from 'react';
import type { FC } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import { ArrowLeft, ClipboardCheck, Loader2 } from 'lucide-react';
import { useAuthStore } from '../../../stores/useAuthStore';
import { AdminToast, type ToastState } from '../../admin/components';
import { branchApi } from '../../purchase-order/api/branchApi';
import type { BatchItem } from '../../batch/types/batch.types';
import { stocktakeApi } from '../api/stocktakeApi';
import type { UpsertStocktakeLineInput } from '../types/stocktake.types';
import { StocktakeAddProductModal } from '../components/StocktakeAddProductModal';
import {
  StocktakeFormHeaderCard,
  type StocktakeBranchOption,
} from '../components/form/StocktakeFormHeaderCard';
import {
  StocktakeProductEntryTable,
  type StocktakeCountPatch,
} from '../components/form/StocktakeProductEntryTable';
import { StocktakeFormFooter } from '../components/form/StocktakeFormFooter';
import {
  StocktakeSplitLotModal,
  type SplitLotConfirmPayload,
} from '../components/form/StocktakeSplitLotModal';
import {
  StocktakeMergeLotModal,
  type MergeLotsConfirmPayload,
} from '../components/form/StocktakeMergeLotModal';
import {
  fetchBranchInventoryProducts,
  fetchLatestOnHandForLines,
  type StocktakeCatalogProduct,
} from '../utils/stocktakeLotExpand';
import {
  buildCountUnitOptionsFromBatch,
  mergeProductUnitOptions,
} from '../utils/stocktakeCountUnit';
import { productApi } from '../../product/api/productApi';

interface LocationState {
  preselectedBatches?: Array<BatchItem & { confirmQty?: number }>;
  branchId?: string;
}

const STATUS_LABELS: Record<string, string> = {
  DRAFT: 'Bản nháp (Lưu tạm)',
  COMPLETED: 'Đã cân bằng kho',
};

const toDateKey = (value?: string | null): string => {
  if (!value) return '';
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) return trimmed.slice(0, 10);
  const d = new Date(trimmed);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const lineKey = (l: UpsertStocktakeLineInput) =>
  l.branchStockId || `${l.productId}_${toDateKey(l.expiryDate) || l.batchCode || ''}`;

const mapBatchToLine = (
  b: BatchItem & { confirmQty?: number }
): UpsertStocktakeLineInput => {
  const confirmed =
    typeof b.confirmQty === 'number' && b.confirmQty >= 0 ? b.confirmQty : b.qtyCurrent;
  const countOpts = buildCountUnitOptionsFromBatch(b);
  const stockUnit = countOpts[0]?.name || b.stockUnit || b.unit || 'Cái';
  const purchaseUnit = (b.unit || stockUnit).trim() || stockUnit;
  const purchaseRate =
    Number(b.purchaseToStockRate) > 0 ? Number(b.purchaseToStockRate) : 1;
  const defaultCount = countOpts[0];

  return {
    id: null,
    branchStockId: b.id,
    productId: b.productId,
    sku: b.sku,
    productName: b.productName,
    unit: defaultCount?.name || stockUnit,
    stockUnit,
    purchaseUnit,
    purchaseToStockRate: purchaseRate,
    countUnit: defaultCount?.name || stockUnit,
    countToStockRate: defaultCount?.toStockRate || 1,
    countUnitOptions: countOpts,
    batchCode: b.batchCode !== '—' ? b.batchCode : null,
    expiryDate: b.rawExpiryDate ? b.rawExpiryDate.slice(0, 10) : null,
    unitCost: b.costPrice || 0,
    systemQty: b.qtyCurrent,
    actualQty: confirmed,
    note: null,
  };
};

const formatBranchLabel = (code?: string | null, name?: string | null) =>
  `${code || ''} — ${name || ''}`.replace(/^ — /, '').replace(/ — $/, '').trim();

const toLocalDateTimeValue = (isoOrDate?: string | Date | null): string => {
  const d = isoOrDate ? new Date(isoOrDate) : new Date();
  const safe = Number.isNaN(d.getTime()) ? new Date() : d;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${safe.getFullYear()}-${pad(safe.getMonth() + 1)}-${pad(safe.getDate())}T${pad(safe.getHours())}:${pad(safe.getMinutes())}`;
};

export const StocktakeFormPage: FC<{ defaultRole?: 'store_owner' | 'employee' }> = ({
  defaultRole = 'store_owner',
}) => {
  const { id } = useParams<{ id: string }>();
  const isEditMode = Boolean(id);
  const navigate = useNavigate();
  const location = useLocation();
  const locState = (location.state as LocationState | null) || null;

  const user = useAuthStore((s) => s.user);
  const userRole = user?.role;
  const userBranchId = user?.branchId || '';
  const isStoreOwner =
    defaultRole === 'store_owner' ||
    userRole === 'STORE_OWNER' ||
    userRole === 'ADMIN';
  const canPickBranch = isStoreOwner && !isEditMode;
  const basePath = defaultRole === 'employee' ? '/employee/stocktakes' : '/store-owner/stocktakes';

  const [branches, setBranches] = useState<StocktakeBranchOption[]>([]);
  const [branchId, setBranchId] = useState<string>(userBranchId || locState?.branchId || '');
  const [stocktakeCode, setStocktakeCode] = useState<string>('');
  const [createdByName, setCreatedByName] = useState<string>(
    user?.fullName || (isStoreOwner ? 'Chủ cửa hàng' : 'Nhân viên')
  );
  const [stocktakeTime, setStocktakeTime] = useState<string>(() => toLocalDateTimeValue());
  const [status, setStatus] = useState<string>('DRAFT');
  const [reasonType, setReasonType] = useState<string>('PERIODIC');
  const [note, setNote] = useState<string>('');
  const [lines, setLines] = useState<UpsertStocktakeLineInput[]>([]);
  const [staleStockMap, setStaleStockMap] = useState<Record<string, number>>({});
  const [isRefreshingStock, setIsRefreshingStock] = useState(false);
  const [catalogProducts, setCatalogProducts] = useState<StocktakeCatalogProduct[]>([]);
  const [splitSourceIndex, setSplitSourceIndex] = useState<number | null>(null);
  const [mergeProductId, setMergeProductId] = useState<string | null>(null);
  const [isLoadingCatalog, setIsLoadingCatalog] = useState(false);
  const [searchKeyword, setSearchKeyword] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [isLoadingEdit, setIsLoadingEdit] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [addProductOpen, setAddProductOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const showToast = useCallback(
    (message: string, type: ToastState['type'] = 'error') => {
      setToast({ id: Date.now().toString(), message, type });
      setTimeout(() => setToast(null), 4500);
    },
    []
  );

  const extractErrorMessage = (err: unknown, fallback: string) => {
    const e = err as {
      response?: { data?: { message?: string; error?: string } };
      message?: string;
    };
    const apiMsg = e.response?.data?.message || e.response?.data?.error;
    if (apiMsg) return apiMsg;
    if (e.message && !/^Request failed with status code \d+$/i.test(e.message)) {
      return e.message;
    }
    return fallback;
  };

  const isStaleSnapshotError = (err: unknown): boolean => {
    const e = err as {
      response?: {
        status?: number;
        data?: {
          errorCode?: string;
          code?: string;
          message?: string;
          error?: string | { code?: string };
        };
      };
    };
    const data = e.response?.data;
    const code =
      data?.errorCode ||
      data?.code ||
      (typeof data?.error === 'object' ? data.error?.code : undefined) ||
      '';
    if (code === 'STOCKTAKE_STALE_SNAPSHOT' || code === 'CONCURRENCY_CONFLICT') {
      return true;
    }
    if (e.response?.status === 409) return true;
    const msg = data?.message || '';
    return msg.includes('đã thay đổi sau khi lập phiếu');
  };

  const syncStaleMapFromServer = useCallback(
    async (targetBranchId: string, targetLines: UpsertStocktakeLineInput[]) => {
      if (!targetBranchId || targetLines.length === 0) return;
      try {
        const latestMap = await fetchLatestOnHandForLines(targetBranchId, targetLines);
        const nextStale: Record<string, number> = {};
        for (const l of targetLines) {
          if (!l.branchStockId) continue;
          const liveQty = latestMap.get(l.branchStockId);
          if (liveQty !== undefined && liveQty !== l.systemQty) {
            nextStale[l.branchStockId] = liveQty;
          }
        }
        setStaleStockMap(nextStale);
      } catch {
        // Giữ nguyên toast lỗi chính nếu không tải được chi tiết từng lô
      }
    },
    []
  );

  const handleRefreshSystemQty = useCallback(async () => {
    if (!branchId || lines.length === 0) return;
    setIsRefreshingStock(true);
    try {
      const latestMap = await fetchLatestOnHandForLines(branchId, lines);
      const updatedCount = lines.reduce((acc, line) => {
        if (!line.branchStockId) return acc;
        const liveQty = latestMap.get(line.branchStockId);
        return liveQty !== undefined && liveQty !== line.systemQty ? acc + 1 : acc;
      }, 0);

      setLines((prev) =>
        prev.map((line) => {
          if (!line.branchStockId) return line;
          const liveQty = latestMap.get(line.branchStockId);
          if (liveQty === undefined || liveQty === line.systemQty) return line;
          // Nếu người kiểm chưa sửa actualQty (đang bằng tồn cũ) thì đồng bộ theo tồn mới;
          // nếu đã tự nhập số đếm thì giữ nguyên để họ kiểm tra và xác nhận lại.
          const userUntouched = line.actualQty === line.systemQty;
          return {
            ...line,
            systemQty: liveQty,
            actualQty: userUntouched ? liveQty : line.actualQty,
          };
        })
      );
      setStaleStockMap({});

      // Làm mới dropdown tìm sản phẩm trong nền
      fetchBranchInventoryProducts(branchId, '', 200)
        .then((items) => setCatalogProducts(items))
        .catch(() => undefined);

      if (updatedCount > 0) {
        showToast(
          `Đã cập nhật tồn hệ thống mới nhất cho ${updatedCount} lô. Vui lòng kiểm tra lại số Tồn thực tế trước khi hoàn tất.`,
          'warning'
        );
      } else {
        showToast('Tồn hệ thống trên phiếu đã khớp với dữ liệu mới nhất.', 'success');
      }
    } catch (err: unknown) {
      showToast(extractErrorMessage(err, 'Không thể tải tồn kho mới nhất.'), 'error');
    } finally {
      setIsRefreshingStock(false);
    }
  }, [branchId, lines, showToast]);

  const sortLinesByProduct = (list: UpsertStocktakeLineInput[]) =>
    [...list].sort((a, b) => {
      const c = (a.sku || '').localeCompare(b.sku || '');
      if (c !== 0) return c;
      return (a.batchCode || '').localeCompare(b.batchCode || '');
    });

  const enrichCountUnitsFromProduct = useCallback(async (productIds: string[]) => {
    const unique = [...new Set(productIds.filter(Boolean))];
    if (unique.length === 0) return;
    await Promise.all(
      unique.map(async (productId) => {
        try {
          const units = await productApi.getProductUnits(productId);
          if (!units.length) return;
          setLines((prev) =>
            prev.map((line) => {
              if (line.productId !== productId) return line;
              const merged = mergeProductUnitOptions(line.countUnitOptions || [], units);
              return { ...line, countUnitOptions: merged };
            })
          );
        } catch {
          // ignore
        }
      })
    );
  }, []);

  useEffect(() => {
    if (isEditMode) return;
    let mounted = true;
    branchApi
      .getBranches({ status: 'active', pageIndex: 1, pageSize: 100 })
      .then((res) => {
        if (!mounted) return;
        const list = (res.items || []).map((b) => ({
          id: b.id,
          label: formatBranchLabel(b.code, b.name) || b.name,
        }));
        setBranches(list);

        const preferred = userBranchId || locState?.branchId || '';
        const preferredOk = preferred && list.some((b) => b.id === preferred) ? preferred : '';
        const resolved = preferredOk || (isStoreOwner ? list[0]?.id || '' : '');

        if (!resolved) {
          showToast(
            isStoreOwner
              ? 'Chưa có chi nhánh nào trong hệ thống — hãy tạo chi nhánh trước.'
              : 'Tài khoản chưa được gán chi nhánh — không thể lập phiếu kiểm kê.',
            'error'
          );
          return;
        }
        setBranchId(resolved);

        const preselected = locState?.preselectedBatches;
        if (preselected?.length) {
          setLines(preselected.map(mapBatchToLine));
        }
      })
      .catch(() => {
        if (!mounted) return;
        showToast('Không thể tải danh sách chi nhánh.', 'error');
      });
    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEditMode]);

  useEffect(() => {
    if (!id) return;
    setIsLoadingEdit(true);
    stocktakeApi
      .getById(id)
      .then((detail) => {
        if (detail.reasonType === 'CUSTOMER_RETURN') {
          navigate(`${basePath}/${detail.id}`, {
            replace: true,
            state: {
              toastMessage: 'Phiếu kiểm kê hàng lỗi đổi/trả không hỗ trợ chỉnh sửa số liệu thủ công.',
              toastType: 'warning',
            },
          });
          return;
        }
        setBranchId(detail.branchId);
        setBranches((prev) => {
          if (prev.some((b) => b.id === detail.branchId)) return prev;
          const label =
            formatBranchLabel(detail.branchCode, detail.branchName) || detail.branchName;
          return [...prev, { id: detail.branchId, label }];
        });
        setStocktakeCode(detail.code || '');
        setCreatedByName(
          detail.createdByName || user?.fullName || (isStoreOwner ? 'Chủ cửa hàng' : 'Nhân viên')
        );
        setStocktakeTime(toLocalDateTimeValue(detail.createdAt));
        setStatus(detail.status);
        setReasonType(detail.reasonType || 'PERIODIC');
        setNote(detail.note || '');
        setLines(
          sortLinesByProduct(
            detail.lines.map((l) => ({
              id: l.id,
              branchStockId: l.branchStockId,
              productId: l.productId,
              sku: l.sku,
              productName: l.productName,
              unit: l.unit,
              stockUnit: l.unit,
              purchaseUnit: l.unit,
              purchaseToStockRate: 1,
              countUnit: l.unit,
              countToStockRate: 1,
              countUnitOptions: [{ name: l.unit || 'Cái', toStockRate: 1 }],
              batchCode: l.batchCode,
              expiryDate: l.expiryDate,
              unitCost: l.unitCost,
              systemQty: l.systemQty,
              actualQty: l.actualQty,
              note: l.note || null,
            }))
          )
        );
        const initialStale: Record<string, number> = {};
        for (const l of detail.lines) {
          if (
            l.branchStockId &&
            l.currentOnHandQty !== undefined &&
            l.currentOnHandQty !== l.systemQty
          ) {
            initialStale[l.branchStockId] = l.currentOnHandQty;
          }
        }
        setStaleStockMap(initialStale);
        void enrichCountUnitsFromProduct(detail.lines.map((l) => l.productId));
      })
      .catch((err) => {
        const msg =
          err instanceof Error ? err.message : 'Không thể tải phiếu kiểm kê để chỉnh sửa.';
        showToast(msg, 'error');
      })
      .finally(() => setIsLoadingEdit(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, showToast, user?.fullName, isStoreOwner]);

  const addBatchesToLines = useCallback(
    (batches: BatchItem[], toastOk = true) => {
      const withStock = batches.filter((b) => b.qtyCurrent > 0);
      if (withStock.length === 0) {
        showToast('Không có lô tồn kho (số lượng > 0) phù hợp để thêm.', 'warning');
        return;
      }
      setLines((prev) => {
        const existing = new Set(prev.map(lineKey));
        const mapped = withStock.map(mapBatchToLine).filter((m) => !existing.has(lineKey(m)));
        if (mapped.length === 0) {
          showToast('Sản phẩm này đã có đủ lô trên phiếu kiểm kê.', 'warning');
          return prev;
        }
        const productCount = new Set(mapped.map((m) => m.productId)).size;
        if (toastOk) {
          showToast(
            productCount === 1
              ? `Đã thêm ${mapped.length} lô của "${mapped[0].productName}".`
              : `Đã thêm ${mapped.length} lô từ ${productCount} sản phẩm.`,
            'success'
          );
        }
        void enrichCountUnitsFromProduct(mapped.map((m) => m.productId));
        return sortLinesByProduct([...prev, ...mapped]);
      });
    },
    [showToast, enrichCountUnitsFromProduct]
  );

  const handleCountUnitChange = (idx: number, unitName: string, toStockRate: number) => {
    setLines((prev) =>
      prev.map((line, i) =>
        i === idx
          ? {
            ...line,
            unit: unitName,
            countUnit: unitName,
            countToStockRate: toStockRate > 0 ? toStockRate : 1,
          }
          : line
      )
    );
  };

  useEffect(() => {
    if (!branchId) {
      setCatalogProducts([]);
      return;
    }
    let active = true;
    setIsLoadingCatalog(true);
    fetchBranchInventoryProducts(branchId, '', 200)
      .then((items) => {
        if (!active) return;
        setCatalogProducts(items);
      })
      .catch(() => {
        if (!active) return;
        setCatalogProducts([]);
      })
      .finally(() => {
        if (active) setIsLoadingCatalog(false);
      });
    return () => {
      active = false;
    };
  }, [branchId]);

  const handleSelectCatalogProduct = useCallback(
    (prod: StocktakeCatalogProduct) => {
      if (!prod.lots.length) {
        showToast(`Sản phẩm "${prod.productName}" không có lô tồn kho (> 0).`, 'warning');
        return;
      }
      addBatchesToLines(prod.lots);
    },
    [addBatchesToLines, showToast]
  );

  const handleQuickSearch = async () => {
    if (!branchId) {
      showToast(
        isStoreOwner
          ? 'Vui lòng chọn chi nhánh trước.'
          : 'Tài khoản chưa được gán chi nhánh.',
        'warning'
      );
      return;
    }
    const kw = searchKeyword.trim();
    if (!kw) {
      showToast('Nhập SKU hoặc tên sản phẩm để tìm và thêm vào phiếu.', 'warning');
      return;
    }

    setIsSearching(true);
    try {
      const matched = await fetchBranchInventoryProducts(branchId, kw, 50);
      if (matched.length === 0) {
        showToast(`Không tìm thấy sản phẩm tồn kho khớp "${kw}".`, 'warning');
        return;
      }

      const kwLower = kw.toLowerCase();
      const exact = matched.filter(
        (p) => p.sku.toLowerCase() === kwLower || p.barcode.toLowerCase() === kwLower
      );
      const targets = exact.length > 0 ? exact : matched;
      const allLots: BatchItem[] = targets.flatMap((p) => p.lots);

      if (allLots.length === 0) {
        showToast(`Không tìm thấy lô tồn kho (> 0) cho "${kw}".`, 'warning');
        return;
      }
      addBatchesToLines(allLots);
      setSearchKeyword('');
    } catch (err: unknown) {
      showToast(extractErrorMessage(err, 'Không thể tìm sản phẩm trong tồn kho.'), 'error');
    } finally {
      setIsSearching(false);
    }
  };

  const handleCountChange = (idx: number, patch: StocktakeCountPatch) => {
    setLines((prev) =>
      prev.map((line, i) => {
        if (i !== idx) return line;
        return {
          ...line,
          actualQty:
            patch.actualQty !== undefined ? Math.max(0, patch.actualQty) : line.actualQty,
          note: patch.note !== undefined ? patch.note : line.note,
        };
      })
    );
  };

  const handleRemoveLine = (idx: number) => {
    const removed = lines[idx];
    setLines((prev) => prev.filter((_, i) => i !== idx));
    if (removed?.branchStockId) {
      const stockKey = removed.branchStockId;
      setStaleStockMap((curr) => {
        if (!Object.prototype.hasOwnProperty.call(curr, stockKey)) return curr;
        const next = { ...curr };
        delete next[stockKey];
        return next;
      });
    }
  };

  const handleExpiryChange = (idx: number, nextDate: string) => {
    const target = lines[idx];
    if (!target || target.branchStockId) return;
    if (nextDate && /^\d{4}-\d{2}-\d{2}$/.test(nextDate)) {
      const dup = lines.some(
        (l, i) => i !== idx && l.productId === target.productId && toDateKey(l.expiryDate) === nextDate
      );
      if (dup) {
        showToast('Hạn sử dụng này đã tồn tại trên phiếu. Hãy dùng "Gộp lô" nếu muốn gộp chung.', 'warning');
        return;
      }
    }
    setLines((prev) =>
      prev.map((l, i) =>
        i === idx
          ? {
            ...l,
            expiryDate: nextDate || null,
            batchCode: /^\d{4}-\d{2}-\d{2}$/.test(nextDate) ? nextDate.replace(/-/g, '') : null,
          }
          : l
      )
    );
  };

  const handleConfirmSplitLot = ({
    sourceIndex,
    newExpiryDate,
    splitBaseQty,
    note: splitNote,
  }: SplitLotConfirmPayload) => {
    const source = lines[sourceIndex];
    if (!source) {
      setSplitSourceIndex(null);
      return;
    }

    const round3 = (v: number) => Math.round(v * 1000) / 1000;
    const newBatchCode = newExpiryDate.replace(/-/g, '');
    const remainingBaseQty = Math.max(0, round3(source.actualQty - splitBaseQty));
    const existingTargetIdx = lines.findIndex(
      (l, i) => i !== sourceIndex && l.productId === source.productId && toDateKey(l.expiryDate) === newExpiryDate
    );

    setLines((prev) => {
      if (existingTargetIdx >= 0) {
        return prev.map((l, i) => {
          if (i === sourceIndex) return { ...l, actualQty: remainingBaseQty };
          if (i === existingTargetIdx) {
            return {
              ...l,
              actualQty: round3(l.actualQty + splitBaseQty),
              note: splitNote || l.note,
            };
          }
          return l;
        });
      }

      const newLine: UpsertStocktakeLineInput = {
        ...source,
        id: null,
        branchStockId: null,
        batchCode: newBatchCode,
        expiryDate: newExpiryDate,
        systemQty: 0,
        actualQty: round3(splitBaseQty),
        note: splitNote,
      };
      const updated = prev.map((l, i) =>
        i === sourceIndex ? { ...l, actualQty: remainingBaseQty } : l
      );
      updated.splice(sourceIndex + 1, 0, newLine);
      return sortLinesByProduct(updated);
    });

    setSplitSourceIndex(null);
    showToast(
      existingTargetIdx >= 0
        ? `Đã tách và cộng dồn sang lô ${newBatchCode}.`
        : `Đã tách lô mới ${newBatchCode} thành công.`,
      'success'
    );
  };

  const handleConfirmMergeLots = ({ targetIndex, sourceIndices }: MergeLotsConfirmPayload) => {
    const target = lines[targetIndex];
    if (!target || sourceIndices.length === 0) {
      setMergeProductId(null);
      return;
    }

    const round3 = (v: number) => Math.round(v * 1000) / 1000;
    const sourceSet = new Set(sourceIndices);
    const addedQty = sourceIndices.reduce(
      (sum, idx) => sum + (Number(lines[idx]?.actualQty) || 0),
      0
    );
    const targetCodeLabel = target.batchCode || toDateKey(target.expiryDate).replace(/-/g, '') || 'lô đích';
    const zeroedPersistedCount = sourceIndices.filter((idx) => Boolean(lines[idx]?.branchStockId)).length;

    setLines((prev) => {
      const next: UpsertStocktakeLineInput[] = [];
      prev.forEach((l, i) => {
        if (i === targetIndex) {
          next.push({
            ...l,
            actualQty: round3(l.actualQty + addedQty),
          });
          return;
        }
        if (sourceSet.has(i)) {
          if (l.branchStockId) {
            const mergeNote = `Đã gộp sang lô ${targetCodeLabel}`;
            next.push({
              ...l,
              actualQty: 0,
              note: l.note && !l.note.includes(mergeNote) ? `${l.note} (${mergeNote})` : mergeNote,
            });
          }
          return;
        }
        next.push(l);
      });
      return next;
    });

    setMergeProductId(null);
    showToast(
      zeroedPersistedCount > 0
        ? `Đã gộp vào lô ${targetCodeLabel} (${zeroedPersistedCount} lô kho nguồn đưa về 0 để cân bằng khi hoàn tất).`
        : `Đã gộp lô vào ${targetCodeLabel} thành công.`,
      'success'
    );
  };

  const handleBranchChange = (nextBranchId: string) => {
    if (nextBranchId === branchId) return;
    setBranchId(nextBranchId);
    setLines([]);
    setStaleStockMap({});
    setSearchKeyword('');
  };

  const handleSave = async (completeImmediately: boolean) => {
    if (!branchId) {
      showToast(
        isStoreOwner
          ? 'Vui lòng chọn chi nhánh để lập phiếu kiểm kê.'
          : 'Tài khoản chưa được gán chi nhánh — không thể lưu phiếu kiểm kê.',
        'error'
      );
      return;
    }
    if (lines.length === 0) {
      showToast('Phiếu kiểm kê phải có ít nhất 1 dòng hàng hóa. Hãy tìm và thêm sản phẩm.', 'error');
      return;
    }

    const seenLotKeys = new Set<string>();
    for (const l of lines) {
      if (l.actualQty < 0) {
        showToast(`Dòng "${l.productName}": số lượng thực tế không được nhỏ hơn 0.`, 'error');
        return;
      }
      const dateKey = toDateKey(l.expiryDate);
      if (!l.branchStockId && !dateKey) {
        showToast(`Lô mới tách của "${l.productName}" cần có hạn sử dụng.`, 'error');
        return;
      }
      if (dateKey) {
        const key = `${l.productId}_${dateKey}`;
        if (seenLotKeys.has(key)) {
          showToast(
            `Sản phẩm "${l.productName}" đang có 2 dòng trùng hạn sử dụng (${dateKey}). Vui lòng gộp lô trước khi lưu.`,
            'error'
          );
          return;
        }
        seenLotKeys.add(key);
      }
    }

    setIsSaving(true);
    try {
      const payload = {
        branchId,
        reasonType: reasonType || 'PERIODIC',
        note: note.trim() || null,
        completeImmediately,
        createdByName: createdByName || user?.fullName || null,
        lines,
      };

      const saved =
        isEditMode && id
          ? await stocktakeApi.update(id, payload)
          : await stocktakeApi.create(payload);

      navigate(basePath, {
        state: {
          toastMessage: completeImmediately
            ? `Đã hoàn thành phiếu kiểm kê ${saved.code} và cân bằng tồn kho thành công!`
            : `Đã lưu tạm phiếu kiểm kê ${saved.code} vào danh sách!`,
          highlightId: saved.id,
        },
      });
    } catch (err: unknown) {
      if (isStaleSnapshotError(err)) {
        void syncStaleMapFromServer(branchId, lines);
      }
      showToast(extractErrorMessage(err, 'Lỗi khi lưu phiếu kiểm kê hàng hóa.'), 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const existingProductIds = new Set(lines.map((l) => l.productId));

  if (isLoadingEdit) {
    return (
      <div
        style={{
          padding: 48,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 10,
          color: '#64748b',
        }}
      >
        <Loader2 size={20} className="animate-spin" color="#0066ff" />
        Đang tải phiếu kiểm kê…
      </div>
    );
  }

  const totalSystemQty = lines.reduce((sum, l) => sum + (Number(l.systemQty) || 0), 0);
  const totalActualQty = lines.reduce((sum, l) => sum + (Number(l.actualQty) || 0), 0);
  const totalVarianceQty = totalActualQty - totalSystemQty;
  const discrepancyLinesCount = lines.filter((l) => l.actualQty !== l.systemQty).length;
  const totalVarianceValue = lines.reduce(
    (sum, l) => sum + ((Number(l.actualQty) || 0) - (Number(l.systemQty) || 0)) * (Number(l.unitCost) || 0),
    0
  );

  return (
    <div
      style={{
        padding: '8px 12px 10px',
        backgroundColor: '#ffffff',
        height: 'calc(100vh - 60px)',
        maxHeight: 'calc(100vh - 60px)',
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        overflow: 'hidden',
      }}
    >
      <AdminToast toast={toast} onClose={() => setToast(null)} />

      <StocktakeAddProductModal
        isOpen={addProductOpen}
        branchId={branchId}
        existingProductIds={existingProductIds}
        onClose={() => setAddProductOpen(false)}
        onAdd={(batches) => addBatchesToLines(batches)}
      />

      <StocktakeSplitLotModal
        isOpen={splitSourceIndex !== null && Boolean(lines[splitSourceIndex])}
        sourceIndex={splitSourceIndex}
        sourceLine={splitSourceIndex !== null ? lines[splitSourceIndex] ?? null : null}
        siblingLines={
          splitSourceIndex !== null && lines[splitSourceIndex]
            ? lines
              .map((line, index) => ({ index, line }))
              .filter((x) => x.line.productId === lines[splitSourceIndex].productId)
            : []
        }
        onClose={() => setSplitSourceIndex(null)}
        onConfirm={handleConfirmSplitLot}
      />

      <StocktakeMergeLotModal
        isOpen={Boolean(mergeProductId)}
        productLabel={(() => {
          const first = lines.find((l) => l.productId === mergeProductId);
          return first ? `${first.sku} · ${first.productName}` : '';
        })()}
        groupLines={
          mergeProductId
            ? lines
              .map((line, index) => ({ index, line }))
              .filter((x) => x.line.productId === mergeProductId)
            : []
        }
        onClose={() => setMergeProductId(null)}
        onConfirm={handleConfirmMergeLots}
      />

      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
        <button
          type="button"
          onClick={() => navigate(basePath)}
          style={{
            width: 34,
            height: 34,
            borderRadius: 8,
            border: '1px solid #cbd5e1',
            backgroundColor: '#ffffff',
            color: '#334155',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
          }}
          title="Quay lại danh sách phiếu kiểm kê"
        >
          <ArrowLeft size={16} />
        </button>

        <div>
          <h1
            style={{
              fontSize: 18,
              fontWeight: 800,
              color: '#0f172a',
              margin: 0,
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <ClipboardCheck size={20} color="#0d9488" />
            <span>
              {isEditMode
                ? `Cập nhật phiếu kiểm kê ${stocktakeCode || ''}`.trim()
                : 'Lập phiếu kiểm kê hàng hóa'}
            </span>
            {(isSaving || isSearching) && (
              <Loader2 size={16} className="animate-spin" color="#0d9488" />
            )}
          </h1>
        </div>
      </div>

      {/* Bố cục 2 cột tỷ lệ 2/3 Trái (Danh sách kiểm đếm) — 1/3 Phải (Thông tin phiếu, ghi chú & hành động) giống Lập phiếu nhập hàng */}
      <div
        style={{
          flex: 1,
          minHeight: 0,
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 2fr) minmax(320px, 1fr)',
          gap: 14,
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            minWidth: 0,
            minHeight: 0,
            overflow: 'visible',
          }}
        >
          <StocktakeProductEntryTable
            lines={lines}
            branchId={branchId}
            catalogProducts={catalogProducts}
            isLoadingCatalog={isLoadingCatalog}
            isSearching={isSearching}
            staleStockMap={staleStockMap}
            isRefreshingStock={isRefreshingStock}
            onRefreshSystemQty={() => void handleRefreshSystemQty()}
            searchKeyword={searchKeyword}
            onSearchKeywordChange={setSearchKeyword}
            onSelectProduct={handleSelectCatalogProduct}
            onQuickSearch={() => void handleQuickSearch()}
            onOpenFindModal={() => {
              if (!branchId) {
                showToast('Vui lòng chọn chi nhánh trước.', 'warning');
                return;
              }
              setAddProductOpen(true);
            }}
            onCountChange={handleCountChange}
            onCountUnitChange={handleCountUnitChange}
            onExpiryChange={handleExpiryChange}
            onOpenSplitLot={(idx) => setSplitSourceIndex(idx)}
            onOpenMergeLots={(pid) => setMergeProductId(pid)}
            onRemoveLine={handleRemoveLine}
            onAlert={(msg) => showToast(msg, 'warning')}
          />
        </div>

        <aside
          style={{
            display: 'flex',
            flexDirection: 'column',
            minWidth: 0,
            minHeight: 0,
            height: '100%',
            gap: 10,
            overflowY: 'auto',
            paddingRight: 2,
          }}
        >
          <StocktakeFormHeaderCard
            stocktakeCode={stocktakeCode}
            branchId={branchId}
            branches={branches}
            createdBy={createdByName}
            stocktakeTime={stocktakeTime}
            statusLabel={!isEditMode ? 'Khởi tạo' : STATUS_LABELS[status] || status}
            canPickBranch={canPickBranch}
            disabled={isSaving}
            totalLines={lines.length}
            discrepancyLines={discrepancyLinesCount}
            totalSystemQty={totalSystemQty}
            totalActualQty={totalActualQty}
            totalVarianceQty={totalVarianceQty}
            onBranchChange={handleBranchChange}
            onStocktakeTimeChange={setStocktakeTime}
          />

          <StocktakeFormFooter
            notes={note}
            isSaving={isSaving}
            disabled={!branchId}
            totalLinesCount={lines.length}
            totalVarianceValue={totalVarianceValue}
            onNotesChange={setNote}
            onCancel={() => navigate(basePath)}
            onSaveDraft={() => void handleSave(false)}
            onComplete={() => void handleSave(true)}
          />
        </aside>
      </div>
    </div>
  );
};

export default StocktakeFormPage;
