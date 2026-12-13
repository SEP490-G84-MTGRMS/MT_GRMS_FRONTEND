import { useCallback, useEffect, useMemo, useRef, useState, type FC, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Eye,
  History,
  Loader2,
  RefreshCw,
  RotateCcw,
  Search,
  UserCheck,
} from 'lucide-react';
import { posShiftApi } from '../api/posShiftApi';
import type { ConfirmHandoverRequest, ForceCloseShiftRequest, ShiftDetailResponse } from '../types/posShift.types';
import { employeeApi } from '../../employee/api/employeeApi';
import { SortableHeader, TablePagination, useTableSort } from '../../../components/common';
import { AdminToast, type ToastState } from '../../admin/components';
import { useAuthStore } from '../../../stores/useAuthStore';
import { BRANCH_CHANGED_EVENT, readSessionActiveBranch, useActiveBranchStore } from '../../../stores/useActiveBranchStore';
import {
  canApproveShift,
  dedupeParticipants,
  ForceCloseShiftModal,
  formatShiftDate,
  formatVnd,
  getShiftStatus,
  ShiftDetailModal,
  ShiftHandoverModal,
} from '../components/modals/ShiftHistoryModals';
import '../../purchase-order/purchase-order.css';
import '../pos.css';
import '../shiftHistory.css';

type TimePreset = 'today' | '7days' | '30days' | 'all';

/** Quy đổi bộ lọc mốc thời gian nhanh (Hôm nay / 7 ngày / 30 ngày) sang chuỗi ISO để lọc lịch sử ca. */
function getFromIso(preset: TimePreset): string | undefined {
  const now = new Date();
  if (preset === 'today') return new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
  if (preset === '7days') return new Date(now.getTime() - 7 * 86_400_000).toISOString();
  if (preset === '30days') return new Date(now.getTime() - 30 * 86_400_000).toISOString();
  return undefined;
}

const COLGROUP = (
  <colgroup>
    <col style={{ width: 155 }} /><col style={{ width: 122 }} /><col style={{ width: 128 }} />
    <col style={{ width: 175 }} /><col style={{ width: 100 }} /><col style={{ width: 105 }} />
    <col style={{ width: 100 }} /><col style={{ width: 100 }} /><col style={{ width: 148 }} />
    <col style={{ width: 148 }} />
  </colgroup>
);

/** Màn hình Lịch sử chốt ca & bàn giao quầy: lọc, xem chi tiết kết toán, duyệt bàn giao và đóng ca cưỡng bức. */
export const PosShiftPage: FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuthStore();
  const isOwnerOrAdmin = user?.role === 'STORE_OWNER' || user?.role === 'ADMIN';
  const branchFromUrl = searchParams.get('branchId');
  const linkedShiftId = searchParams.get('shiftId');

  const [branchId, setBranchId] = useState(branchFromUrl || user?.branchId || '');
  const [draftCode, setDraftCode] = useState('');
  const [draftCashier, setDraftCashier] = useState('');
  const [codeQuery, setCodeQuery] = useState('');
  const [cashierQuery, setCashierQuery] = useState('');
  const [timePreset, setTimePreset] = useState<TimePreset>('7days');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [tillFilter, setTillFilter] = useState('ALL');
  const [onlyDiscrepancy, setOnlyDiscrepancy] = useState(false);
  const [pageIndex, setPageIndex] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [shifts, setShifts] = useState<ShiftDetailResponse[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [detailShift, setDetailShift] = useState<ShiftDetailResponse | null>(null);
  const [handoverShift, setHandoverShift] = useState<ShiftDetailResponse | null>(null);
  const [forceCloseShift, setForceCloseShift] = useState<ShiftDetailResponse | null>(null);
  const [busy, setBusy] = useState(false);

  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showToast = useCallback((message: string, type: ToastState['type'] = 'info') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ id: String(Date.now()), message, type });
    toastTimerRef.current = setTimeout(() => setToast(null), 4000);
  }, []);

  useEffect(() => () => { if (toastTimerRef.current) clearTimeout(toastTimerRef.current); }, []);

  useEffect(() => {
    if (!linkedShiftId || user?.role !== 'STORE_OWNER') return;
    let active = true;
    posShiftApi.getShiftById(linkedShiftId)
      .then((s) => active && setDetailShift(s))
      .catch(() => active && setErrorMessage('Không thể mở ca bán hàng từ thông báo.'));
    return () => { active = false; };
  }, [linkedShiftId, user?.role]);

  useEffect(() => {
    let mounted = true;
    const syncBranchParam = (id: string) => {
      setSearchParams((prev) => {
        if (prev.get('branchId') === id) return prev;
        const next = new URLSearchParams(prev);
        next.set('branchId', id);
        return next;
      }, { replace: true });
    };

    employeeApi.getBranches().then((list) => {
      if (!mounted || !list?.length) return;
      let initialId = '';
      if (!isOwnerOrAdmin) {
        initialId = list.find((b) => b.id === user?.branchId)?.id ?? list[0].id;
      } else {
        if (branchFromUrl === 'ALL') {
          initialId = 'ALL';
        } else if (branchFromUrl) {
          const urlMatch = list.find((b) => b.id === branchFromUrl || b.name.includes(branchFromUrl));
          if (urlMatch) {
            initialId = urlMatch.id;
            const store = useActiveBranchStore.getState();
            const fullBranch = store.branches.find((b) => b.id === urlMatch.id);
            if (fullBranch && store.activeBranch?.id !== fullBranch.id) {
              store.selectBranch(fullBranch);
            }
          }
        }
        if (!initialId) {
          const active = useActiveBranchStore.getState().activeBranch ?? readSessionActiveBranch();
          if (active?.id === 'ALL') initialId = 'ALL';
          else if (active?.id) initialId = list.find((b) => b.id === active.id || b.name === active.name)?.id ?? '';
        }
        if (!initialId) {
          initialId = list.find((b) => b.id === user?.branchId)?.id ?? list[0].id;
        }
      }
      setBranchId(initialId);
      syncBranchParam(initialId);
    });

    const onBranchChange = (e: Event) => {
      if (!isOwnerOrAdmin) return;
      const b = (e as CustomEvent).detail;
      if (b?.id) {
        setBranchId(b.id);
        syncBranchParam(b.id);
      }
    };
    window.addEventListener(BRANCH_CHANGED_EVENT, onBranchChange);
    return () => {
      mounted = false;
      window.removeEventListener(BRANCH_CHANGED_EVENT, onBranchChange);
    };
  }, [branchFromUrl, user?.branchId, isOwnerOrAdmin, setSearchParams]);

  /** Tải danh sách lịch sử ca theo chi nhánh đang chọn (hoặc gộp toàn bộ chi nhánh nếu Chủ chọn ALL). */
  const fetchShifts = useCallback(async () => {
    if (!branchId || branchId.startsWith('BR-')) return;
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const fromIso = getFromIso(timePreset);
      const data = branchId === 'ALL' && isOwnerOrAdmin
        ? (await Promise.all((await employeeApi.getBranches()).map((b) => posShiftApi.getShiftHistory(b.id, fromIso)))).flat()
        : await posShiftApi.getShiftHistory(branchId, fromIso);
      setShifts(data || []);
      setPageIndex(1);
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || err?.message || 'Không thể tải lịch sử ca làm việc.');
    } finally {
      setIsLoading(false);
    }
  }, [branchId, timePreset, isOwnerOrAdmin]);

  useEffect(() => { void fetchShifts(); }, [fetchShifts]);

  const tillOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of shifts) {
      if (s.tillId) {
        map.set(s.tillId, s.tillName || 'Két quầy');
      }
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [shifts]);

  // Lọc ca trên client theo mã ca, tên thu ngân, két quầy, trạng thái và ngưỡng chênh lệch >= 1.000đ (đầu ca hoặc cuối ca)
  const filteredShifts = useMemo(() => {
    const cq = codeQuery.trim().toLowerCase();
    const nq = cashierQuery.trim().toLowerCase();
    return shifts.filter((s) => {
      if (cq && !(s.shiftCode || '').toLowerCase().includes(cq) && !(s.notes || '').toLowerCase().includes(cq)) return false;
      if (nq && !s.participants?.some((p) => (p.fullName || p.userName || '').toLowerCase().includes(nq))) return false;
      if (tillFilter !== 'ALL' && s.tillId !== tillFilter) return false;
      if (onlyDiscrepancy) {
        const hasClosingDiff = Math.abs(s.discrepancy ?? 0) >= 1000;
        const hasOpeningDiff = Math.abs(s.openingDiscrepancy ?? 0) >= 1000;
        if (!hasClosingDiff && !hasOpeningDiff) return false;
      }
      if (statusFilter === 'OPEN') return s.status === 1 || String(s.status).toUpperCase() === 'OPEN';
      if (statusFilter === 'CLOSED') return s.status === 2 || String(s.status).toUpperCase() === 'CLOSED';
      if (statusFilter === 'DISPUTED') return s.handoverStatus === 3 || String(s.handoverStatus).toUpperCase() === 'DISPUTED';
      if (statusFilter === 'CONFIRMED') return s.handoverStatus === 2 || String(s.handoverStatus).toUpperCase() === 'CONFIRMED';
      return true;
    });
  }, [shifts, codeQuery, cashierQuery, tillFilter, onlyDiscrepancy, statusFilter]);

  const { sort, handleSort, sortedItems } = useTableSort(filteredShifts, {
    shiftCode: (s) => s.shiftCode || '',
    openedAtUtc: (s) => s.openedAtUtc || '',
    closedAtUtc: (s) => s.closedAtUtc || '',
    cashier: (s) => s.participants?.[0]?.fullName || s.participants?.[0]?.userName || '',
    openingFloat: (s) => s.openingFloat ?? 0,
    expectedCash: (s) => s.expectedCash ?? 0,
    actualCashCounted: (s) => s.actualCashCounted ?? -1,
    discrepancy: (s) => s.discrepancy ?? 0,
    handoverStatus: (s) => String(s.handoverStatus || ''),
  });

  const pageItems = useMemo(() => sortedItems.slice((pageIndex - 1) * pageSize, pageIndex * pageSize), [sortedItems, pageIndex, pageSize]);

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    setCodeQuery(draftCode);
    setCashierQuery(draftCashier);
    setPageIndex(1);
  };

  const handleReset = () => {
    setDraftCode(''); setDraftCashier(''); setCodeQuery(''); setCashierQuery('');
    setTimePreset('7days'); setStatusFilter('ALL'); setTillFilter('ALL'); setOnlyDiscrepancy(false); setPageIndex(1);
  };

  /** Gửi quyết định duyệt bàn giao ca (CONFIRMED = ghi Sổ quỹ, DISPUTED = tạm giữ đối soát) lên backend. */
  const handleHandover = async (id: string, req: ConfirmHandoverRequest) => {
    setBusy(true);
    try {
      await posShiftApi.confirmHandover(id, req);
      showToast(
        req.status === 3
          ? 'Đã đánh dấu ca cần đối soát (chưa hạch toán Sổ quỹ).'
          : 'Đã xác nhận bàn giao và chuyển sang sổ quỹ!',
        'success'
      );
      setHandoverShift(null);
      await fetchShifts();
    } catch (err: any) {
      showToast(err?.response?.data?.message || 'Lỗi xác nhận bàn giao ca.', 'error');
    } finally { setBusy(false); }
  };

  /** Thực hiện đóng ca cưỡng bức từ xa cho ca đang mở và kết chuyển số tiền kiểm đếm vào Sổ quỹ. */
  const handleForceClose = async (shift: ShiftDetailResponse, req: ForceCloseShiftRequest) => {
    setBusy(true);
    try {
      await posShiftApi.forceCloseShift(shift.id, req);
      showToast(`Đã buộc đóng ca #${shift.shiftCode} và ghi nhận vào sổ quỹ.`, 'success');
      setForceCloseShift(null);
      await fetchShifts();
    } catch (err: any) {
      showToast(err?.response?.data?.message || 'Lỗi buộc đóng ca.', 'error');
    } finally { setBusy(false); }
  };

  const isDirty = Boolean(
    draftCode || draftCashier || codeQuery || cashierQuery || timePreset !== '7days' || statusFilter !== 'ALL' || tillFilter !== 'ALL' || onlyDiscrepancy
  );

  return (
    <div className="po-matrix-container shift-page">
      <div className="so-list-header">
        <h1 className="so-list-title">
          <History size={20} color="var(--blue-primary, #0f766e)" />
          <span>Lịch Sử Chốt Ca &amp; Bàn Giao Quầy</span>
          {isLoading && <Loader2 size={16} className="animate-spin" style={{ color: '#0f766e' }} />}
        </h1>
        <div className="so-list-header-actions">
          <button type="button" className="po-btn po-btn-secondary" onClick={() => navigate('/store-owner/employees/schedule')}>
            <ArrowLeft size={14} /><span>{user?.role === 'STORE_OWNER' ? 'Lịch làm việc' : 'Bán hàng'}</span>
          </button>
          <button type="button" className="po-btn po-btn-secondary" onClick={() => void fetchShifts()} disabled={isLoading}>
            <RefreshCw size={14} className={isLoading ? 'animate-spin' : ''} /><span>Làm mới</span>
          </button>
        </div>
      </div>

      <form className="so-list-filter" onSubmit={handleSearch}>
        <div className="shift-filter-grid">
          <div className="so-list-filter-field">
            <label className="so-list-filter-label">Mã ca:</label>
            <input className="so-list-filter-input" value={draftCode} onChange={(e) => setDraftCode(e.target.value)} placeholder="Nhập mã ca..." />
          </div>
          <div className="so-list-filter-field">
            <label className="so-list-filter-label">Thu ngân:</label>
            <input className="so-list-filter-input" value={draftCashier} onChange={(e) => setDraftCashier(e.target.value)} placeholder="Nhập tên thu ngân..." />
          </div>
          <div className="so-list-filter-field">
            <label className="so-list-filter-label">Thời gian:</label>
            <select className={`so-list-filter-select ${timePreset !== '7days' ? 'so-list-filter-select--active' : ''}`} value={timePreset} onChange={(e) => { setTimePreset(e.target.value as TimePreset); setPageIndex(1); }}>
              <option value="today">Hôm nay</option>
              <option value="7days">7 ngày qua</option>
              <option value="30days">30 ngày qua</option>
              <option value="all">Tất cả thời gian</option>
            </select>
          </div>
          <div className="so-list-filter-field">
            <label className="so-list-filter-label">Két quầy:</label>
            <select className={`so-list-filter-select ${tillFilter !== 'ALL' ? 'so-list-filter-select--active' : ''}`} value={tillFilter} onChange={(e) => { setTillFilter(e.target.value); setPageIndex(1); }}>
              <option value="ALL">Tất cả két quầy</option>
              {tillOptions.map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          </div>
          <div className="so-list-filter-field">
            <label className="so-list-filter-label">Trạng thái:</label>
            <select className={`so-list-filter-select ${statusFilter !== 'ALL' ? 'so-list-filter-select--active' : ''}`} value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPageIndex(1); }}>
              <option value="ALL">Tất cả trạng thái</option>
              <option value="OPEN">Đang mở</option>
              <option value="CLOSED">Đã chốt ca</option>
              <option value="DISPUTED">Cần đối soát</option>
              <option value="CONFIRMED">Đã xác nhận</option>
            </select>
          </div>
        </div>

        <div className="so-list-filter-row so-list-filter-row--footer">
          <label className={`shift-filter-check ${onlyDiscrepancy ? 'shift-filter-check--active' : ''}`}>
            <input
              type="checkbox"
              checked={onlyDiscrepancy}
              onChange={(e) => { setOnlyDiscrepancy(e.target.checked); setPageIndex(1); }}
            />
            <span>Chỉ ca có chênh lệch</span>
          </label>
          <div className="so-list-filter-actions">
            <button type="submit" className="so-list-filter-search"><Search size={13} /><span>Tìm kiếm</span></button>
            <button type="button" className="so-list-filter-reset" disabled={!isDirty} onClick={handleReset}><RotateCcw size={13} /><span>Đặt lại</span></button>
          </div>
        </div>
      </form>

      {errorMessage && (
        <div className="shift-alert" role="alert"><AlertCircle size={16} /><span>{errorMessage}</span></div>
      )}

      <div className="so-list-table-card shift-table">
        <div className="shift-table-scroll">
          <table className="so-list-table">
            {COLGROUP}
            <thead>
              <tr>
                <th><SortableHeader label="Mã ca" active={sort.key === 'shiftCode'} direction={sort.direction} onClick={() => handleSort('shiftCode')} /></th>
                <th><SortableHeader label="Giờ mở ca" active={sort.key === 'openedAtUtc'} direction={sort.direction} onClick={() => handleSort('openedAtUtc')} /></th>
                <th><SortableHeader label="Giờ đóng ca" active={sort.key === 'closedAtUtc'} direction={sort.direction} onClick={() => handleSort('closedAtUtc')} /></th>
                <th><SortableHeader label="Thu ngân" active={sort.key === 'cashier'} direction={sort.direction} onClick={() => handleSort('cashier')} /></th>
                <th style={{ textAlign: 'right' }}><SortableHeader label="Đầu ca" align="right" active={sort.key === 'openingFloat'} direction={sort.direction} onClick={() => handleSort('openingFloat')} /></th>
                <th style={{ textAlign: 'right' }}><SortableHeader label="Lý thuyết" align="right" active={sort.key === 'expectedCash'} direction={sort.direction} onClick={() => handleSort('expectedCash')} /></th>
                <th style={{ textAlign: 'right' }}><SortableHeader label="Thực đếm" align="right" active={sort.key === 'actualCashCounted'} direction={sort.direction} onClick={() => handleSort('actualCashCounted')} /></th>
                <th style={{ textAlign: 'right' }}><SortableHeader label="Chênh lệch" align="right" active={sort.key === 'discrepancy'} direction={sort.direction} onClick={() => handleSort('discrepancy')} /></th>
                <th style={{ textAlign: 'center' }}><SortableHeader label="Trạng thái" align="center" active={sort.key === 'handoverStatus'} direction={sort.direction} onClick={() => handleSort('handoverStatus')} /></th>
                <th style={{ textAlign: 'center' }}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan={10}><div className="shift-empty"><RefreshCw size={20} className="spin" />Đang tải lịch sử ca...</div></td></tr>
              ) : pageItems.length === 0 ? (
                <tr><td colSpan={10}><div className="shift-empty"><AlertCircle size={22} color="#cbd5e1" /><b>Không có ca làm việc nào phù hợp</b></div></td></tr>
              ) : pageItems.map((s) => {
                const participants = dedupeParticipants(s.participants);
                const mainCashier = participants[0]?.fullName || participants[0]?.userName || 'Thu ngân quầy';
                const status = getShiftStatus(s);
                const unclosed = s.status === 'Open' || s.status === 1 || s.actualCashCounted == null;
                const diff = s.discrepancy ?? 0;
                const timingMatch = s.notes?.match(/\[GIẢI TRÌNH GIỜ CHỐT CA:\s*([^\]]+)\]/i)?.[1]?.trim();

                let timingBadgeLabel = 'Giải trình';
                if (timingMatch?.toUpperCase().includes('SỚM')) {
                  timingBadgeLabel = 'Chốt sớm';
                } else if (timingMatch?.toUpperCase().includes('MUỘN')) {
                  timingBadgeLabel = 'Chốt muộn';
                }

                let diffCellClass = 'shift-minus';
                let diffCellText = formatVnd(diff);
                if (unclosed) {
                  diffCellClass = 'shift-muted';
                  diffCellText = '—';
                } else if (diff === 0) {
                  diffCellClass = 'shift-muted';
                  diffCellText = '0 đ';
                } else if (diff > 0) {
                  diffCellClass = 'shift-plus';
                  diffCellText = `+${formatVnd(diff)}`;
                }

                return (
                  <tr key={s.id}>
                    <td>
                      <button type="button" className="shift-code-btn" onClick={() => setDetailShift(s)} title={s.shiftCode}>{s.shiftCode}</button>
                      {s.tillName && <span className="shift-sub">{s.tillName}</span>}
                    </td>
                    <td>{formatShiftDate(s.openedAtUtc)}</td>
                    <td>
                      {s.closedAtUtc ? formatShiftDate(s.closedAtUtc) : <span className="shift-primary">Đang mở</span>}
                      {timingMatch && (
                        <span className={`shift-sub ${timingMatch.toUpperCase().includes('MUỘN') ? 'shift-sub--danger' : 'shift-sub--warn'}`} title={timingMatch}>
                          {timingBadgeLabel}
                        </span>
                      )}
                    </td>
                    <td title={participants.map((p) => p.fullName || p.userName).join(', ')}>
                      <span style={{ fontWeight: 600 }}>{mainCashier}</span>
                      {participants.length > 1 && <span className="shift-sub">+{participants.length - 1} nhân viên khác</span>}
                    </td>
                    <td className="shift-num">
                      {formatVnd(s.openingFloat)}
                      {Math.abs(s.openingDiscrepancy ?? 0) >= 1000 && (
                        <span
                          className="shift-sub shift-sub--danger"
                          title={`Kỳ vọng đầu ca: ${formatVnd(s.openingFloatExpected ?? 0)}`}
                        >
                          Lệch {(s.openingDiscrepancy ?? 0) > 0 ? `+${formatVnd(s.openingDiscrepancy ?? 0)}` : formatVnd(s.openingDiscrepancy ?? 0)}
                        </span>
                      )}
                    </td>
                    <td className="shift-num">{formatVnd(s.expectedCash)}</td>
                    <td className="shift-num" style={{ fontWeight: 700 }}>{s.actualCashCounted != null ? formatVnd(s.actualCashCounted) : '—'}</td>
                    <td className="shift-num">
                      <span className={diffCellClass}>{diffCellText}</span>
                    </td>
                    <td style={{ textAlign: 'center' }}><span className={`shift-pill shift-pill--${status.tone}`}>{status.label}</span></td>
                    <td className="so-list-td--actions" style={{ textAlign: 'center' }}>
                      <div className="so-list-actions" style={{ justifyContent: 'center' }}>
                        <button type="button" className="so-list-action-btn" onClick={() => setDetailShift(s)}><Eye size={12} /><span>Xem</span></button>
                        {!s.closedAtUtc && isOwnerOrAdmin && s.cashierUserId !== user?.id && (
                          <button type="button" className="so-list-action-btn so-list-action-btn--danger" onClick={() => setForceCloseShift(s)}><AlertTriangle size={12} /><span>Đóng ca</span></button>
                        )}
                        {isOwnerOrAdmin && canApproveShift(s) && (
                          <button type="button" className="so-list-action-btn so-list-action-btn--success" onClick={() => setHandoverShift(s)}><UserCheck size={12} /><span>Duyệt</span></button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {filteredShifts.length > 0 && (
          <TablePagination
            currentPage={pageIndex}
            pageSize={pageSize}
            totalItems={filteredShifts.length}
            itemLabel="ca làm việc"
            pageSizeOptions={[10, 20, 30, 50]}
            onPageChange={setPageIndex}
            onPageSizeChange={(size) => { setPageSize(size); setPageIndex(1); }}
            isLoading={isLoading}
          />
        )}
      </div>

      {detailShift && (
        <ShiftDetailModal
          shift={detailShift}
          canApprove={isOwnerOrAdmin}
          onClose={() => {
            setDetailShift(null);
            if (linkedShiftId) setSearchParams((p) => { const n = new URLSearchParams(p); n.delete('shiftId'); return n; }, { replace: true });
          }}
          onApprove={setHandoverShift}
        />
      )}

      {isOwnerOrAdmin && handoverShift && (
        <ShiftHandoverModal key={handoverShift.id} shift={handoverShift} busy={busy} onClose={() => setHandoverShift(null)} onSubmit={handleHandover} />
      )}

      {forceCloseShift && (
        <ForceCloseShiftModal key={forceCloseShift.id} shift={forceCloseShift} busy={busy} onClose={() => setForceCloseShift(null)} onSubmit={handleForceClose} onWarn={(m) => showToast(m, 'warning')} />
      )}

      {toast && <AdminToast toast={toast} onClose={() => setToast(null)} />}
    </div>
  );
};
