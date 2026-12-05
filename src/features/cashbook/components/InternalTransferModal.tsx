import { useState, useEffect, useMemo } from 'react';
import type { FC, FormEvent } from 'react';
import { X, ArrowLeftRight, ArrowRight, AlertTriangle, PlusCircle } from 'lucide-react';
import type { CashAccount, DrawerTransferContext, DrawerTransferResult } from '../types/cashbook.types';
import { cashbookService } from '../services/cashbookService';
import { useCashbookSubmissionKey } from '../hooks/useCashbookSubmissionKey';
import { extractCashbookErrorMessage } from '../utils/cashbookFormatters';
import './receipt-voucher.css';

interface InternalTransferModalProps {
  isOpen: boolean;
  onClose: () => void;
  accounts: CashAccount[];
  branches: { id: string; name: string }[];
  defaultBranchId?: string;
  onSuccess: (result: DrawerTransferResult) => void;
  onQuickDepositSafe?: (safeAccount: CashAccount) => void;
}

/**
 * Modal Chuyển tiền giữa hai két trong cùng chi nhánh (SAFE <-> TILL):
 * - Gọi GET /cashbook/drawer-transfers/context để lấy chế độ do Backend quyết định:
 *   + SETUP: cho phép 2 chiều SAFE <-> TILL khi không có ca mở / đang chốt / chờ bàn giao.
 *   + TILL_TOP_UP: chỉ cho phép 1 chiều SAFE -> TILL khi có ca nhân viên đang mở, gắn ShiftId.
 *   + BLOCKED: hiển thị lý do chặn (ca chủ cửa hàng hoặc còn ca chờ bàn giao).
 */
export const InternalTransferModal: FC<InternalTransferModalProps> = ({
  isOpen,
  onClose,
  accounts,
  branches,
  defaultBranchId,
  onSuccess,
  onQuickDepositSafe,
}) => {
  const initialBranch = useMemo(() => {
    if (defaultBranchId && defaultBranchId !== 'ALL') return defaultBranchId;
    if (branches.length > 0) return branches[0].id;
    const cashAcc = accounts.find((a) => a.branchId && a.branchId !== 'ALL');
    return cashAcc?.branchId || '';
  }, [defaultBranchId, branches, accounts]);

  const [selectedBranchId, setSelectedBranchId] = useState(initialBranch);
  const [context, setContext] = useState<DrawerTransferContext | null>(null);
  const [loadingContext, setLoadingContext] = useState(false);
  const [direction, setDirection] = useState<'SAFE_TO_TILL' | 'TILL_TO_SAFE'>('SAFE_TO_TILL');
  const [amountInput, setAmountInput] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const getSubmissionKey = useCashbookSubmissionKey(isOpen);

  useEffect(() => {
    if (!isOpen) return;
    setSelectedBranchId(initialBranch);
    setAmountInput('');
    setNote('');
    setErrorMsg('');
  }, [isOpen, initialBranch]);

  useEffect(() => {
    if (!isOpen || !selectedBranchId) return;
    let active = true;
    setLoadingContext(true);
    setErrorMsg('');

    cashbookService
      .getDrawerTransferContext(selectedBranchId)
      .then((ctx) => {
        if (!active) return;
        setContext(ctx);
        // Ở chế độ Bù két trong ca (TILL_TOP_UP), bắt buộc khóa chiều SAFE -> TILL
        if (ctx.mode === 'TILL_TOP_UP' || !ctx.allowReverseDirection) {
          setDirection('SAFE_TO_TILL');
        }
      })
      .catch((err: unknown) => {
        if (!active) return;
        setContext(null);
        setErrorMsg(
          extractCashbookErrorMessage(err, 'Không tải được trạng thái hai két của chi nhánh.')
        );
      })
      .finally(() => {
        if (active) setLoadingContext(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen, selectedBranchId]);

  if (!isOpen) return null;

  const safeAcc = context?.safeAccount ?? null;
  const tillAcc = context?.tillAccount ?? null;
  const fromAcc = direction === 'SAFE_TO_TILL' ? safeAcc : tillAcc;
  const toAcc = direction === 'SAFE_TO_TILL' ? tillAcc : safeAcc;
  const parsedAmount = Number(amountInput.replace(/[^\d]/g, '')) || 0;

  const showQuickDepositSafe =
    Boolean(safeAcc) &&
    context?.mode === 'SETUP' &&
    direction === 'SAFE_TO_TILL' &&
    (safeAcc?.currentBalance ?? 0) === 0 &&
    Boolean(onQuickDepositSafe);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!context || !context.canTransfer || !fromAcc || !toAcc) return;
    setErrorMsg('');

    if (parsedAmount <= 0) {
      setErrorMsg('Số tiền chuyển phải lớn hơn 0.');
      return;
    }

    const purpose = context.mode === 'TILL_TOP_UP' ? 'TILL_TOP_UP' : 'SETUP';
    const dto = {
      branchId: selectedBranchId,
      fromAccountId: fromAcc.id,
      toAccountId: toAcc.id,
      amount: parsedAmount,
      purpose: purpose as 'SETUP' | 'TILL_TOP_UP',
      shiftId: purpose === 'TILL_TOP_UP' ? context.activeShiftId ?? undefined : undefined,
      note:
        note.trim() ||
        (purpose === 'TILL_TOP_UP'
          ? 'Chủ cửa hàng bù tiền lẻ vào két quầy trong ca'
          : 'Chuyển tiền thiết lập số dư giữa hai két'),
    };

    setSubmitting(true);
    try {
      const result = await cashbookService.transferBetweenDrawers(dto, getSubmissionKey(dto));
      onSuccess(result);
      onClose();
    } catch (err: unknown) {
      setErrorMsg(extractCashbookErrorMessage(err, 'Không thể chuyển tiền giữa hai két.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="kv-modal-backdrop" role="dialog" aria-modal="true">
      <div className="kv-modal-dialog kv-modal-dialog--sm">
        <div className="kv-modal-header">
          <h2 className="kv-modal-title">Chuyển tiền giữa hai két</h2>
          <button
            type="button"
            className="kv-modal-close"
            onClick={onClose}
            aria-label="Đóng hộp thoại"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="kv-modal-body">
            {branches.length > 0 && (
              <div className="kv-field">
                <label className="kv-label" htmlFor="kv-transfer-branch">
                  Chi nhánh thực hiện
                </label>
                <select
                  id="kv-transfer-branch"
                  className="kv-select"
                  value={selectedBranchId}
                  onChange={(e) => setSelectedBranchId(e.target.value)}
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {loadingContext && (
              <div className="kv-alert kv-alert--info">Đang kiểm tra trạng thái ca và 2 két...</div>
            )}

            {errorMsg && (
              <div className="kv-alert kv-alert--error" role="alert">
                {errorMsg}
              </div>
            )}

            {!loadingContext && context && (
              <>
                <div
                  className={`kv-alert ${
                    context.canTransfer ? 'kv-alert--info' : 'kv-alert--warning'
                  }`}
                >
                  {!context.canTransfer && (
                    <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
                  )}
                  <div>
                    <div style={{ fontWeight: 700, marginBottom: 2 }}>
                      {context.mode === 'SETUP'
                        ? 'Chế độ: Thiết lập két trước ca (2 chiều)'
                        : context.mode === 'TILL_TOP_UP'
                        ? `Chế độ: Bù két giữa ca (${context.activeShiftCode || 'Ca nhân viên'})`
                        : 'Không thể chuyển tiền giữa hai két lúc này'}
                    </div>
                    <div>{context.statusMessage}</div>
                  </div>
                </div>

                {safeAcc && tillAcc && (
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '1fr auto 1fr',
                      gap: 10,
                      alignItems: 'center',
                      padding: 12,
                      borderRadius: 10,
                      background: '#f8fafc',
                      border: '1px solid #e2e8f0',
                    }}
                  >
                    <div>
                      <div style={{ fontSize: 12, color: '#64748b' }}>Nguồn tiền</div>
                      <div style={{ fontWeight: 700, color: '#0f172a' }}>{fromAcc?.accountName}</div>
                      <div style={{ fontSize: 13, color: '#0f766e', fontWeight: 600 }}>
                        {(fromAcc?.currentBalance ?? 0).toLocaleString('vi-VN')} đ
                      </div>
                    </div>

                    <button
                      type="button"
                      className="kv-btn kv-btn--secondary"
                      disabled={!context.allowReverseDirection || !context.canTransfer}
                      title={
                        context.allowReverseDirection
                          ? 'Đảo chiều chuyển'
                          : 'Bù két giữa ca chỉ cho phép Két sắt -> Két quầy'
                      }
                      onClick={() =>
                        setDirection((prev) =>
                          prev === 'SAFE_TO_TILL' ? 'TILL_TO_SAFE' : 'SAFE_TO_TILL'
                        )
                      }
                    >
                      {context.allowReverseDirection ? (
                        <ArrowLeftRight size={16} />
                      ) : (
                        <ArrowRight size={16} />
                      )}
                    </button>

                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: 12, color: '#64748b' }}>Đích nhận</div>
                      <div style={{ fontWeight: 700, color: '#0f172a' }}>{toAcc?.accountName}</div>
                      <div style={{ fontSize: 13, color: '#0f766e', fontWeight: 600 }}>
                        {(toAcc?.currentBalance ?? 0).toLocaleString('vi-VN')} đ
                      </div>
                    </div>
                  </div>
                )}

                {showQuickDepositSafe && safeAcc && (
                  <div className="kv-alert kv-alert--warning">
                    <div style={{ flex: 1 }}>
                      Két sắt chi nhánh đang có số dư 0 đ. Hãy nạp vốn vào Két sắt trước khi chuyển
                      tiền lẻ sang Két quầy.
                    </div>
                    <button
                      type="button"
                      className="kv-btn kv-btn--primary"
                      style={{ padding: '6px 12px', fontSize: 13, whiteSpace: 'nowrap' }}
                      onClick={() => {
                        onClose();
                        onQuickDepositSafe?.(safeAcc);
                      }}
                    >
                      <PlusCircle size={15} />
                      <span>Nạp vốn vào Két sắt</span>
                    </button>
                  </div>
                )}

                {context.canTransfer && (
                  <>
                    <div className="kv-field">
                      <label className="kv-label" htmlFor="kv-transfer-amount">
                        <span>
                          Số tiền chuyển (VNĐ) <span className="kv-required">*</span>
                        </span>
                      </label>
                      <input
                        id="kv-transfer-amount"
                        type="text"
                        inputMode="numeric"
                        className="kv-input kv-input--amount"
                        placeholder="0"
                        value={amountInput}
                        onChange={(e) => {
                          const digits = e.target.value.replace(/[^\d]/g, '');
                          setAmountInput(digits ? Number(digits).toLocaleString('en-US') : '');
                        }}
                      />
                    </div>

                    <div className="kv-field">
                      <label className="kv-label" htmlFor="kv-transfer-note">
                        Ghi chú chuyển quỹ
                      </label>
                      <input
                        id="kv-transfer-note"
                        type="text"
                        className="kv-input"
                        placeholder={
                          context.mode === 'TILL_TOP_UP'
                            ? 'VD: Bù tiền lẻ 10k/20k cho ca chiều'
                            : 'VD: Setup tiền lẻ đầu ngày'
                        }
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                      />
                    </div>
                  </>
                )}
              </>
            )}
          </div>

          <div className="kv-modal-footer">
            <button type="button" className="kv-btn kv-btn--secondary" onClick={onClose}>
              Đóng
            </button>
            <button
              type="submit"
              className="kv-btn kv-btn--primary"
              disabled={!context?.canTransfer || submitting || loadingContext}
            >
              {submitting ? 'Đang chuyển...' : 'Xác nhận chuyển quỹ'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
