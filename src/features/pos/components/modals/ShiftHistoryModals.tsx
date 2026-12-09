import { useState, type FC } from 'react';
import { X } from 'lucide-react';
import type {
  ConfirmHandoverRequest,
  ForceCloseShiftRequest,
  ShiftDetailResponse,
  ShiftParticipantDto,
} from '../../types/posShift.types';

export const formatVnd = (n: number) => `${Math.round(n).toLocaleString('vi-VN')} đ`;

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
  if (s.handoverStatus === 3 || s.handoverStatus === 'DISPUTED') return { label: 'Khiếu nại lệch két', tone: 'disputed' };
  return { label: 'Chờ xác nhận', tone: 'pending' };
}

export const canApproveShift = (s: ShiftDetailResponse) =>
  Boolean(s.closedAtUtc) &&
  (s.handoverStatus === 1 || s.handoverStatus === 'PENDING' || !s.handoverStatus || s.handoverStatus === 3 || s.handoverStatus === 'DISPUTED');

function splitNotes(notes?: string | null) {
  const text = (notes || '').trim();
  if (!text) return { main: '', dispute: '' };
  const parts = text.split(/\|\s*\[KHIẾU NẠI BÀN GIAO\]:\s*/i);
  return { main: parts[0].trim(), dispute: parts.slice(1).join(' | ').trim() };
}

/* ─── 1. Modal Chi tiết phiên ca ─── */
export const ShiftDetailModal: FC<{
  shift: ShiftDetailResponse;
  canApprove?: boolean;
  onClose: () => void;
  onApprove?: (shift: ShiftDetailResponse) => void;
}> = ({ shift, canApprove, onClose, onApprove }) => {
  const status = getShiftStatus(shift);
  const cashiers = dedupeParticipants(shift.participants).map((p) => p.fullName || p.userName || 'Thu ngân');
  const cashSales =
    shift.totalCashSales ?? Math.max(0, shift.expectedCash - shift.openingFloat - shift.totalCashIn + shift.totalCashOut);
  const unclosed = shift.status === 'Open' || shift.status === 1 || shift.actualCashCounted == null;
  const diff = shift.discrepancy ?? 0;
  const { main, dispute } = splitNotes(shift.notes);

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
          {dispute && (
            <div className="shift-note shift-note--danger">
              <b>Khiếu nại bàn giao</b>
              {dispute}
            </div>
          )}
          <div className="shift-note">
            <b>Ghi chú bàn giao / Ghi chú ca</b>
            {main || <span className="shift-muted">Không có ghi chú phát sinh trong ca.</span>}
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
                          <td style={{ whiteSpace: 'nowrap' }}>{formatShiftDate(m.occurredAtUtc)}</td>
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

/* ─── 2. Modal Duyệt bàn giao ca ─── */
export const ShiftHandoverModal: FC<{
  shift: ShiftDetailResponse;
  busy: boolean;
  onClose: () => void;
  onSubmit: (id: string, req: ConfirmHandoverRequest) => Promise<void>;
  onWarn: (msg: string) => void;
}> = ({ shift, busy, onClose, onSubmit, onWarn }) => {
  const [decision, setDecision] = useState<'CONFIRMED' | 'DISPUTED'>('CONFIRMED');
  const [reason, setReason] = useState('');

  return (
    <div className="shift-modal-backdrop" onClick={() => !busy && onClose()}>
      <div className="shift-modal shift-modal--sm" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="shift-modal-head">
          <h3>Duyệt bàn giao ca {shift.shiftCode}</h3>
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
            <div className="shift-ledger-row"><span className="shift-muted">Thực đếm cuối ca</span><b className="shift-num">{formatVnd(shift.actualCashCounted ?? shift.expectedCash)}</b></div>
            <div className="shift-ledger-row"><span className="shift-muted">Để lại két ca sau</span><span className="shift-num">{formatVnd(shift.retainedFloatAmount || 0)}</span></div>
            <div className="shift-ledger-row shift-ledger-row--total"><span>Nộp két sắt (vào Sổ quỹ)</span><span className="shift-num shift-primary">+{formatVnd(shift.droppedToSafeAmount || 0)}</span></div>
          </div>

          <label className={`shift-radio ${decision === 'CONFIRMED' ? 'shift-radio--ok' : ''}`}>
            <input type="radio" checked={decision === 'CONFIRMED'} onChange={() => setDecision('CONFIRMED')} style={{ accentColor: '#0f766e' }} />
            <span><b>Khớp tiền:</b> Xác nhận đã nhận đủ tiền bàn giao và chuyển vào Sổ quỹ.</span>
          </label>
          <label className={`shift-radio ${decision === 'DISPUTED' ? 'shift-radio--bad' : ''}`}>
            <input type="radio" checked={decision === 'DISPUTED'} onChange={() => setDecision('DISPUTED')} style={{ accentColor: '#dc2626' }} />
            <span><b>Khiếu nại:</b> Tiền thực tế trong két không khớp.</span>
          </label>

          {decision === 'DISPUTED' && (
            <div className="shift-field">
              <label style={{ color: '#991b1b' }}>Lý do khiếu nại (*)</label>
              <textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Nhập lý do lệch tiền..." />
            </div>
          )}
        </div>

        <div className="shift-modal-foot">
          <button type="button" className="po-btn po-btn-secondary" onClick={onClose} disabled={busy}>Hủy</button>
          <button
            type="button"
            className={`po-btn po-btn-primary ${decision === 'DISPUTED' ? 'shift-danger-btn' : ''}`}
            disabled={busy}
            onClick={() => {
              if (decision === 'DISPUTED' && !reason.trim()) {
                onWarn('Vui lòng nhập lý do khiếu nại bàn giao lệch tiền.');
                return;
              }
              void onSubmit(shift.id, {
                status: decision === 'CONFIRMED' ? 2 : 3,
                disputeReason: decision === 'DISPUTED' ? reason.trim() : null,
              });
            }}
          >
            {busy ? 'Đang gửi...' : 'Xác nhận'}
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
