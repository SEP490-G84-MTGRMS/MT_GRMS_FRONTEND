import { useState, useEffect, useRef, useCallback } from 'react';
import type { FC, ReactNode } from 'react';
import {
  QrCode,
  Check,
  Copy,
  Download,
  RefreshCw,
  Clock,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useAuthStore } from '../../../../stores/useAuthStore';
import { posOrderApi, extractPosApiError } from '../../api/posOrderApi';
import { normalizeBankCode, resolveBankDisplayName } from '../../../../utils/vietQrHelper';

interface Props {
  isOpen: boolean;
  branchId: string;
  orderCode: string;
  amount: number;
  expiresAtMs?: number;
  onClose: () => void;
  onCancelOrder?: () => Promise<void> | void;
  onConfirmAndPrint: () => Promise<void> | void;
}

/** Modal thanh toán chuyển khoản VietQR động (điền sẵn số tiền + mã đơn hàng, thu ngân đối chiếu xác nhận thủ công). */
export const VietQrModal: FC<Props> = ({
  isOpen,
  branchId,
  orderCode,
  amount,
  expiresAtMs,
  onClose,
  onCancelOrder,
  onConfirmAndPrint,
}) => {
  const { user } = useAuthStore();
  const currentTenantId = user?.tenantId;

  /** Tính số giây còn lại đến mốc hết hạn 5 phút của đơn chờ chuyển khoản VietQR. */
  const getRemainingSeconds = () => {
    if (!expiresAtMs) return 300;
    return Math.max(0, Math.ceil((expiresAtMs - Date.now()) / 1000));
  };

  const [countdown, setCountdown] = useState<number>(() => getRemainingSeconds());
  const [copiedContent, setCopiedContent] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [qrLoadFailed, setQrLoadFailed] = useState(false);
  const [isConfigLoading, setIsConfigLoading] = useState(true);
  const [configError, setConfigError] = useState<string | null>(null);
  const [submittingAction, setSubmittingAction] = useState<'confirm' | 'cancel' | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [qrTemplate, setQrTemplate] = useState<'qr_only' | 'compact2'>('qr_only');

  const [bankCode, setBankCode] = useState('');
  const [bankName, setBankName] = useState('');
  const [bankAccountNumber, setBankAccountNumber] = useState('');
  const [bankAccountName, setBankAccountName] = useState('');
  const [customTenantPrefix, setCustomTenantPrefix] = useState('');

  const onConfirmAndPrintRef = useRef(onConfirmAndPrint);
  const isSubmittingRef = useRef(false);

  useEffect(() => {
    onConfirmAndPrintRef.current = onConfirmAndPrint;
  }, [onConfirmAndPrint]);

  /** Thực thi xác nhận hoặc hủy đơn chờ; giữ nguyên modal và hiện lỗi rõ ràng nếu BE từ chối. */
  const runAction = useCallback(
    async (kind: 'confirm' | 'cancel', action: () => Promise<void> | void, fallbackMsg: string) => {
      if (isSubmittingRef.current) return;
      isSubmittingRef.current = true;
      setSubmittingAction(kind);
      setActionError(null);
      try {
        await action();
      } catch (err) {
        setActionError(extractPosApiError(err, fallbackMsg));
      } finally {
        isSubmittingRef.current = false;
        setSubmittingAction(null);
      }
    },
    []
  );

  // Tải cấu hình tài khoản ngân hàng nhận VietQR động khi mở modal
  useEffect(() => {
    if (!isOpen) {
      setIsConfigLoading(true);
      return;
    }

    isSubmittingRef.current = false;
    setCountdown(getRemainingSeconds());
    setActionError(null);
    setIsConfigLoading(true);
    setConfigError(null);
    setSubmittingAction(null);
    setQrLoadFailed(false);
    setBankCode('');
    setBankName('');
    setBankAccountNumber('');
    setBankAccountName('');
    setCustomTenantPrefix('');
    let cancelled = false;

    if (!currentTenantId || !branchId || !orderCode) {
      setConfigError('Không xác định được cửa hàng, chi nhánh hoặc mã đơn hàng nhận tiền.');
      setIsConfigLoading(false);
      return;
    }

    posOrderApi
      .getPublicQrConfig({ tenantId: currentTenantId, branchId, orderCode })
      .then((data) => {
        if (cancelled) return;
        if (!data?.paymentAccountId || !data.bankCode || !data.bankAccountNumber || data.isActive === false) {
          setConfigError('Chi nhánh chưa có tài khoản nhận chuyển khoản đang hoạt động. Vui lòng liên hệ chủ cửa hàng.');
          return;
        }
        setBankCode(data.bankCode);
        if (data.bankName) setBankName(data.bankName);
        setBankAccountNumber(data.bankAccountNumber);
        if (data.bankAccountName) setBankAccountName(data.bankAccountName);
        if (data.tenantPrefix) setCustomTenantPrefix(data.tenantPrefix);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setConfigError(
          extractPosApiError(
            error,
            'Không thể tải tài khoản nhận tiền của chi nhánh. Không tạo mã QR để tránh chuyển nhầm tiền.'
          )
        );
      })
      .finally(() => {
        if (!cancelled) setIsConfigLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, currentTenantId, branchId, orderCode, expiresAtMs]);

  // Bộ đếm ngược đồng bộ theo mốc hết hạn thực tế 5 phút của đơn chờ VietQR
  useEffect(() => {
    if (!isOpen) return;
    if (expiresAtMs) {
      const syncRemaining = () => setCountdown(getRemainingSeconds());
      syncRemaining();
      const interval = window.setInterval(syncRemaining, 1000);
      return () => window.clearInterval(interval);
    }
    const interval = window.setInterval(() => {
      setCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isOpen, expiresAtMs]);

  const cleanCode = orderCode.replace(/^HD/i, '');
  const transferContent = `${customTenantPrefix}HD${cleanCode}`;
  const normalizedBankCode = normalizeBankCode(bankCode);
  const qrUrl =
    normalizedBankCode && bankAccountNumber
      ? `https://img.vietqr.io/image/${normalizedBankCode}-${bankAccountNumber}-${qrTemplate}.png?amount=${amount}&addInfo=${encodeURIComponent(
          transferContent
        )}&accountName=${encodeURIComponent(bankAccountName)}`
      : '';

  useEffect(() => {
    setQrLoadFailed(false);
  }, [qrUrl]);

  if (!isOpen) return null;

  if (configError) {
    return (
      <div
        className="pos-modal-overlay"
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.target === e.currentTarget && onClose()}
      >
        <div className="pos-modal-dialog pos-vietqr-error-dialog">
          <ShieldCheck size={38} className="pos-vietqr-error-icon" />
          <h3 className="pos-vietqr-error-title">Chưa thể nhận VietQR</h3>
          <p className="pos-vietqr-error-desc">{configError}</p>
          <button type="button" onClick={onClose} className="pos-vietqr-error-btn">
            Đóng
          </button>
        </div>
      </div>
    );
  }

  const minutes = Math.floor(countdown / 60);
  const seconds = countdown % 60;
  const timerText = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;

  const handleCopyContent = () => {
    navigator.clipboard?.writeText(transferContent);
    setCopiedContent(true);
    window.setTimeout(() => setCopiedContent(false), 2000);
  };

  let modalBodyContent: ReactNode;
  if (isConfigLoading) {
    modalBodyContent = (
      <div className="pos-vietqr-loading">
        <RefreshCw size={24} className="animate-spin pos-vietqr-spinner" />
        Đang tải tài khoản nhận tiền của chi nhánh...
      </div>
    );
  } else {
    modalBodyContent = (
      <div className="pos-vietqr-card">
        <div className="pos-vietqr-info-row">
          <div className="pos-vietqr-info-label">Tài khoản nhận tiền:</div>
          <div className="pos-vietqr-info-value-wrap">
            <div className="pos-vietqr-account-box">
              {resolveBankDisplayName(bankCode, bankName)} - {bankAccountNumber} - {bankAccountName}
            </div>
          </div>
        </div>

        <div className="pos-vietqr-info-row">
          <div className="pos-vietqr-info-label">Số tiền thanh toán:</div>
          <div className="pos-vietqr-amount-cell">
            <span className="pos-vietqr-amount-value">{amount.toLocaleString('vi-VN')} đ</span>
          </div>
        </div>

        <div className="pos-vietqr-info-row">
          <div className="pos-vietqr-info-label">Nội dung chuyển khoản:</div>
          <div className="pos-vietqr-content-cell">
            <span className="pos-vietqr-content-code">{transferContent}</span>
            <button
              type="button"
              onClick={handleCopyContent}
              className={`pos-vietqr-copy-btn ${copiedContent ? 'is-copied' : ''}`}
            >
              {copiedContent ? <Check size={11} /> : <Copy size={11} />}
              <span>{copiedContent ? 'Đã copy' : 'Copy'}</span>
            </button>
          </div>
        </div>

        <div className="pos-vietqr-qr-section">
          <div className="pos-vietqr-qr-top">
            <div className="pos-vietqr-qr-bank-line">
              {bankAccountName} &bull; {resolveBankDisplayName(bankCode, bankName)} - {bankAccountNumber}
            </div>
            <div className="pos-vietqr-template-switch">
              <button
                type="button"
                onClick={() => setQrTemplate('qr_only')}
                className={`pos-vietqr-template-btn ${qrTemplate === 'qr_only' ? 'is-active' : ''}`}
              >
                Mã QR to
              </button>
              <button
                type="button"
                onClick={() => setQrTemplate('compact2')}
                className={`pos-vietqr-template-btn ${qrTemplate === 'compact2' ? 'is-active' : ''}`}
              >
                Thẻ đầy đủ
              </button>
            </div>
          </div>

          <div className="pos-vietqr-image-frame">
            {qrUrl && !qrLoadFailed ? (
              <img
                src={qrUrl}
                alt={`VietQR Napas 247 - ${amount} VND`}
                className="pos-vietqr-image"
                onError={() => setQrLoadFailed(true)}
              />
            ) : (
              <div className="pos-vietqr-image-fallback">
                <QrCode size={28} />
                <span>Không tải được ảnh VietQR. Khách có thể nhập số tài khoản &amp; nội dung ở trên.</span>
                {qrUrl && (
                  <button
                    type="button"
                    onClick={() => setQrLoadFailed(false)}
                    className="pos-vietqr-mini-btn"
                  >
                    <RefreshCw size={11} /> Thử tải lại mã QR
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="pos-vietqr-big-amount">{amount.toLocaleString('vi-VN')} đ</div>

          {countdown === 0 ? (
            <div className="pos-vietqr-expired-notice">
              Đã hết thời gian chờ 5 phút. Bấm &quot;Đã nhận tiền &amp; In bill&quot; nếu khách vừa chuyển hoặc &quot;Hủy đơn chờ&quot;.
            </div>
          ) : (
            <div className="pos-vietqr-wait-row">
              <span className="pos-vietqr-wait-status">
                <QrCode size={12} color="#64748b" />
                <span>Đang đợi khách quét mã VietQR động...</span>
              </span>
              <button
                type="button"
                onClick={() => window.open(qrUrl, '_blank')}
                disabled={!qrUrl}
                className="pos-vietqr-mini-btn"
              >
                <Download size={11} /> Tải ảnh
              </button>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(qrUrl);
                  setCopiedLink(true);
                  window.setTimeout(() => setCopiedLink(false), 2000);
                }}
                disabled={!qrUrl}
                className={`pos-vietqr-mini-btn ${copiedLink ? 'is-copied' : ''}`}
              >
                {copiedLink ? <Check size={11} /> : <Copy size={11} />}{' '}
                {copiedLink ? 'Đã copy link' : 'Copy link'}
              </button>
            </div>
          )}
        </div>

        <div className="pos-vietqr-note-bar">
          {actionError && <div className="pos-vietqr-check-notice is-error">{actionError}</div>}
          Kiểm tra tiền đã vào tài khoản ngân hàng trước khi bấm &quot;Đã nhận tiền &amp; In bill&quot;.
        </div>
      </div>
    );
  }

  return (
    <div className="pos-modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="pos-modal-dialog pos-vietqr-dialog">
        <div className="pos-vietqr-header">
          <div className="pos-vietqr-header-left">
            <QrCode size={17} color="#0f766e" />
            <span className="pos-vietqr-title">Thanh toán chuyển khoản VietQR động</span>
          </div>
          <div className="pos-vietqr-header-right">
            <div className={`pos-vietqr-timer ${countdown === 0 ? 'is-expired' : ''}`}>
              <Clock size={13} color={countdown === 0 ? '#dc2626' : '#64748b'} />
              <span>{timerText}</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng"
              title="Đóng tạm thời (giữ đơn chờ chuyển khoản)"
              className="pos-vietqr-icon-btn"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="pos-vietqr-body">{modalBodyContent}</div>

        {!isConfigLoading && (
          <div className="pos-vietqr-footer">
            {onCancelOrder && (
              <button
                type="button"
                disabled={submittingAction !== null}
                onClick={() => {
                  void runAction(
                    'cancel',
                    () => onCancelOrder(),
                    'Không thể hủy đơn chờ thanh toán. Vui lòng thử lại.'
                  );
                }}
                className="pos-vietqr-btn-danger"
                title="Hủy đơn chờ chuyển khoản và hoàn tồn kho"
              >
                {submittingAction === 'cancel' ? 'Đang hủy...' : 'Hủy đơn chờ'}
              </button>
            )}
            <button
              type="button"
              disabled={submittingAction !== null}
              onClick={onClose}
              className="pos-vietqr-btn-secondary"
              title="Đóng tạm thời để bán đơn khác (giữ nguyên đơn chờ chuyển khoản)"
            >
              Đóng
            </button>
            <button
              type="button"
              disabled={submittingAction !== null}
              onClick={() => {
                void runAction(
                  'confirm',
                  () => onConfirmAndPrintRef.current(),
                  'Không thể xác nhận thanh toán đơn hàng. Vui lòng thử lại.'
                );
              }}
              className="pos-vietqr-btn-primary"
            >
              <Check size={14} />
              <span>{submittingAction === 'confirm' ? 'Đang xác nhận...' : 'Đã nhận tiền & In bill'}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
