import { useState, useEffect, useRef, useCallback } from 'react';
import type { FC, ReactNode } from 'react';
import {
  QrCode,
  Check,
  Copy,
  Download,
  RefreshCw,
  CheckCircle2,
  Clock,
  ShieldCheck,
  AlertTriangle,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useAuthStore } from '../../../../stores/useAuthStore';
import { posOrderApi, extractPosApiError, type CheckOrderPaymentStatusDto } from '../../api/posOrderApi';
import {
  announcePaymentReceived,
  isPaymentVoiceEnabled,
  normalizeOrderCodeForVoice,
  setPaymentVoiceEnabled,
  subscribePaymentVoiceSetting,
  unlockPaymentAudio,
} from '../../lib/paymentVoiceAlert';
import { resolveBankDisplayName } from '../../../../utils/vietQrHelper';

/** Sự kiện nhận tiền chuyển khoản realtime từ kết nối SignalR chung của màn POS. */
export interface VietQrRealtimePaymentEvent {
  orderCode: string;
  isFullPayment: boolean;
  amountIn?: number;
  totalPaid?: number;
  expectedBankAmount?: number;
  remaining?: number;
  overpaidAmount?: number;
  receivedAtMs: number;
}

interface Props {
  isOpen: boolean;
  branchId: string;
  orderCode: string;
  amount: number;
  expiresAtMs?: number;
  /** Sự kiện PaymentReceived từ SignalR chung để chốt thanh toán tức thì không phải đợi polling. */
  realtimePaymentEvent?: VietQrRealtimePaymentEvent | null;
  onClose: () => void;
  onCancelOrder?: () => Promise<void> | void;
  onConfirmAndPrint: () => Promise<void> | void;
  /** Khi khách chuyển khoản thiếu -> thu phần còn thiếu bằng tiền mặt tại quầy và hoàn tất đơn. */
  onSettleRemainingByCash?: () => Promise<void> | void;
  /** Khi khách chuyển khoản thừa -> ghi nhận lấy tiền mặt trong két thối lại phần dư và in bill. */
  onRefundOverpaymentAndPrint?: () => Promise<void> | void;
}

/** Modal thanh toán chuyển khoản VietQR động (hỗ trợ xác nhận thủ công MANUAL và SePay tự động qua SignalR + polling dự phòng). */
export const VietQrModal: FC<Props> = ({
  isOpen,
  branchId,
  orderCode,
  amount,
  expiresAtMs,
  realtimePaymentEvent,
  onClose,
  onCancelOrder,
  onConfirmAndPrint,
  onSettleRemainingByCash,
  onRefundOverpaymentAndPrint,
}) => {
  const { user } = useAuthStore();
  const currentTenantId = user?.tenantId;

  const getRemainingSeconds = () => {
    if (!expiresAtMs) return 300;
    return Math.max(0, Math.ceil((expiresAtMs - Date.now()) / 1000));
  };

  const [countdown, setCountdown] = useState<number>(() => getRemainingSeconds());
  const [isChecking, setIsChecking] = useState(false);
  const [isSuccessPaid, setIsSuccessPaid] = useState(false);
  const [copiedContent, setCopiedContent] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [qrLoadFailed, setQrLoadFailed] = useState(false);
  const [isConfigLoading, setIsConfigLoading] = useState(true);
  const [configError, setConfigError] = useState<string | null>(null);
  const [partialPayment, setPartialPayment] = useState<{
    paidAmount: number;
    remainingAmount: number;
  } | null>(null);
  const [overpaidInfo, setOverpaidInfo] = useState<{
    expectedAmount: number;
    totalPaid: number;
    overpaidAmount: number;
  } | null>(null);
  const [submittingAction, setSubmittingAction] = useState<'confirm' | 'refund' | 'cancel' | null>(null);
  const [overpaidError, setOverpaidError] = useState<string | null>(null);
  const [checkNotice, setCheckNotice] = useState<{ tone: 'info' | 'error'; text: string } | null>(null);
  const [qrTemplate, setQrTemplate] = useState<'qr_only' | 'compact2'>('qr_only');
  const [isVoiceEnabled, setIsVoiceEnabled] = useState<boolean>(() => isPaymentVoiceEnabled());

  // Cấu hình ngân hàng công khai của chi nhánh / đơn hàng (Zero-Plaintext: không chứa API Key)
  const [bankCode, setBankCode] = useState('');
  const [bankName, setBankName] = useState('');
  const [bankAccountNumber, setBankAccountNumber] = useState('');
  const [bankAccountName, setBankAccountName] = useState('');
  const [customTenantPrefix, setCustomTenantPrefix] = useState('');
  const [verificationMode, setVerificationMode] = useState<'SEPAY_AUTO' | 'MANUAL'>('MANUAL');

  const onConfirmAndPrintRef = useRef(onConfirmAndPrint);
  const hasTriggeredConfirmRef = useRef(false);
  const confirmTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    onConfirmAndPrintRef.current = onConfirmAndPrint;
  }, [onConfirmAndPrint]);

  useEffect(() => {
    return () => {
      if (confirmTimeoutRef.current !== null) {
        window.clearTimeout(confirmTimeoutRef.current);
        confirmTimeoutRef.current = null;
      }
    };
  }, []);

  useEffect(() => subscribePaymentVoiceSetting(setIsVoiceEnabled), []);

  /** Thực thi xác nhận / thối tiền thừa / hủy đơn; giữ nguyên modal và hiện lỗi rõ ràng nếu BE từ chối. */
  const runAction = useCallback(
    async (
      kind: 'confirm' | 'refund' | 'cancel',
      action: () => Promise<void> | void,
      fallbackMsg: string,
      options?: { inOverpaidBox?: boolean; alreadyLocked?: boolean }
    ) => {
      if (!options?.alreadyLocked) {
        if (hasTriggeredConfirmRef.current) return;
        hasTriggeredConfirmRef.current = true;
      }
      setSubmittingAction(kind);
      setCheckNotice(null);
      setOverpaidError(null);
      try {
        await action();
      } catch (err) {
        hasTriggeredConfirmRef.current = false;
        const msg = extractPosApiError(err, fallbackMsg);
        if (options?.inOverpaidBox) {
          setOverpaidError(msg);
        } else {
          setIsSuccessPaid(false);
          setCheckNotice({ tone: 'error', text: msg });
        }
      } finally {
        setSubmittingAction(null);
      }
    },
    []
  );

  /** Lên lịch tự động chốt đơn và mở hóa đơn in sau 1 giây khi SePay xác nhận đã chuyển đủ tiền. */
  const scheduleConfirmAndPrint = useCallback(() => {
    if (hasTriggeredConfirmRef.current) return;
    hasTriggeredConfirmRef.current = true;
    setIsSuccessPaid(true);
    if (confirmTimeoutRef.current !== null) {
      window.clearTimeout(confirmTimeoutRef.current);
    }
    confirmTimeoutRef.current = window.setTimeout(() => {
      confirmTimeoutRef.current = null;
      void runAction(
        'confirm',
        () => onConfirmAndPrintRef.current(),
        'Không thể xác nhận thanh toán đơn hàng. Vui lòng thử bấm lại nút xác nhận.',
        { alreadyLocked: true }
      );
    }, 1000);
  }, [runAction]);

  /**
   * Áp dụng kết quả đối soát trạng thái thanh toán (dùng chung cho SignalR realtime, polling và bấm nút kiểm tra).
   * Trả về true nếu đã có ghi nhận thanh toán (đủ, thừa hoặc một phần).
   */
  const applyPaymentStatus = useCallback(
    (
      statusData: Pick<
        CheckOrderPaymentStatusDto,
        'isPaid' | 'paymentStatus' | 'expectedBankAmount' | 'depositAmount' | 'remainingAmount' | 'overpaidAmount' | 'overpaidRefunded'
      >,
      explicitAmountIn?: number
    ): boolean => {
      if (statusData.isPaid) {
        const expected = statusData.expectedBankAmount || amount;
        const overpaid = Math.max(0, Number(statusData.overpaidAmount ?? 0));
        announcePaymentReceived({
          orderCode,
          amountReceived: explicitAmountIn,
          totalPaid: expected + overpaid,
          remainingAmount: 0,
          isFullPayment: true,
        });
        if (overpaid > 0 && !statusData.overpaidRefunded) {
          setOverpaidInfo({
            expectedAmount: expected,
            totalPaid: expected + overpaid,
            overpaidAmount: overpaid,
          });
          setIsSuccessPaid(true);
        } else {
          scheduleConfirmAndPrint();
        }
        return true;
      }

      if (statusData.paymentStatus === 'PARTIALLY_PAID' || (statusData.depositAmount ?? 0) > 0) {
        const paidSoFar = statusData.depositAmount || 0;
        const remainingAmt = statusData.remainingAmount || 0;
        announcePaymentReceived({
          orderCode,
          amountReceived: explicitAmountIn,
          totalPaid: paidSoFar,
          remainingAmount: remainingAmt,
          isFullPayment: false,
        });
        setPartialPayment({
          paidAmount: paidSoFar,
          remainingAmount: remainingAmt,
        });
        return true;
      }

      return false;
    },
    [amount, orderCode, scheduleConfirmAndPrint]
  );

  // Tải cấu hình tài khoản ngân hàng nhận VietQR khi mở modal
  useEffect(() => {
    if (!isOpen) {
      setIsConfigLoading(true);
      setVerificationMode('MANUAL');
      return;
    }

    unlockPaymentAudio();
    hasTriggeredConfirmRef.current = false;
    if (confirmTimeoutRef.current !== null) {
      window.clearTimeout(confirmTimeoutRef.current);
      confirmTimeoutRef.current = null;
    }
    setCountdown(expiresAtMs ? Math.max(0, Math.ceil((expiresAtMs - Date.now()) / 1000)) : 300);
    setIsSuccessPaid(false);
    setIsChecking(false);
    setCheckNotice(null);
    setIsConfigLoading(true);
    setConfigError(null);
    setPartialPayment(null);
    setOverpaidInfo(null);
    setSubmittingAction(null);
    setOverpaidError(null);
    setQrLoadFailed(false);
    setBankCode('');
    setBankName('');
    setBankAccountNumber('');
    setBankAccountName('');
    setCustomTenantPrefix('');
    setVerificationMode('MANUAL');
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

        if (data.verificationMode === 'MANUAL' || data.isSepayEnabled === false) {
          setVerificationMode('MANUAL');
        } else {
          setVerificationMode('SEPAY_AUTO');
        }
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

  const isManualMode = verificationMode === 'MANUAL';

  // Phản hồi tức thì (<1s) khi SignalR chung của POS nhận được sự kiện PaymentReceived cho đơn này
  useEffect(() => {
    if (!isOpen || isSuccessPaid || !orderCode || !realtimePaymentEvent) return;
    if (normalizeOrderCodeForVoice(realtimePaymentEvent.orderCode) !== normalizeOrderCodeForVoice(orderCode)) {
      return;
    }

    applyPaymentStatus(
      {
        isPaid: realtimePaymentEvent.isFullPayment,
        paymentStatus: realtimePaymentEvent.isFullPayment ? 'PAID' : 'PARTIALLY_PAID',
        expectedBankAmount: realtimePaymentEvent.expectedBankAmount || amount,
        depositAmount: realtimePaymentEvent.totalPaid ?? realtimePaymentEvent.amountIn ?? 0,
        remainingAmount: realtimePaymentEvent.remaining ?? 0,
        overpaidAmount: realtimePaymentEvent.overpaidAmount ?? 0,
        overpaidRefunded: false,
      },
      realtimePaymentEvent.amountIn
    );
  }, [isOpen, isSuccessPaid, orderCode, realtimePaymentEvent, amount, applyPaymentStatus]);

  // Kiểm tra ngay 1 lần khi mở modal và duy trì polling dự phòng mỗi 2.5 giây ở chế độ SePay tự động
  useEffect(() => {
    if (!isOpen || isSuccessPaid || !orderCode || isConfigLoading || configError || isManualMode) return;
    let cancelled = false;

    const pollOnce = async () => {
      try {
        const statusData = await posOrderApi.checkOrderPaymentStatus(orderCode);
        if (cancelled || !statusData) return;
        applyPaymentStatus(statusData);
      } catch {
        // Bỏ qua lỗi mạng tạm thời trong khi chờ khách quét QR
      }
    };

    void pollOnce();
    const pollTimer = window.setInterval(() => {
      void pollOnce();
    }, 2500);

    return () => {
      cancelled = true;
      window.clearInterval(pollTimer);
    };
  }, [isOpen, isSuccessPaid, orderCode, isConfigLoading, configError, isManualMode, applyPaymentStatus]);

  // Bộ đếm ngược đồng bộ theo mốc hết hạn thực tế 5 phút của đơn chờ VietQR
  useEffect(() => {
    if (!isOpen || isSuccessPaid) return;
    if (expiresAtMs) {
      const syncRemaining = () => {
        setCountdown(Math.max(0, Math.ceil((expiresAtMs - Date.now()) / 1000)));
      };
      syncRemaining();
      const interval = window.setInterval(syncRemaining, 1000);
      return () => window.clearInterval(interval);
    }
    const interval = window.setInterval(() => {
      setCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isOpen, isSuccessPaid, expiresAtMs]);

  const cleanCode = orderCode.replace(/^HD/i, '');
  const transferContent = `${customTenantPrefix}HD${cleanCode}`;
  const currentPayAmount =
    partialPayment && partialPayment.remainingAmount > 0 ? partialPayment.remainingAmount : amount;

  // Chuẩn hóa mã VietinBank (CTG -> ICB) theo chuẩn Napas 247 VietQR
  const normalizedBankCode = bankCode.trim().toUpperCase() === 'CTG' ? 'ICB' : bankCode.trim();
  const qrUrl =
    normalizedBankCode && bankAccountNumber
      ? `https://img.vietqr.io/image/${normalizedBankCode}-${bankAccountNumber}-${qrTemplate}.png?amount=${currentPayAmount}&addInfo=${encodeURIComponent(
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

  /** Đối soát trạng thái thanh toán tức thì khi thu ngân bấm "Kiểm tra tiền về". */
  const handleCheckPayment = async () => {
    unlockPaymentAudio();
    setIsChecking(true);
    setCheckNotice(null);
    try {
      const statusData = await posOrderApi.checkOrderPaymentStatus(orderCode);
      if (statusData && applyPaymentStatus(statusData)) {
        return;
      }
      setCheckNotice({
        tone: 'info',
        text: 'Chưa ghi nhận tiền tự động từ SePay — nếu khách đã chuyển, hãy kiểm tra app ngân hàng và bấm "Đã nhận tiền & In bill".',
      });
    } catch {
      setCheckNotice({
        tone: 'error',
        text: 'Không kết nối được máy chủ đối soát — vui lòng kiểm tra app ngân hàng và bấm xác nhận thủ công.',
      });
    } finally {
      setIsChecking(false);
    }
  };

  /** Sao chép nội dung chuyển khoản chuẩn vào clipboard. */
  const handleCopyContent = () => {
    navigator.clipboard?.writeText(transferContent);
    setCopiedContent(true);
    window.setTimeout(() => setCopiedContent(false), 2000);
  };

  /** Tạo nội dung thân modal rõ ràng theo từng trạng thái (tránh ternary lồng sâu trong JSX). */
  let modalBodyContent: ReactNode;
  if (isConfigLoading) {
    modalBodyContent = (
      <div className="pos-vietqr-loading">
        <RefreshCw size={24} className="animate-spin pos-vietqr-spinner" />
        Đang tải tài khoản nhận tiền của chi nhánh...
      </div>
    );
  } else if (isSuccessPaid && overpaidInfo) {
    modalBodyContent = (
      <div className="pos-vietqr-success-box pos-vietqr-overpaid-box">
        <AlertTriangle size={44} color="#d97706" />
        <div className="pos-vietqr-success-title pos-vietqr-overpaid-title">
          Khách chuyển thừa {overpaidInfo.overpaidAmount.toLocaleString('vi-VN')} đ
        </div>
        <div className="pos-vietqr-success-sub">
          Đơn <b>{orderCode}</b> cần <b>{overpaidInfo.expectedAmount.toLocaleString('vi-VN')} đ</b>,
          đã nhận <b>{overpaidInfo.totalPaid.toLocaleString('vi-VN')} đ</b>.
          Thối lại <b>{overpaidInfo.overpaidAmount.toLocaleString('vi-VN')} đ</b> tiền mặt cho khách hoặc in bill trước để xử lý sau.
        </div>
        {overpaidError && <div className="pos-vietqr-overpaid-error">{overpaidError}</div>}
        <div className="pos-vietqr-overpaid-actions">
          {onRefundOverpaymentAndPrint && (
            <button
              type="button"
              disabled={submittingAction !== null}
              onClick={() => {
                void runAction(
                  'refund',
                  () => onRefundOverpaymentAndPrint(),
                  'Không thể thối tiền thừa từ két. Vui lòng chọn In bill trước để xử lý sau.',
                  { inOverpaidBox: true }
                );
              }}
              className="pos-vietqr-btn-primary"
            >
              <Check size={14} />
              <span>
                {submittingAction === 'refund'
                  ? 'Đang ghi nhận...'
                  : `Thối ${overpaidInfo.overpaidAmount.toLocaleString('vi-VN')} đ tiền mặt & In bill`}
              </span>
            </button>
          )}
          <button
            type="button"
            disabled={submittingAction !== null}
            onClick={() => {
              void runAction(
                'confirm',
                () => onConfirmAndPrintRef.current(),
                'Không thể xác nhận hóa đơn. Vui lòng thử lại.',
                { inOverpaidBox: true }
              );
            }}
            className="pos-vietqr-btn-secondary"
          >
            {submittingAction === 'confirm' ? 'Đang xác nhận...' : 'In bill trước · Xử lý sau'}
          </button>
        </div>
      </div>
    );
  } else if (isSuccessPaid) {
    modalBodyContent = (
      <div className="pos-vietqr-success-box">
        <CheckCircle2 size={46} className="pos-vietqr-success-icon" />
        <div className="pos-vietqr-success-title">Thanh toán thành công</div>
        <div className="pos-vietqr-success-sub">
          Đã ghi nhận chuyển khoản <b>{amount.toLocaleString('vi-VN')} đ</b> cho đơn <b>{orderCode}</b>.
        </div>
        <div className="pos-vietqr-success-hint">
          Hệ thống đang tiến hành in hóa đơn bán lẻ cho khách...
        </div>
      </div>
    );
  } else {
    modalBodyContent = (
      <div className="pos-vietqr-card">
        {partialPayment && partialPayment.remainingAmount > 0 && (
          <div className="pos-vietqr-partial-banner">
            <div className="pos-vietqr-partial-text">
              <AlertTriangle size={14} />
              <span>
                Khách chuyển thiếu tiền — Đã nhận: {partialPayment.paidAmount.toLocaleString('vi-VN')} đ · Còn thiếu:{' '}
                {partialPayment.remainingAmount.toLocaleString('vi-VN')} đ (Quét lại mã QR bên dưới hoặc thu tiền mặt phần thiếu)
              </span>
            </div>
          </div>
        )}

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
            <span className="pos-vietqr-amount-value">{currentPayAmount.toLocaleString('vi-VN')} đ</span>
            {partialPayment && (
              <span className="pos-vietqr-amount-orig">(Tổng đơn gốc: {amount.toLocaleString('vi-VN')} đ)</span>
            )}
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
                alt={`VietQR Napas 247 - ${currentPayAmount} VND`}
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

          <div className="pos-vietqr-big-amount">{currentPayAmount.toLocaleString('vi-VN')} đ</div>

          {countdown === 0 ? (
            <div className="pos-vietqr-expired-notice">
              {isManualMode
                ? 'Đã hết thời gian chờ 5 phút. Bấm "Đã nhận tiền & In bill" nếu khách vừa chuyển hoặc "Hủy đơn chờ".'
                : 'Đã hết thời gian chờ 5 phút. Bấm "Kiểm tra tiền về" nếu khách vừa chuyển hoặc "Hủy đơn chờ".'}
            </div>
          ) : (
            <div className="pos-vietqr-wait-row">
              <span className="pos-vietqr-wait-status">
                {isManualMode ? (
                  <QrCode size={12} color="#64748b" />
                ) : (
                  <RefreshCw size={12} className="animate-spin pos-vietqr-spinner-inline" />
                )}
                <span>
                  {isManualMode
                    ? 'Đang đợi khách quét mã (xác nhận thủ công)...'
                    : 'Đang đợi khách quét mã...'}
                </span>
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
          {checkNotice && (
            <div
              className={`pos-vietqr-check-notice ${
                checkNotice.tone === 'error' ? 'is-error' : 'is-warning'
              }`}
            >
              {checkNotice.text}
            </div>
          )}
          {isManualMode
            ? 'Kiểm tra tiền đã vào tài khoản ngân hàng trước khi bấm xác nhận.'
            : 'Hệ thống tự động xác nhận tức thì khi nhận tiền qua SePay.'}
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
            <span className="pos-vietqr-title">Thanh toán chuyển khoản VietQR</span>
            {!isConfigLoading && !configError && (
              <span className="pos-vietqr-mode-badge">
                {isManualMode ? 'Xác nhận thủ công' : 'SePay tự động'}
              </span>
            )}
          </div>
          <div className="pos-vietqr-header-right">
            <div className={`pos-vietqr-timer ${countdown === 0 ? 'is-expired' : ''}`}>
              <Clock size={13} color={countdown === 0 ? '#dc2626' : '#64748b'} />
              <span>{timerText}</span>
            </div>
            {!isManualMode && (
              <button
                type="button"
                onClick={() => {
                  const next = !isVoiceEnabled;
                  setPaymentVoiceEnabled(next);
                  setIsVoiceEnabled(next);
                  if (next) unlockPaymentAudio();
                }}
                title={
                  isVoiceEnabled
                    ? 'Đang bật loa đọc số tiền chuyển khoản (Bấm để tắt)'
                    : 'Đang tắt loa đọc số tiền chuyển khoản (Bấm để bật)'
                }
                aria-label={isVoiceEnabled ? 'Tắt loa thông báo' : 'Bật loa thông báo'}
                className={`pos-vietqr-icon-btn ${isVoiceEnabled ? 'is-voice-on' : ''}`}
              >
                {isVoiceEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}
              </button>
            )}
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

        {!isConfigLoading && !configError && !isSuccessPaid && (
          <div className="pos-vietqr-footer">
            {!isManualMode && (
              <button
                type="button"
                onClick={handleCheckPayment}
                disabled={isChecking || submittingAction !== null}
                className="pos-vietqr-btn-outline-primary"
              >
                <RefreshCw size={13} className={isChecking ? 'animate-spin' : ''} />
                <span>{isChecking ? 'Đang đối soát...' : 'Kiểm tra tiền về'}</span>
              </button>
            )}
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
            {partialPayment && partialPayment.remainingAmount > 0 && onSettleRemainingByCash && (
              <button
                type="button"
                disabled={submittingAction !== null}
                onClick={() => {
                  void runAction(
                    'confirm',
                    () => onSettleRemainingByCash(),
                    'Không thể thu phần tiền mặt còn thiếu và hoàn tất đơn. Vui lòng thử lại.'
                  );
                }}
                className="pos-vietqr-btn-outline-primary"
                title="Thu phần chênh lệch còn thiếu bằng tiền mặt tại quầy và hoàn tất hóa đơn"
              >
                <Check size={14} />
                <span>Thu {partialPayment.remainingAmount.toLocaleString('vi-VN')} đ tiền mặt &amp; In bill</span>
              </button>
            )}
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
