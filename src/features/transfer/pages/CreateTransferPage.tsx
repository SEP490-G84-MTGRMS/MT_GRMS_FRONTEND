import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Search, User } from 'lucide-react';
import type { TransferItem, BatchItem, Branch, TransferOrder } from '../types';
import { getTransferErrorMessage, transferService } from '../services/transferService';
import { formatDateTimeVN, formatDateVN, isBatchExpired, parseUtcDate } from '../utils/transferDate';
import { SelectBatchModal } from '../components/SelectBatchModal';
import { TransferCreateItemsTable } from '../components/TransferCreateItemsTable';
import { TransferCreateSummaryPanel } from '../components/TransferCreateSummaryPanel';
import { AppToast, type ToastState } from '../../../components/common';
import { useAuthStore } from '../../../stores/useAuthStore';
import '../transfer.css';

const pickDefaultFefoBatch = (batches?: BatchItem[]): BatchItem | undefined => {
  if (!batches?.length) return undefined;
  const valid = batches.filter((b) => !b.isExpired && !isBatchExpired(b.expiryDate) && b.onHand > 0);
  if (!valid.length) return undefined;
  return [...valid].sort((a, b) => {
    const timeA = parseUtcDate(a.expiryDate)?.getTime() ?? Number.MAX_SAFE_INTEGER;
    const timeB = parseUtcDate(b.expiryDate)?.getTime() ?? Number.MAX_SAFE_INTEGER;
    return timeA - timeB;
  })[0];
};

const getItemMaxAvailable = (item: TransferItem): number => {
  if (item.batchNumber && item.batches?.length) {
    const matched = item.batches.find(
      (b) => b.batchNumber.trim().toLowerCase() === item.batchNumber?.trim().toLowerCase(),
    );
    if (matched) return matched.onHand;
  }
  return item.onHandSender;
};

export const CreateTransferPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const user = useAuthStore((state) => state.user);
  const [createdTime] = useState(() => formatDateTimeVN(new Date()));
  const transferBasePath = window.location.pathname.startsWith('/employee')
    ? '/employee/transfers'
    : '/store-owner/transfers';

  const duplicateFrom = (location.state as { duplicateFrom?: TransferOrder } | null)?.duplicateFrom ?? null;
  const pendingDuplicateRef = useRef<TransferOrder | null>(duplicateFrom);

  const [branches, setBranches] = useState<Branch[]>([]);
  const [products, setProducts] = useState<TransferItem[]>([]);
  const [receiverStockMap, setReceiverStockMap] = useState<Record<string, number> | null>({});
  const [receiverStockError, setReceiverStockError] = useState<string | null>(null);
  const [fromBranchId, setFromBranchId] = useState('');
  const [toBranchId, setToBranchId] = useState('');
  const [note, setNote] = useState('');
  const [items, setItems] = useState<TransferItem[]>([]);

  const [searchKw, setSearchKw] = useState('');
  const [batchModalItem, setBatchModalItem] = useState<TransferItem | null>(null);

  const [toast, setToast] = useState<ToastState | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const showToast = useCallback((message: string, type: ToastState['type'] = 'success') => {
    setToast({ id: Date.now().toString(), message, type });
  }, []);

  const effectiveToBranchId =
    toBranchId && toBranchId !== fromBranchId
      ? toBranchId
      : (branches.find((b) => b.id !== fromBranchId)?.id ?? '');

  useEffect(() => {
    setLoadError(null);
    transferService
      .branches()
      .then((result) => {
        setBranches(result);
        const dup = pendingDuplicateRef.current;
        if (dup) {
          const validFrom = result.find((b) => b.id === dup.fromBranchId)?.id ?? result[0]?.id ?? '';
          const validTo =
            result.find((b) => b.id === dup.toBranchId && b.id !== validFrom)?.id ??
            result.find((b) => b.id !== validFrom)?.id ??
            '';
          setFromBranchId(validFrom);
          setToBranchId(validTo);
          if (dup.note) setNote(dup.note);
          return;
        }
        if (result.length > 0) setFromBranchId((prev) => prev || result[0].id);
        if (result.length > 1) setToBranchId((prev) => prev || result[1].id);
      })
      .catch((error: unknown) => {
        const message = getTransferErrorMessage(error);
        setLoadError(message);
        showToast(message, 'warning');
      });
  }, [showToast, reloadNonce]);

  useEffect(() => {
    if (!fromBranchId) return;

    let cancelled = false;
    setLoadError(null);
    Promise.all([
      transferService.products(fromBranchId),
      transferService.batches(fromBranchId),
    ])
      .then(([loadedProducts, loadedBatches]) => {
        if (cancelled) return;
        const enrichedProducts = loadedProducts.map((product): TransferItem => {
          const ownBatches = loadedBatches
            .filter((batch) => batch.productId === product.productId)
            .map((batch): BatchItem => ({
              id: batch.id,
              branchStockId: batch.branchStockId ?? batch.id,
              productId: batch.productId,
              batchNumber: batch.batchNumber,
              expiryDate: batch.expiryDate,
              onHand: batch.onHand,
              sellRawByWeight: batch.sellRawByWeight ?? product.sellRawByWeight,
              isExpired: Boolean(batch.isExpired || isBatchExpired(batch.expiryDate)),
            }));
          const mergedBatches = ownBatches.length > 0 ? ownBatches : (product.batches ?? []);
          const hasBatch = Boolean(product.hasBatchManagement || mergedBatches.some((b) => Boolean(b.batchNumber)));
          return {
            ...product,
            hasBatchManagement: hasBatch,
            batches: mergedBatches,
          };
        });

        setProducts(enrichedProducts);

        const dup = pendingDuplicateRef.current;
        if (dup) {
          pendingDuplicateRef.current = null;
          const copiedItems: TransferItem[] = [];
          const skipped: string[] = [];

          for (const sourceLine of dup.items) {
            const product = enrichedProducts.find((p) => p.productId === sourceLine.productId);
            if (!product || product.onHandSender <= 0) {
              skipped.push(sourceLine.productName || sourceLine.productCode);
              continue;
            }

            let chosenBatch: BatchItem | undefined;
            if (product.hasBatchManagement || product.batches?.length) {
              chosenBatch =
                product.batches?.find(
                  (b) =>
                    sourceLine.batchNumber &&
                    b.batchNumber.toLowerCase() === sourceLine.batchNumber.toLowerCase() &&
                    !b.isExpired &&
                    b.onHand > 0,
                ) ?? pickDefaultFefoBatch(product.batches);

              if (!chosenBatch) {
                skipped.push(`${sourceLine.productName || sourceLine.productCode} (không có lô hợp lệ)`);
                continue;
              }
            }

            const maxAvail = chosenBatch ? chosenBatch.onHand : product.onHandSender;
            const qty = Math.min(sourceLine.sentQty, maxAvail);
            if (qty <= 0) {
              skipped.push(sourceLine.productName || sourceLine.productCode);
              continue;
            }

            copiedItems.push({
              ...product,
              sourceBranchStockId: chosenBatch?.branchStockId ?? product.batches?.[0]?.branchStockId ?? '',
              batchNumber: chosenBatch?.batchNumber ?? product.batches?.[0]?.batchNumber,
              expiryDate: chosenBatch?.expiryDate ?? product.batches?.[0]?.expiryDate,
              sentQty: qty,
              amount: qty * product.unitPrice,
            });
          }

          setItems(copiedItems);
          if (skipped.length > 0) {
            showToast(
              `Đã sao chép ${copiedItems.length} mặt hàng. Bỏ qua do hết tồn/lô hết hạn: ${skipped.join(', ')}`,
              'warning',
            );
          } else if (copiedItems.length > 0) {
            showToast(`Đã sao chép ${copiedItems.length} mặt hàng từ phiếu ${dup.transferCode}.`);
          }
        } else {
          setItems((current) =>
            current.map((item) => {
              const matched = enrichedProducts.find((p) => p.productId === item.productId);
              if (!matched) return item;
              const batches = matched.batches ?? [];
              const hasBatch = Boolean(matched.hasBatchManagement || batches.some((b) => Boolean(b.batchNumber)));
              const defaultBatch = !item.sourceBranchStockId ? pickDefaultFefoBatch(batches) ?? batches[0] : undefined;
              return {
                ...item,
                hasBatchManagement: hasBatch,
                sellRawByWeight: matched.sellRawByWeight,
                batches,
                sourceBranchStockId: item.sourceBranchStockId || defaultBatch?.branchStockId || '',
                batchNumber: item.batchNumber || defaultBatch?.batchNumber,
                expiryDate: item.expiryDate || defaultBatch?.expiryDate,
              };
            }),
          );
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          const message = getTransferErrorMessage(error);
          setLoadError(message);
          showToast(message, 'warning');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [fromBranchId, showToast, reloadNonce]);

  useEffect(() => {
    if (!effectiveToBranchId) return;

    let cancelled = false;
    setReceiverStockError(null);
    transferService
      .products(effectiveToBranchId)
      .then((receiverProducts) => {
        if (cancelled) return;
        const map: Record<string, number> = {};
        for (const prod of receiverProducts) {
          map[prod.productCode.toLowerCase()] = prod.onHandSender;
        }
        setReceiverStockMap(map);
        setReceiverStockError(null);
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          const message = getTransferErrorMessage(error);
          setReceiverStockMap(null);
          setReceiverStockError(message);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [effectiveToBranchId, reloadNonce]);

  const activeProducts = fromBranchId ? products : [];
  const activeReceiverStockMap = effectiveToBranchId ? receiverStockMap : {};

  const searchResults = activeProducts
    .filter(
      (p) =>
        p.productName.toLowerCase().includes(searchKw.trim().toLowerCase()) ||
        p.productCode.toLowerCase().includes(searchKw.trim().toLowerCase()),
    )
    .map((p) => ({
      ...p,
      onHandReceiver: activeReceiverStockMap ? (activeReceiverStockMap[p.productCode.toLowerCase()] ?? 0) : 0,
    }));

  const handleAddItem = (prod: TransferItem) => {
    if (prod.onHandSender <= 0) {
      showToast(`Sản phẩm "${prod.productName}" đã hết tồn kho tại chi nhánh gửi.`, 'warning');
      return;
    }
    if (items.some((it) => it.productId === prod.productId)) {
      showToast(`Sản phẩm "${prod.productName}" đã có trong danh sách!`, 'warning');
      return;
    }

    const selectedBatch = pickDefaultFefoBatch(prod.batches) ?? prod.batches?.find((b) => !b.isExpired && b.onHand > 0);
    if (!selectedBatch?.branchStockId) {
      showToast(`Sản phẩm "${prod.productName}" không còn lô hàng hợp lệ (chưa hết hạn) để chuyển.`, 'warning');
      return;
    }

    const maxAvail = selectedBatch.onHand;
    const initialQty = Math.min(1, maxAvail);
    const newItem: TransferItem = {
      ...prod,
      sourceBranchStockId: selectedBatch.branchStockId,
      onHandReceiver: activeReceiverStockMap ? (activeReceiverStockMap[prod.productCode.toLowerCase()] ?? 0) : 0,
      batchNumber: selectedBatch.batchNumber,
      expiryDate: selectedBatch.expiryDate,
      sentQty: initialQty,
      amount: initialQty * prod.unitPrice,
    };

    setItems((current) => [...current, newItem]);
    setSearchKw('');
    showToast(`Đã thêm "${prod.productName}" vào phiếu chuyển.`);
  };

  const handleUpdateQty = (id: string, qty: number) => {
    const item = items.find((line) => line.id === id);
    if (!item) return;
    if (!Number.isFinite(qty) || qty <= 0) {
      showToast('Số lượng chuyển phải lớn hơn 0.', 'warning');
      return;
    }
    const conversionRate = item.conversionRate ?? 1;
    const baseQty = Number((qty * conversionRate).toFixed(3));
    const maxAvailable = getItemMaxAvailable(item);
    if (baseQty > maxAvailable) {
      showToast(
        `Số lượng quy đổi (${baseQty} ${item.baseUnitName || item.unitName}) vượt tồn khả dụng (${maxAvailable}).`,
        'warning',
      );
      return;
    }
    setItems((current) =>
      current.map((it) => (it.id === id ? { ...it, sentQty: qty, amount: baseQty * it.unitPrice } : it)),
    );
  };

  const handleChangeUnit = (id: string, nextUnitName: string) => {
    const item = items.find((line) => line.id === id);
    if (!item || !item.units?.length) return;
    const chosen = item.units.find((u) => u.unitName === nextUnitName);
    if (!chosen) return;

    const maxAvailable = getItemMaxAvailable(item);
    const maxInUnit = Math.floor((maxAvailable / chosen.conversionRate) * 1000) / 1000;
    if (maxInUnit <= 0) {
      showToast(
        `Tồn khả dụng (${maxAvailable} ${item.baseUnitName || item.unitName}) không đủ 1 ${chosen.unitName}.`,
        'warning',
      );
      return;
    }

    const nextQty =
      item.sentQty * chosen.conversionRate > maxAvailable
        ? Math.max(1, Math.floor(maxAvailable / chosen.conversionRate))
        : item.sentQty;
    const nextBaseQty = Number((nextQty * chosen.conversionRate).toFixed(3));
    if (nextBaseQty > maxAvailable) {
      showToast(
        `Tồn khả dụng (${maxAvailable} ${item.baseUnitName || item.unitName}) không đủ cho đơn vị ${chosen.unitName}.`,
        'warning',
      );
      return;
    }

    setItems((current) =>
      current.map((it) =>
        it.id === id
          ? {
              ...it,
              unitName: chosen.unitName,
              conversionRate: chosen.conversionRate,
              sentQty: nextQty,
              amount: nextBaseQty * it.unitPrice,
            }
          : it,
      ),
    );
  };

  const handleRemoveItem = (id: string) => {
    setItems((current) => current.filter((it) => it.id !== id));
  };

  const handleSelectBatch = (batch: BatchItem, qty: number) => {
    if (!batchModalItem) return;
    if (batch.isExpired || isBatchExpired(batch.expiryDate)) {
      showToast('Không thể chọn lô hàng đã hết hạn sử dụng.', 'warning');
      return;
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      showToast('Số lượng chuyển phải lớn hơn 0.', 'warning');
      return;
    }
    if (qty > batch.onHand) {
      showToast('Số lượng vượt tồn của lô đã chọn.', 'warning');
      return;
    }
    setItems((current) =>
      current.map((it) =>
        it.id === batchModalItem.id
          ? {
              ...it,
              sourceBranchStockId: batch.branchStockId || it.sourceBranchStockId,
              batchNumber: batch.batchNumber,
              expiryDate: batch.expiryDate,
              unitName: it.baseUnitName || it.unitName,
              conversionRate: 1,
              sentQty: qty,
              amount: qty * it.unitPrice,
            }
          : it,
      ),
    );
    showToast(
      `Đã chọn lô ${batch.batchNumber} (HSD: ${formatDateVN(batch.expiryDate, 'Không HSD')}) cho ${batchModalItem.productName}.`,
    );
  };

  const handleChangeFromBranch = (nextFrom: string) => {
    setFromBranchId(nextFrom);
    setProducts([]);
    setItems([]);
    if (nextFrom === toBranchId) {
      const alternative = branches.find((b) => b.id !== nextFrom);
      setToBranchId(alternative?.id ?? '');
    }
  };

  const totalQty = items.reduce((sum, it) => sum + it.sentQty, 0);
  const totalAmount = items.reduce((sum, it) => sum + it.amount, 0);

  const handleSubmit = async () => {
    if (items.length === 0) {
      showToast('Vui lòng thêm ít nhất một mặt hàng để tạo phiếu chuyển!', 'warning');
      return;
    }
    if (!fromBranchId || !effectiveToBranchId || fromBranchId === effectiveToBranchId) {
      showToast('Chi nhánh gửi và chi nhánh nhận không được trùng nhau!', 'warning');
      return;
    }

    for (const item of items) {
      if (!item.sourceBranchStockId) {
        showToast(`Vui lòng chọn lô hàng hợp lệ cho "${item.productName}".`, 'warning');
        return;
      }
      if (!Number.isFinite(item.sentQty) || item.sentQty <= 0) {
        showToast(`Số lượng chuyển của "${item.productName}" phải lớn hơn 0.`, 'warning');
        return;
      }
      const conversionRate = item.conversionRate ?? 1;
      const baseQty = Number((item.sentQty * conversionRate).toFixed(3));
      if (item.sellRawByWeight === false && !Number.isInteger(baseQty)) {
        showToast(`Sản phẩm "${item.productName}" chỉ cho phép nhập số nguyên.`, 'warning');
        return;
      }
      const maxAvailable = getItemMaxAvailable(item);
      if (baseQty > maxAvailable) {
        showToast(`Số lượng chuyển của "${item.productName}" (${baseQty}) vượt tồn khả dụng (${maxAvailable}).`, 'warning');
        return;
      }
      if (item.expiryDate && isBatchExpired(item.expiryDate)) {
        showToast(`Lô hàng của "${item.productName}" đã hết hạn sử dụng.`, 'warning');
        return;
      }
    }

    setIsSaving(true);
    try {
      await transferService.create({
        fromBranchId,
        toBranchId: effectiveToBranchId,
        note,
        items,
      });
      showToast('Đã tạo và gửi phiếu điều chuyển đến chi nhánh nguồn.');
      setTimeout(() => navigate(transferBasePath), 500);
    } catch (error) {
      showToast(getTransferErrorMessage(error), 'warning');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="transfer-container transfer-create-container">
      <AppToast toast={toast} onClose={() => setToast(null)} durationMs={3500} />

      <div
        className="trf-card"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '12px 16px',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div className="transfer-create-header-left">
          <button
            type="button"
            onClick={() => navigate(transferBasePath)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              background: 'none',
              border: 'none',
              color: '#0F766E',
              fontSize: 14,
              fontWeight: 700,
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            <ArrowLeft size={16} /> Chuyển hàng
          </button>

          <div className="transfer-create-search-box">
            <input
              type="text"
              className="filter-input"
              style={{ width: '100%', paddingLeft: 34, borderRadius: 6, height: 34, boxSizing: 'border-box' }}
              placeholder="Tìm hàng hóa theo mã hoặc tên (F3)..."
              value={searchKw}
              onChange={(e) => setSearchKw(e.target.value)}
            />
            <Search size={14} style={{ position: 'absolute', left: 10, top: 10, color: '#94a3b8' }} />

            {searchKw.trim() && (
              <div
                style={{
                  position: 'absolute',
                  top: '100%',
                  left: 0,
                  right: 0,
                  marginTop: 6,
                  background: '#ffffff',
                  borderRadius: 10,
                  boxShadow: '0 10px 30px rgba(0,0,0,0.15)',
                  border: '1px solid #e2e8f0',
                  zIndex: 30,
                  maxHeight: 240,
                  overflowY: 'auto',
                }}
              >
                {searchResults.map((p) => {
                  const isOutOfStock = p.onHandSender <= 0;
                  return (
                    <div
                      key={p.productId}
                      onClick={() => handleAddItem(p)}
                      style={{
                        padding: '10px 16px',
                        borderBottom: '1px solid #f1f5f9',
                        cursor: isOutOfStock ? 'not-allowed' : 'pointer',
                        opacity: isOutOfStock ? 0.6 : 1,
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                      }}
                      onMouseEnter={(e) => {
                        if (!isOutOfStock) e.currentTarget.style.backgroundColor = '#f0fdfa';
                      }}
                      onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#ffffff')}
                    >
                      <div>
                        <div style={{ fontWeight: 600, fontSize: 13, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span>[{p.productCode}] {p.productName}</span>
                          {isOutOfStock && (
                            <span
                              style={{
                                fontSize: 11,
                                fontWeight: 700,
                                color: '#dc2626',
                                backgroundColor: '#fef2f2',
                                border: '1px solid #fecaca',
                                borderRadius: 6,
                                padding: '1px 7px',
                              }}
                            >
                              Hết hàng
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>
                          Tồn gửi: <b>{p.onHandSender}</b> {p.unitName} &bull; Tồn nhận:{' '}
                          {receiverStockError ? (
                            <b style={{ color: '#dc2626' }} title={receiverStockError}>Lỗi tải</b>
                          ) : (
                            <b>{p.onHandReceiver}</b>
                          )}
                        </div>
                      </div>
                      <div style={{ fontWeight: 700, color: '#0F766E', fontSize: 13 }}>
                        {p.unitPrice.toLocaleString('vi-VN')} đ
                      </div>
                    </div>
                  );
                })}
                {searchResults.length === 0 && (
                  <div style={{ padding: 14, textAlign: 'center', color: '#94a3b8', fontSize: 13 }}>
                    Không tìm thấy sản phẩm phù hợp.
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 14, fontSize: 13, color: '#64748b' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600, color: '#1e293b' }}>
            <User size={16} color="#0F766E" />
            <span>{user?.fullName || user?.email || 'Chủ cửa hàng'}</span>
          </div>
          <span>{createdTime}</span>
        </div>
      </div>

      {loadError && (
        <div
          role="alert"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            padding: '10px 14px',
            borderRadius: 8,
            backgroundColor: '#fef2f2',
            border: '1px solid #fecaca',
            color: '#b91c1c',
            fontSize: 13,
          }}
        >
          <span>Không thể tải dữ liệu kho/lô hàng: {loadError}</span>
          <button
            type="button"
            className="btn-secondary-pill"
            onClick={() => setReloadNonce((n) => n + 1)}
            style={{ borderRadius: 6, padding: '5px 12px', fontSize: 12.5, whiteSpace: 'nowrap' }}
          >
            Thử lại
          </button>
        </div>
      )}

      {receiverStockError && (
        <div
          role="alert"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            padding: '10px 14px',
            borderRadius: 8,
            backgroundColor: '#fffbeb',
            border: '1px solid #fcd34d',
            color: '#92400e',
            fontSize: 13,
          }}
        >
          <span>Không thể tải tồn kho chi nhánh nhận: {receiverStockError}</span>
          <button
            type="button"
            className="btn-secondary-pill"
            onClick={() => setReloadNonce((n) => n + 1)}
            style={{ borderRadius: 6, padding: '5px 12px', fontSize: 12.5, whiteSpace: 'nowrap' }}
          >
            Thử lại
          </button>
        </div>
      )}

      <div className="transfer-create-layout">
        <TransferCreateItemsTable
          items={items}
          receiverStockMap={activeReceiverStockMap}
          receiverStockError={receiverStockError}
          totalQty={totalQty}
          totalAmount={totalAmount}
          getItemMaxAvailable={getItemMaxAvailable}
          onRemoveItem={handleRemoveItem}
          onOpenBatchModal={setBatchModalItem}
          onChangeUnit={handleChangeUnit}
          onUpdateQty={handleUpdateQty}
        />

        <TransferCreateSummaryPanel
          branches={branches}
          fromBranchId={fromBranchId}
          toBranchId={effectiveToBranchId}
          totalQty={totalQty}
          note={note}
          isSaving={isSaving}
          onChangeFromBranch={handleChangeFromBranch}
          onChangeToBranch={setToBranchId}
          onChangeNote={setNote}
          onSubmit={() => void handleSubmit()}
        />
      </div>

      {batchModalItem && (
        <SelectBatchModal
          isOpen={Boolean(batchModalItem)}
          productName={batchModalItem.productName}
          batches={batchModalItem.batches || []}
          selectedBatchNumber={batchModalItem.batchNumber}
          onClose={() => setBatchModalItem(null)}
          onSelectBatch={handleSelectBatch}
        />
      )}
    </div>
  );
};
