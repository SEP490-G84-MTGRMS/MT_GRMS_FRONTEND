import { useState, type FC } from 'react';
import { X } from 'lucide-react';
import type {
  ConfirmHandoverRequest,
  ForceCloseShiftRequest,
  ShiftDetailResponse,
  ShiftParticipantDto,
} from '../../types/posShift.types';

export const formatVnd = (n: number) => `${Math.round(n).toLocaleString('vi-VN')} đ`;
const formatSignedVnd = (n: number) => (n > 0 ? `+${formatVnd(n)}` : formatVnd(n));

/** Hiển thị trực tiếp chuỗi thời gian giờ Việt Nam (UTC+7) từ BE, không chuyển đổi múi giờ. */
export function formatShiftDate(iso?: string | null): string {
  if (!iso) return '—';
  const trimmed = iso.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(trimmed);
  if (match) {
    const [, yyyy, mm, dd, hh, min] = match;
    return `${hh}:${min} ${dd}/${mm}/${yyyy}`;
  }
  return trimmed;
}

/** Chuyển mốc thời gian UTC (như phiếu thu/chi két) sang giờ Việt Nam (UTC+7). */
function formatUtcToVnDate(iso?: string | null): string {
  if (!iso) return '—';
  const trimmed = iso.trim();
  const parsed = new Date(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(trimmed) ? trimmed : `${trimmed}Z`);
  if (Number.isNaN(parsed.getTime())) return trimmed;
  return parsed.toLocaleString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function dedupeParticipants(list?: ShiftParticipantDto[]): ShiftParticipantDto[] {
  if (!list?.length) return [];
  const seen = new Set<string>();
  return list.filter((p) => {
    const k = (p.userId || p.fullName || p.userName || '').trim();
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export function getShiftStatus(s: ShiftDetailResponse): { label: string; tone: string } {
  if (s.status === 'Open' || s.status === 1) return { label: 'Đang mở ca', tone: 'open' };
  if (s.status === 'Closing' || s.status === 3) return { label: 'Đang kiểm đếm', tone: 'closing' };
  if (s.handoverStatus === 2 || s.handoverStatus === 'CONFIRMED') return { label: 'Đã xác nhận', tone: 'confirmed' };
  if (s.handoverStatus === 3 || s.handoverStatus === 'DISPUTED') return { label: 'Cần đối soát', tone: 'disputed' };
  return { label: 'Chờ xác nhận', tone: 'pending' };
}

export const canApproveShift = (s: ShiftDetailResponse) =>
  Boolean(s.closedAtUtc) &&
  s.handoverStatus !== 2 &&
  s.handoverStatus !== 'CONFIRMED';

/* ─── 1. Modal Chi tiết phiên ca ─── */
export const ShiftDetailModal: FC<{
  shift: ShiftDetailResponse;
  canApprove?: boolean;
  onClose: () => void;
  onApprove?: (shift: ShiftDetailResponse) => void;
}> = ({ shift, canApprove, onClose, onApprove }) => {
  const status = getShiftStatus(shift);
  const cashiers = dedupeParticipants(shift.participants).map((p) => p.fullName || p.userName || 'Thu ngân');
  const cashRefunds = shift.totalCashRefunds ?? 0;
  const cashSales =
    shift.totalCashSales ??
    Math.max(0, shift.expectedCash - shift.openingFloat - shift.totalCashIn + shift.totalCashOut + cashRefunds);
  const unclosed = shift.status === 'Open' || shift.status === 1 || shift.actualCashCounted == null;
  const diff = shift.discrepancy ?? 0;
  const shiftNotes = (shift.notes || '').trim();

  return (
    <div className="shift-modal-backdrop" onClick={onClose}>
      <div className="shift-modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="shift-modal-head">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <h3>Chi tiết phiên ca {shift.shiftCode}</h3>
              <span className={`shift-pill shift-pill--${status.tone}`}>{status.label}</span>
            </div>
            <div className="shift-muted" style={{ fontSize: 12.5, marginTop: 3 }}>{shift.shiftName}</div>
          </div>
          <button type="button" className="so-list-action-btn so-list-action-btn--icon" onClick={onClose} aria-label="Đóng">
            <X size={16} />
          </button>
        </div>

        <div className="shift-modal-body">
          <div className="shift-meta-box">
            <div className="shift-meta-times">
              <div>
                <small>Giờ mở ca</small>
                <b>{formatShiftDate(shift.openedAtUtc)}</b>
              </div>
              <div>
                <small>Giờ đóng ca</small>
                <b>{shift.closedAtUtc ? formatShiftDate(shift.closedAtUtc) : 'Đang mở'}</b>
              </div>
            </div>
            <div className="shift-meta-staff">
              <small>Thu ngân trực ca ({cashiers.length || 1})</small>
              <div className="shift-staff-list">
                {(cashiers.length ? cashiers : ['Thu ngân quầy']).map((name) => (
                  <span key={name} className="shift-staff-chip">{name}</span>
                ))}
              </div>
            </div>
          </div>

          <div>
            <div className="shift-section-label">Báo cáo kết toán tiền két</div>
            <div className="shift-reconcile-grid">
              <div className="shift-reconcile-col">
                <div className="shift-ledger-row">
                  <span className="shift-muted">Vốn đầu ca</span>
                  <span className="shift-num">{formatVnd(shift.openingFloat)}</span>
                </div>
                <div className="shift-ledger-row">
                  <span className="shift-muted">Doanh thu tiền mặt (+)</span>
                  <span className="shift-num shift-plus">+{formatVnd(cashSales)}</span>
                </div>
                <div className="shift-ledger-row">
                  <span className="shift-muted">Nạp thêm vào két (+)</span>
                  <span className="shift-num">+{formatVnd(shift.totalCashIn)}</span>
                </div>
                <div className="shift-ledger-row">
                  <span className="shift-muted">Chi / rút khỏi két (-)</span>
                  <span className="shift-num">-{formatVnd(shift.totalCashOut)}</span>
                </div>
                {cashRefunds > 0 && (
                  <div className="shift-ledger-row">
                    <span className="shift-muted">
                      Hoàn tiền mặt (-){shift.returnOrdersCount ? ` (${shift.returnOrdersCount} lượt)` : ''}
                    </span>
                    <span className="shift-num shift-minus">-{formatVnd(cashRefunds)}</span>
                  </div>
                )}
              </div>

              <div className="shift-reconcile-col">
                <div className="shift-ledger-row shift-ledger-row--total" style={{ borderTop: 'none' }}>
                  <span>Tiền mặt lý thuyết</span>
                  <span className="shift-num shift-primary">{formatVnd(shift.expectedCash)}</span>
                </div>
                <div className="shift-ledger-row">
                  <span className="shift-muted">Thực đếm lúc chốt ca</span>
                  <span className="shift-num" style={{ fontWeight: 700 }}>{unclosed ? '—' : formatVnd(shift.actualCashCounted!)}</span>
                </div>
                <div className="shift-ledger-row shift-ledger-row--diff" style={{ marginTop: 'auto' }}>
                  <span>Chênh lệch đối soát</span>
                  <span className={`shift-num ${unclosed ? 'shift-muted' : diff === 0 ? 'shift-primary' : diff > 0 ? 'shift-plus' : 'shift-minus'}`}>
                    {unclosed ? 'Đang mở' : diff === 0 ? 'Khớp (0 đ)' : diff > 0 ? `Thừa +${formatVnd(diff)}` : `Thiếu ${formatVnd(diff)}`}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="shift-summary-grid">
            <div><small>Doanh thu chuyển khoản</small><b>{formatVnd(shift.totalBankRevenue)}</b></div>
            <div><small>Để lại két ca sau</small><b>{formatVnd(shift.retainedFloatAmount ?? 0)}</b></div>
            <div><small>Nộp két an toàn / Chủ</small><b className="shift-primary">{formatVnd(shift.droppedToSafeAmount ?? 0)}</b></div>
          </div>

          {Math.abs(shift.openingDiscrepancy ?? 0) >= 1000 && (
            <div className="shift-note shift-note--danger">
              <b>Cảnh báo chênh lệch đầu ca</b>
              Kỳ vọng từ ca trước: {formatVnd(shift.openingFloatExpected ?? 0)} · Nhân viên khai báo: {formatVnd(shift.openingFloat ?? 0)} (
              {(shift.openingDiscrepancy ?? 0) > 0
                ? `Thừa +${formatVnd(shift.openingDiscrepancy ?? 0)}`
                : `Thiếu ${formatVnd(shift.openingDiscrepancy ?? 0)}`}
              ).
            </div>
          )}

          {shift.discrepancyReason && (
            <div className="shift-note shift-note--danger">
              <b>Lý do giải trình chênh lệch</b>
              {shift.discrepancyReason}
            </div>
          )}
          <div className="shift-note">
            <b>Ghi chú bàn giao / Ghi chú ca</b>
            {shiftNotes || <span className="shift-muted">Không có ghi chú phát sinh trong ca.</span>}
          </div>

          {shift.cashMovements?.length > 0 && (
            <div>
              <div className="shift-section-label">Phiếu thu / chi trong ca ({shift.cashMovements.length})</div>
              <div className="shift-movements-scroll">
                <table className="shift-movements-table">
                  <colgroup>
                    <col style={{ width: 118 }} />
                    <col style={{ width: 48 }} />
                    <col style={{ width: 105 }} />
                    <col style={{ width: 96 }} />
                    <col />
                    <col style={{ width: 155 }} />
                  </colgroup>
                  <thead>
                    <tr>
                      <th>Thời gian</th>
                      <th>Loại</th>
                      <th style={{ textAlign: 'right' }}>Số tiền</th>
                      <th>Trạng thái</th>
                      <th>Lý do</th>
                      <th>Người lập</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shift.cashMovements.map((m) => {
                      const isIn = m.movementType === 1 || m.movementType === 'IN';
                      const rejected = m.status === 3 || m.status === 'Rejected';
                      const cancelled = m.status === 4 || m.status === 'Cancelled';
                      const st = rejected ? 'Từ chối' : cancelled ? 'Đã hủy' : m.status === 2 || m.status === 'PendingApproval' ? 'Chờ duyệt' : 'Đã ghi nhận';
                      return (
                        <tr key={m.id} style={{ opacity: rejected || cancelled ? 0.6 : 1 }}>
                          <td style={{ whiteSpace: 'nowrap' }}>{formatUtcToVnDate(m.occurredAtUtc)}</td>
                          <td className={isIn ? 'shift-plus' : 'shift-minus'} style={{ whiteSpace: 'nowrap' }}>{isIn ? 'Thu' : 'Chi'}</td>
                          <td className="shift-num" style={{ textDecoration: rejected || cancelled ? 'line-through' : 'none' }}>{formatVnd(m.amount)}</td>
                          <td style={{ whiteSpace: 'nowrap' }}>{st}</td>
                          <td>
                            {m.reason}
                            {rejected && m.rejectionReason && (
                              <span className="shift-sub shift-sub--danger">Từ chối: {m.rejectionReason}</span>
                            )}
                          </td>
                          <td title={m.createdByName || 'Thu ngân'}>{m.createdByName || 'Thu ngân'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <div className="shift-modal-foot">
          <button type="button" className="po-btn po-btn-secondary" onClick={onClose}>Đóng</button>
          {canApprove && onApprove && canApproveShift(shift) && (
            <button
              type="button"
              className="po-btn po-btn-primary"
              onClick={() => {
                onClose();
                onApprove(shift);
              }}
            >
              Duyệt bàn giao
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

/* ─── 2. Modal Duyệt bàn giao ca (hỗ trợ Tạm giữ đối soát, xác nhận lệch đầu ca & chốt lại số thực nhận) ─── */
export const ShiftHandoverModal: FC<{
  shift: ShiftDetailResponse;
  busy: boolean;
  onClose: () => void;
  onSubmit: (id: string, req: ConfirmHandoverRequest) => Promise<void>;
}> = ({ shift, busy, onClose, onSubmit }) => {
  const expectedCash = shift.expectedCash ?? 0;
  const reportedActual = shift.actualCashCounted ?? expectedCash;
  const reportedRetained = shift.retainedFloatAmount ?? 0;
  const reportedDropped = shift.droppedToSafeAmount ?? 0;
  const openingDiff = shift.openingDiscrepancy ?? 0;
  const closingDiff = shift.discrepancy ?? (reportedActual - expectedCash);

  const hasOpeningDiscrepancy = Math.abs(openingDiff) >= 1000;
  const hasClosingDiscrepancy = Math.abs(closingDiff) >= 1000;
  const isCurrentlyDisputed = shift.handoverStatus === 3 || shift.handoverStatus === 'DISPUTED';
  const canAdjustVerifiedAmounts = hasClosingDiscrepancy || hasOpeningDiscrepancy || isCurrentlyDisputed;

  const [decision, setDecision] = useState<2 | 3>(2);
  const [disputeReason, setDisputeReason] = useState('');
  const [ackOpeningDiscrepancy, setAckOpeningDiscrepancy] = useState(false);
  const [enableVerifiedOverride, setEnableVerifiedOverride] = useState(false);
  const [verifiedActual, setVerifiedActual] = useState(reportedActual);
  const [verifiedRetained, setVerifiedRetained] = useState(reportedRetained);
  const [verifiedDropped, setVerifiedDropped] = useState(reportedDropped);
  const [resolutionNote, setResolutionNote] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const verifiedDiff = verifiedActual - expectedCash;
  const allocationDelta = Math.abs(verifiedRetained + verifiedDropped - verifiedActual);
  const shiftNotes = (shift.notes || '').trim();

  const handleVerifiedActualChange = (nextActual: number) => {
    const safeActual = Number.isFinite(nextActual) ? Math.max(0, nextActual) : 0;
    const nextRetained = Math.min(verifiedRetained, safeActual);
    setVerifiedActual(safeActual);
    setVerifiedRetained(nextRetained);
    setVerifiedDropped(Math.max(0, safeActual - nextRetained));
    setFormError(null);
  };

  const handleVerifiedRetainedChange = (nextRetained: number) => {
    const safeRetained = Number.isFinite(nextRetained) ? Math.max(0, nextRetained) : 0;
    setVerifiedRetained(safeRetained);
    setVerifiedDropped(Math.max(0, verifiedActual - safeRetained));
    setFormError(null);
  };

  const handleSubmit = async () => {
    setFormError(null);

    if (decision === 3) {
      const trimmedReason = disputeReason.trim();
      if (!trimmedReason) {
        setFormError('Vui lòng nhập lý do cần đối soát bàn giao ca.');
        return;
      }
      if (trimmedReason.length > 500) {
        setFormError('Lý do đối soát tối đa 500 ký tự.');
        return;
      }
      await onSubmit(shift.id, { status: 3, disputeReason: trimmedReason });
      return;
    }

    if (hasOpeningDiscrepancy && !ackOpeningDiscrepancy) {
      setFormError('Vui lòng tick xác nhận đã kiểm tra nguyên nhân lệch tiền đầu ca trước khi duyệt.');
      return;
    }

    if (enableVerifiedOverride) {
      if (verifiedActual < 0 || verifiedRetained < 0 || verifiedDropped < 0) {
        setFormError('Số tiền xác minh bàn giao không được nhỏ hơn 0.');
        return;
      }
      if (allocationDelta > 0.01) {
        setFormError('Tiền để lại két cộng tiền nộp két sắt phải bằng tiền thực nhận sau đối soát.');
        return;
      }
      const trimmedResolution = resolutionNote.trim();
      if (!trimmedResolution) {
        setFormError('Bắt buộc nhập lý do khi điều chỉnh lại số tiền thực nhận.');
        return;
      }
      if (trimmedResolution.length > 500) {
        setFormError('Lý do điều chỉnh tối đa 500 ký tự.');
        return;
      }

      await onSubmit(shift.id, {
        status: 2,
        disputeReason: null,
        verifiedActualCashCounted: verifiedActual,
        verifiedRetainedFloatAmount: verifiedRetained,
        verifiedDroppedToSafeAmount: verifiedDropped,
        resolutionNote: trimmedResolution,
        acknowledgeOpeningDiscrepancy: ackOpeningDiscrepancy,
      });
      return;
    }

    await onSubmit(shift.id, {
      status: 2,
      disputeReason: null,
      acknowledgeOpeningDiscrepancy: ackOpeningDiscrepancy,
    });
  };

  return (
    <div className="shift-modal-backdrop" onClick={() => !busy && onClose()}>
      <div className="shift-modal shift-modal--sm" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="shift-modal-head">
          <div>
            <h3>Duyệt bàn giao ca {shift.shiftCode}</h3>
            {shift.tillName && <div className="shift-muted" style={{ fontSize: 12, marginTop: 2 }}>{shift.tillName}</div>}
          </div>
          <button type="button" className="so-list-action-btn so-list-action-btn--icon" onClick={onClose} disabled={busy}>
            <X size={16} />
          </button>
        </div>

        <div className="shift-modal-body">
          <div className="shift-ledger">
            <div className="shift-ledger-row">
              <span className="shift-muted">Tiền đầu ca khai báo</span>
              <span className="shift-num">
                {formatVnd(shift.openingFloat ?? 0)}
                {hasOpeningDiscrepancy && (
                  <span className="shift-minus" style={{ marginLeft: 6 }}>({formatSignedVnd(openingDiff)})</span>
                )}
              </span>
            </div>
            <div className="shift-ledger-row">
              <span className="shift-muted">Tiền hệ thống kỳ vọng</span>
              <span className="shift-num">{formatVnd(expectedCash)}</span>
            </div>
            <div className="shift-ledger-row">
              <span className="shift-muted">Thu ngân thực đếm</span>
              <b className="shift-num">{formatVnd(reportedActual)}</b>
            </div>
            <div className="shift-ledger-row">
              <span className="shift-muted">Chênh lệch cuối ca</span>
              <b className={`shift-num ${closingDiff < 0 ? 'shift-minus' : closingDiff > 0 ? 'shift-plus' : ''}`}>
                {formatSignedVnd(closingDiff)}
              </b>
            </div>
            <div className="shift-ledger-row">
              <span className="shift-muted">Để lại két ca sau</span>
              <span className="shift-num">{formatVnd(reportedRetained)}</span>
            </div>
            <div className="shift-ledger-row shift-ledger-row--total">
              <span>Nộp két sắt (vào Sổ quỹ)</span>
              <span className="shift-num shift-primary">+{formatVnd(reportedDropped)}</span>
            </div>
          </div>

          {shiftNotes && (
            <div className="shift-note">
              <b>Ghi chú / Giải trình ca</b>
              {shiftNotes}
            </div>
          )}

          {hasOpeningDiscrepancy && (
            <div className="shift-note shift-note--danger">
              <b>Cảnh báo lệch đầu ca ({formatSignedVnd(openingDiff)})</b>
              Ca trước để lại {formatVnd(shift.openingFloatExpected ?? 0)}, nhưng thu ngân khai báo đầu ca {formatVnd(shift.openingFloat ?? 0)}. Nếu xác nhận duyệt, hệ thống sẽ tự tạo bút toán điều chỉnh đầu ca (OPEN-ADJ) vào số dư két quầy.
            </div>
          )}

          <div className="shift-handover-mode">
            <button
              type="button"
              className={`shift-handover-mode-btn ${decision === 2 ? 'shift-handover-mode-btn--confirm-active' : ''}`}
              disabled={busy}
              onClick={() => { setDecision(2); setFormError(null); }}
            >
              <span>Xác nhận bàn giao</span>
              <small>Chốt số & ghi Sổ quỹ</small>
            </button>
            <button
              type="button"
              className={`shift-handover-mode-btn ${decision === 3 ? 'shift-handover-mode-btn--dispute-active' : ''}`}
              disabled={busy}
              onClick={() => { setDecision(3); setFormError(null); }}
            >
              <span>Tạm giữ đối soát</span>
              <small>Chưa ghi Sổ quỹ để đối soát</small>
            </button>
          </div>

          {decision === 2 ? (
            <>
              {hasOpeningDiscrepancy && (
                <label className="shift-handover-check shift-handover-check--danger">
                  <input
                    type="checkbox"
                    checked={ackOpeningDiscrepancy}
                    disabled={busy}
                    onChange={(e) => { setAckOpeningDiscrepancy(e.target.checked); setFormError(null); }}
                  />
                  <span>Tôi đã kiểm tra nguyên nhân lệch đầu ca và đồng ý hạch toán điều chỉnh (OPEN-ADJ).</span>
                </label>
              )}

              {canAdjustVerifiedAmounts && (
                <label className="shift-handover-check">
                  <input
                    type="checkbox"
                    checked={enableVerifiedOverride}
                    disabled={busy}
                    onChange={(e) => { setEnableVerifiedOverride(e.target.checked); setFormError(null); }}
                  />
                  <span>Thu ngân đếm/nhập nhầm — điều chỉnh lại số tiền thực nhận sau đối soát</span>
                </label>
              )}

              {enableVerifiedOverride && (
                <div className="shift-handover-override">
                  <div className="shift-handover-override-grid">
                    <div className="shift-field">
                      <label>Tiền thực nhận</label>
                      <input
                        type="number"
                        min={0}
                        disabled={busy}
                        value={verifiedActual}
                        onChange={(e) => handleVerifiedActualChange(Number(e.target.value))}
                      />
                    </div>
                    <div className="shift-field">
                      <label>Để lại két sau</label>
                      <input
                        type="number"
                        min={0}
                        disabled={busy}
                        value={verifiedRetained}
                        onChange={(e) => handleVerifiedRetainedChange(Number(e.target.value))}
                      />
                    </div>
                    <div className="shift-field">
                      <label>Nộp két sắt</label>
                      <input
                        type="number"
                        min={0}
                        disabled={busy}
                        value={verifiedDropped}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setVerifiedDropped(Number.isFinite(v) ? Math.max(0, v) : 0);
                          setFormError(null);
                        }}
                      />
                    </div>
                  </div>
                  <div className="shift-ledger-row" style={{ padding: '4px 0 0', borderTop: '1px solid #e2e8f0' }}>
                    <span className="shift-muted">Chênh lệch sau điều chỉnh</span>
                    <b className={`shift-num ${verifiedDiff < 0 ? 'shift-minus' : verifiedDiff > 0 ? 'shift-plus' : 'shift-primary'}`}>
                      {formatSignedVnd(verifiedDiff)}
                    </b>
                  </div>
                  <div className="shift-field">
                    <label>Lý do điều chỉnh số thực nhận <span className="shift-minus">*</span></label>
                    <textarea
                      rows={2}
                      maxLength={500}
                      disabled={busy}
                      value={resolutionNote}
                      onChange={(e) => { setResolutionNote(e.target.value); setFormError(null); }}
                      placeholder="VD: Kiểm đếm lại két thực tế đủ 1.500.000đ, thu ngân gõ nhầm 1.050.000đ..."
                    />
                  </div>
                </div>
              )}

              {!enableVerifiedOverride && (
                <div className="shift-note">
                  Xác nhận đã kiểm đếm tiền bàn giao và hạch toán vào Sổ quỹ (két quầy khớp tiền để lại, tiền nộp cộng vào Két sắt).
                </div>
              )}
            </>
          ) : (
            <>
              <div className="shift-field">
                <label>Lý do cần đối soát <span className="shift-minus">*</span></label>
                <textarea
                  rows={3}
                  maxLength={500}
                  disabled={busy}
                  value={disputeReason}
                  onChange={(e) => { setDisputeReason(e.target.value); setFormError(null); }}
                  placeholder="Nhập lý do cần tạm giữ để kiểm tra lại / đối soát với thu ngân..."
                />
              </div>
              <div className="shift-note">
                Ca sẽ chuyển sang trạng thái <strong>Cần đối soát</strong> và <strong>chưa ghi Sổ quỹ</strong>; số dư Két quầy &amp; Két sắt được giữ nguyên cho đến khi đối soát xong.
              </div>
            </>
          )}

          {formError && <div className="shift-handover-error">{formError}</div>}
        </div>

        <div className="shift-modal-foot">
          <button type="button" className="po-btn po-btn-secondary" onClick={onClose} disabled={busy}>Hủy</button>
          <button
            type="button"
            className={`po-btn ${decision === 3 ? 'shift-danger-btn' : 'po-btn-primary'}`}
            disabled={busy}
            onClick={() => void handleSubmit()}
          >
            {busy
              ? 'Đang gửi...'
              : decision === 3
                ? 'Đánh dấu cần đối soát'
                : enableVerifiedOverride
                  ? 'Chốt số mới & Duyệt'
                  : 'Xác nhận bàn giao'}
          </button>
        </div>
      </div>
    </div>
  );
};

/* ─── 3. Modal Buộc đóng ca (khi nhân viên quên chốt) ─── */
export const ForceCloseShiftModal: FC<{
  shift: ShiftDetailResponse;
  busy: boolean;
  onClose: () => void;
  onSubmit: (shift: ShiftDetailResponse, req: ForceCloseShiftRequest) => Promise<void>;
  onWarn: (msg: string) => void;
}> = ({ shift, busy, onClose, onSubmit, onWarn }) => {
  const expected = shift.expectedCash ?? shift.openingFloat ?? 0;
  const [actualCash, setActualCash] = useState(expected);
  const [retainedFloat, setRetainedFloat] = useState(Math.min(expected, shift.openingFloat ?? 0));
  const [reason, setReason] = useState('');
  const dropped = Math.max(0, actualCash - retainedFloat);
  const diff = actualCash - expected;

  return (
    <div className="shift-modal-backdrop" onClick={() => !busy && onClose()}>
      <div className="shift-modal shift-modal--sm" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="shift-modal-head">
          <h3>Buộc đóng ca {shift.shiftCode}</h3>
          <button type="button" className="so-list-action-btn so-list-action-btn--icon" onClick={onClose} disabled={busy}>
            <X size={16} />
          </button>
        </div>

        <div className="shift-modal-body">
          {Math.abs(shift.openingDiscrepancy ?? 0) >= 1000 && (
            <div className="shift-note shift-note--danger">
              <b>Cảnh báo lệch đầu ca ({(shift.openingDiscrepancy ?? 0) > 0 ? `+${formatVnd(shift.openingDiscrepancy ?? 0)}` : formatVnd(shift.openingDiscrepancy ?? 0)})</b>
              Ca trước để lại {formatVnd(shift.openingFloatExpected ?? 0)}, nhưng ca này khai báo đầu ca {formatVnd(shift.openingFloat ?? 0)}. Nếu xác nhận duyệt, hệ thống sẽ tạo bút toán điều chỉnh đầu ca (OPEN-ADJ) vào số dư két quầy.
            </div>
          )}

          <div className="shift-ledger">
            <div className="shift-ledger-row"><span className="shift-muted">Lý thuyết trong két</span><b className="shift-num shift-primary">{formatVnd(expected)}</b></div>
            <div className="shift-ledger-row"><span className="shift-muted">Chênh lệch tạm tính</span><b className={`shift-num ${diff < 0 ? 'shift-minus' : 'shift-plus'}`}>{diff > 0 ? `+${formatVnd(diff)}` : formatVnd(diff)}</b></div>
          </div>

          <div className="shift-field">
            <label>Tiền mặt thực tế kiểm đếm (VNĐ)</label>
            <input
              type="number"
              min={0}
              value={actualCash}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (!Number.isSafeInteger(v) || v < 0 || v > 999_999_999_999) return;
                setActualCash(v);
                if (retainedFloat > v) setRetainedFloat(v);
              }}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div className="shift-field">
              <label>Để lại két ca sau</label>
              <input
                type="number"
                min={0}
                max={actualCash}
                value={retainedFloat}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (Number.isSafeInteger(v) && v >= 0 && v <= actualCash) setRetainedFloat(v);
                }}
              />
            </div>
            <div className="shift-field">
              <label>Nộp két sắt</label>
              <input type="text" readOnly value={formatVnd(dropped)} style={{ background: '#f8fafc', fontWeight: 700, color: '#0f766e' }} />
            </div>
          </div>

          <div className="shift-field">
            <label style={{ color: '#991b1b' }}>Lý do buộc đóng ca (*)</label>
            <input type="text" maxLength={470} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="VD: Nhân viên quên bấm chốt ca..." />
          </div>
        </div>

        <div className="shift-modal-foot">
          <button type="button" className="po-btn po-btn-secondary" onClick={onClose} disabled={busy}>Hủy</button>
          <button
            type="button"
            className="po-btn po-btn-primary shift-danger-btn"
            disabled={busy || !reason.trim()}
            onClick={() => {
              if (!reason.trim()) {
                onWarn('Vui lòng nhập lý do buộc đóng ca.');
                return;
              }
              void onSubmit(shift, {
                actualCashCounted: actualCash,
                retainedFloatAmount: retainedFloat,
                droppedToSafeAmount: dropped,
                reason: reason.trim(),
                notes: `Chủ cửa hàng buộc đóng ca: ${reason.trim()}`,
              });
            }}
          >
            {busy ? 'Đang đóng ca...' : 'Xác nhận buộc đóng ca'}
          </button>
        </div>
      </div>
    </div>
  );
};
