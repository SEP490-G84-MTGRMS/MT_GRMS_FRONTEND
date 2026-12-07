import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import type { FC } from 'react';
import { Save, RefreshCw, X, Search } from 'lucide-react';
import { posShiftApi } from '../api/posShiftApi';
import type { ShiftCashMovementDto } from '../types/posShift.types';
import { TablePagination } from '../../../components/common';
import { AdminToast, type ToastState } from '../../admin/components';
import { useAuthStore } from '../../../stores/useAuthStore';
import {
  BRANCH_CHANGED_EVENT,
  readSessionActiveBranch,
  useActiveBranchStore,
} from '../../../stores/useActiveBranchStore';
import './store-pos-cash-control.css';

type QueueFilter = 'ALL' | 'PENDING_EXPENSE' | 'UNCONFIRMED_DROP';

interface PendingQueueItem {
  kind: 'EXPENSE' | 'DROP';
  movement: ShiftCashMovementDto;
}

const THRESHOLD_PRESETS = [0, 100000, 500000, 1000000];
const SHIFT_LIMIT_PRESETS = [0, 500000, 1000000, 2000000];

function formatOccurredAt(iso?: string | null): string {
  if (!iso) return 'Vừa tạo';
  const normalized = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(iso) ? iso : `${iso}Z`;
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function getOccurredTimeMs(iso?: string | null): number {
  if (!iso) return 0;
  const normalized = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(iso) ? iso : `${iso}Z`;
  const ms = Date.parse(normalized);
  return Number.isNaN(ms) ? 0 : ms;
}

export const StorePosCashControlPage: FC = () => {
  const { user } = useAuthStore();
  const currentTenantId = user?.tenantId || '';
  const storeActiveBranch = useActiveBranchStore((s) => s.activeBranch);

  const [selectedBranchId, setSelectedBranchId] = useState<string>('ALL');
  const [selectedBranchName, setSelectedBranchName] = useState<string>('Toàn hệ thống');

  const [threshold, setThreshold] = useState<number>(200000);
  const [shiftTotalLimit, setShiftTotalLimit] = useState<number>(0);
  const [isSavingSettings, setIsSavingSettings] = useState(false);

  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState<QueueFilter>('ALL');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [isLoading, setIsLoading] = useState(false);
  const [movements, setMovements] = useState<ShiftCashMovementDto[]>([]);

  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((message: string, type: ToastState['type'] = 'success') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ id: String(Date.now()), message, type });
    toastTimerRef.current = setTimeout(() => setToast(null), 3500);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const branch = storeActiveBranch ?? readSessionActiveBranch();
    if (branch) {
      setSelectedBranchId(branch.id || 'ALL');
      setSelectedBranchName(branch.name || 'Toàn hệ thống');
    }
  }, [storeActiveBranch]);

  useEffect(() => {
    const handleGlobalBranchChange = (e: Event) => {
      const branch = (e as CustomEvent<{ id?: string; name?: string }>).detail;
      if (branch) {
        setSelectedBranchId(branch.id || 'ALL');
        setSelectedBranchName(branch.name || 'Toàn hệ thống');
      }
    };

    window.addEventListener(BRANCH_CHANGED_EVENT, handleGlobalBranchChange);
    return () => window.removeEventListener(BRANCH_CHANGED_EVENT, handleGlobalBranchChange);
  }, []);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const branchParam = selectedBranchId === 'ALL' ? undefined : selectedBranchId;
      const [cfg, summary] = await Promise.all([
        posShiftApi.getCashMovementSettings(),
        posShiftApi.getPendingMovements(branchParam),
      ]);

      if (cfg) {
        setThreshold(cfg.cashOutApprovalThreshold ?? 200000);
        setShiftTotalLimit(cfg.cashOutShiftTotalLimit ?? 0);
      }
      setMovements(summary?.movements ?? []);
    } catch (err) {
      console.error('Lỗi tải dữ liệu kiểm soát quỹ POS:', err);
    } finally {
      setIsLoading(false);
    }
  }, [selectedBranchId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingSettings(true);
    try {
      const nextThreshold = Math.max(0, Number(threshold) || 0);
      const nextLimit = Math.max(0, Number(shiftTotalLimit) || 0);
      await posShiftApi.updateCashMovementSettings({
        cashOutApprovalThreshold: nextThreshold,
        cashOutShiftTotalLimit: nextLimit,
      });

      if (currentTenantId) {
        const storageKey = `pos_payment_config_${currentTenantId}`;
        const saved = localStorage.getItem(storageKey);
        if (saved) {
          try {
            const parsed = JSON.parse(saved);
            parsed.cashOutApprovalThreshold = nextThreshold;
            parsed.cashOutShiftTotalLimit = nextLimit;
            localStorage.setItem(storageKey, JSON.stringify(parsed));
          } catch {
            // Bỏ qua cache local không hợp lệ
          }
        }
      }

      showToast('Đã lưu thiết lập hạn mức chi két.', 'success');
    } catch (err: any) {
      showToast(err?.response?.data?.message || 'Không thể lưu cấu hình hạn mức.', 'error');
    } finally {
      setIsSavingSettings(false);
    }
  };

  const handleApprove = async (id: string) => {
    setActionLoadingId(id);
    try {
      await posShiftApi.approveCashMovement(id);
      showToast('Đã duyệt phiếu chi két.', 'success');
      await loadData();
    } catch (err: any) {
      showToast(err?.response?.data?.message || 'Không thể duyệt phiếu chi.', 'error');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleRejectConfirm = async () => {
    if (!rejectingId) return;
    if (!rejectionReason.trim()) {
      showToast('Vui lòng nhập lý do từ chối phiếu chi.', 'warning');
      return;
    }
    setActionLoadingId(rejectingId);
    try {
      await posShiftApi.rejectCashMovement(rejectingId, rejectionReason.trim());
      setRejectingId(null);
      setRejectionReason('');
      showToast('Đã từ chối phiếu chi két.', 'info');
      await loadData();
    } catch (err: any) {
      showToast(err?.response?.data?.message || 'Không thể từ chối phiếu chi.', 'error');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleConfirmDrop = async (id: string) => {
    setActionLoadingId(id);
    try {
      await posShiftApi.confirmCashDrop(id);
      showToast('Đã xác nhận nhận đủ tiền rút két.', 'success');
      await loadData();
    } catch (err: any) {
      showToast(err?.response?.data?.message || 'Không thể xác nhận tiền rút két.', 'error');
    } finally {
      setActionLoadingId(null);
    }
  };

  const queueItems = useMemo<PendingQueueItem[]>(() => {
    const items: PendingQueueItem[] = [];
    for (const m of movements) {
      if (m.status === 'PendingApproval' || m.status === 2) {
        items.push({ kind: 'EXPENSE', movement: m });
      } else if ((m.category === 'CASH_DRAW' || m.category === 2) && !m.isConfirmedByOwner) {
        items.push({ kind: 'DROP', movement: m });
      }
    }
    return items.sort(
      (a, b) => getOccurredTimeMs(b.movement.occurredAtUtc) - getOccurredTimeMs(a.movement.occurredAtUtc)
    );
  }, [movements]);

  const pendingExpenseCount = useMemo(
    () => queueItems.filter((item) => item.kind === 'EXPENSE').length,
    [queueItems]
  );

  const unconfirmedDropCount = useMemo(
    () => queueItems.filter((item) => item.kind === 'DROP').length,
    [queueItems]
  );

  const filteredItems = useMemo(() => {
    const keyword = searchTerm.trim().toLowerCase();
    return queueItems.filter(({ kind, movement }) => {
      if (typeFilter === 'PENDING_EXPENSE' && kind !== 'EXPENSE') return false;
      if (typeFilter === 'UNCONFIRMED_DROP' && kind !== 'DROP') return false;
      if (!keyword) return true;
      return (
        movement.id.toLowerCase().includes(keyword) ||
        (movement.createdByName || '').toLowerCase().includes(keyword) ||
        (movement.reason || '').toLowerCase().includes(keyword)
      );
    });
  }, [queueItems, typeFilter, searchTerm]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / pageSize));
  const safePage = Math.min(page, totalPages);

  const paginatedItems = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredItems.slice(start, start + pageSize);
  }, [filteredItems, safePage, pageSize]);

  const formatPresetLabel = (val: number, zeroText: string) =>
    val === 0 ? zeroText : `${val.toLocaleString('vi-VN')} đ`;

  return (
    <div className="pcc-page">
      <div className="so-list-header">
        <h1 className="so-list-title">Hạn mức &amp; duyệt chi két POS</h1>
        <div className="so-list-header-actions">
          <span className="pcc-header-meta">
            Chi nhánh: <strong>{selectedBranchName}</strong>
          </span>
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={isLoading}
            className="so-list-filter-reset"
          >
            <RefreshCw size={14} className={isLoading ? 'animate-spin' : ''} />
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      {/* Bố cục 2 cột: Cấu hình hạn mức (Trái) & Bảng gộp chờ xử lý (Phải) */}
      <div className="pcc-main-grid">
        <form className="pcc-card" onSubmit={handleSaveSettings}>
          <div className="pcc-card-head">
            <h2 className="pcc-card-title">Hạn mức chi tại quầy</h2>
            <p className="pcc-card-sub">Áp dụng chung cho toàn bộ chi nhánh.</p>
          </div>

          <div className="pcc-settings-body">
            <div className="pcc-field">
              <label htmlFor="pcc-threshold" className="pcc-label">
                Hạn mức tự duyệt mỗi lần chi
              </label>
              <div className="pcc-input-group">
                <input
                  id="pcc-threshold"
                  type="number"
                  min={0}
                  step={10000}
                  value={threshold}
                  onChange={(e) => setThreshold(Math.max(0, Number(e.target.value) || 0))}
                  className="pcc-input"
                />
                <span className="pcc-addon">đ</span>
              </div>
              <div className="pcc-presets">
                {THRESHOLD_PRESETS.map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setThreshold(val)}
                    className={`pcc-preset-btn ${threshold === val ? 'is-active' : ''}`}
                  >
                    {formatPresetLabel(val, '0 đ (Duyệt hết)')}
                  </button>
                ))}
              </div>
              <p className="pcc-hint">
                Chi trong hạn mức sẽ ghi nhận ngay; vượt mức cần chủ cửa hàng duyệt.
              </p>
            </div>

            <div className="pcc-field">
              <label htmlFor="pcc-shift-limit" className="pcc-label">
                Trần tổng chi trong ca
              </label>
              <div className="pcc-input-group">
                <input
                  id="pcc-shift-limit"
                  type="number"
                  min={0}
                  step={100000}
                  value={shiftTotalLimit}
                  onChange={(e) => setShiftTotalLimit(Math.max(0, Number(e.target.value) || 0))}
                  className="pcc-input"
                />
                <span className="pcc-addon">đ</span>
              </div>
              <div className="pcc-presets">
                {SHIFT_LIMIT_PRESETS.map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setShiftTotalLimit(val)}
                    className={`pcc-preset-btn ${shiftTotalLimit === val ? 'is-active' : ''}`}
                  >
                    {formatPresetLabel(val, '0 đ (Không giới hạn)')}
                  </button>
                ))}
              </div>
              <p className="pcc-hint">
                Khi tổng chi trong ca vượt mức này, các phiếu chi tiếp theo sẽ chuyển sang chờ duyệt.
              </p>
            </div>

            <button type="submit" disabled={isSavingSettings} className="pcc-btn-primary">
              <Save size={15} />
              <span>{isSavingSettings ? 'Đang lưu...' : 'Lưu thiết lập'}</span>
            </button>
          </div>
        </form>

        <section className="pcc-card pcc-queue-card">
          <div className="pcc-queue-toolbar">
            <div className="pcc-tabs" role="tablist" aria-label="Lọc loại phiếu chờ xử lý">
              <button
                type="button"
                role="tab"
                aria-selected={typeFilter === 'ALL'}
                className={`pcc-tab ${typeFilter === 'ALL' ? 'is-active' : ''}`}
                onClick={() => {
                  setTypeFilter('ALL');
                  setPage(1);
                }}
              >
                Tất cả ({queueItems.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={typeFilter === 'PENDING_EXPENSE'}
                className={`pcc-tab ${typeFilter === 'PENDING_EXPENSE' ? 'is-active' : ''}`}
                onClick={() => {
                  setTypeFilter('PENDING_EXPENSE');
                  setPage(1);
                }}
              >
                Chi két chờ duyệt ({pendingExpenseCount})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={typeFilter === 'UNCONFIRMED_DROP'}
                className={`pcc-tab ${typeFilter === 'UNCONFIRMED_DROP' ? 'is-active' : ''}`}
                onClick={() => {
                  setTypeFilter('UNCONFIRMED_DROP');
                  setPage(1);
                }}
              >
                Rút két chờ nhận ({unconfirmedDropCount})
              </button>
            </div>

            <div className="pcc-search-box">
              <Search size={14} className="pcc-search-icon" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setPage(1);
                }}
                placeholder="Tìm mã phiếu, thu ngân, lý do..."
                className="pcc-search-input"
              />
              {searchTerm && (
                <button
                  type="button"
                  className="pcc-search-clear"
                  onClick={() => {
                    setSearchTerm('');
                    setPage(1);
                  }}
                  aria-label="Xóa tìm kiếm"
                >
                  <X size={13} />
                </button>
              )}
            </div>
          </div>

          <div className="pcc-table-wrap">
            <table className="pcc-table">
              <colgroup>
                <col style={{ width: '11%' }} />
                <col style={{ width: '9.5%' }} />
                <col style={{ width: '19%' }} />
                <col style={{ width: '31.5%' }} />
                <col style={{ width: '13%' }} />
                <col style={{ width: '16%' }} />
              </colgroup>
              <thead>
                <tr>
                  <th>Mã phiếu</th>
                  <th>Loại</th>
                  <th>Thu ngân</th>
                  <th>Lý do / Ghi chú</th>
                  <th className="pcc-col-right">Số tiền</th>
                  <th className="pcc-col-right">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {isLoading && queueItems.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="pcc-empty-row">
                      Đang tải danh sách phiếu...
                    </td>
                  </tr>
                ) : paginatedItems.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="pcc-empty-row">
                      {searchTerm.trim()
                        ? 'Không tìm thấy phiếu phù hợp với từ khóa.'
                        : 'Không có phiếu chi hoặc khoản rút két nào đang chờ xử lý.'}
                    </td>
                  </tr>
                ) : (
                  paginatedItems.map(({ kind, movement }) => {
                    const isExpense = kind === 'EXPENSE';
                    const isBusy = actionLoadingId === movement.id;
                    const reasonText =
                      movement.reason || (isExpense ? 'Chi vặt tại quầy' : 'Rút két nộp quỹ');

                    return (
                      <tr key={`${kind}-${movement.id}`}>
                        <td>
                          <span className="pcc-code" title={movement.id}>
                            #{movement.id.slice(0, 8)}
                          </span>
                        </td>
                        <td>
                          <span className={`pcc-kind ${isExpense ? 'is-expense' : 'is-drop'}`}>
                            {isExpense ? 'Chi két' : 'Rút két'}
                          </span>
                        </td>
                        <td>
                          <div className="pcc-actor-name" title={movement.createdByName || 'Thu ngân'}>
                            {movement.createdByName || 'Thu ngân'}
                          </div>
                          <div className="pcc-actor-time">
                            {formatOccurredAt(movement.occurredAtUtc)}
                          </div>
                        </td>
                        <td>
                          <div className="pcc-reason" title={reasonText}>
                            {reasonText}
                          </div>
                        </td>
                        <td className="pcc-col-right">
                          <span
                            className={`pcc-amount ${
                              isExpense ? 'pcc-amount--expense' : 'pcc-amount--drop'
                            }`}
                          >
                            {isExpense ? '-' : '+'}
                            {movement.amount.toLocaleString('vi-VN')} đ
                          </span>
                        </td>
                        <td className="pcc-col-right">
                          <div className="pcc-row-actions">
                            {isExpense ? (
                              <>
                                <button
                                  type="button"
                                  className="pcc-act-btn pcc-act-btn--reject"
                                  disabled={isBusy}
                                  onClick={() => {
                                    setRejectingId(movement.id);
                                    setRejectionReason('');
                                  }}
                                >
                                  Từ chối
                                </button>
                                <button
                                  type="button"
                                  className="pcc-act-btn pcc-act-btn--approve"
                                  disabled={isBusy}
                                  onClick={() => void handleApprove(movement.id)}
                                >
                                  {isBusy ? 'Đang duyệt...' : 'Duyệt'}
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                className="pcc-act-btn pcc-act-btn--confirm"
                                disabled={isBusy}
                                onClick={() => void handleConfirmDrop(movement.id)}
                              >
                                {isBusy ? 'Đang xử lý...' : 'Đã nhận tiền'}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <TablePagination
            currentPage={safePage}
            pageSize={pageSize}
            totalItems={filteredItems.length}
            pageSizeOptions={[10, 20, 30]}
            itemLabel="phiếu"
            isLoading={isLoading}
            onPageChange={setPage}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setPage(1);
            }}
          />
        </section>
      </div>

      {rejectingId && (
        <div
          className="pcc-modal-backdrop"
          onClick={() => {
            if (!actionLoadingId) {
              setRejectingId(null);
              setRejectionReason('');
            }
          }}
        >
          <div className="pcc-modal" onClick={(e) => e.stopPropagation()}>
            <h3>Từ chối phiếu chi</h3>
            <p>Nhập lý do từ chối để thu ngân nắm rõ và không xuất quỹ cho khoản này.</p>

            <textarea
              rows={3}
              autoFocus
              placeholder="Ví dụ: Không thuộc danh mục chi vặt, cần chứng từ..."
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              className="pcc-modal-textarea"
            />

            <div className="pcc-modal-actions">
              <button
                type="button"
                className="pcc-btn-cancel"
                onClick={() => {
                  setRejectingId(null);
                  setRejectionReason('');
                }}
              >
                Hủy
              </button>
              <button
                type="button"
                className="pcc-btn-danger"
                onClick={() => void handleRejectConfirm()}
                disabled={actionLoadingId === rejectingId}
              >
                {actionLoadingId === rejectingId ? 'Đang xử lý...' : 'Xác nhận từ chối'}
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <AdminToast
          toast={toast}
          onClose={() => {
            if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
            setToast(null);
          }}
        />
      )}
    </div>
  );
};
