import { useState, useEffect, useRef, useCallback } from 'react';
import type { FC } from 'react';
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
import { posOrderApi, extractPosApiError } from '../../api/posOrderApi';
import {
  announcePaymentReceived,
  isPaymentVoiceEnabled,
  setPaymentVoiceEnabled,
  subscribePaymentVoiceSetting,
  unlockPaymentAudio,
} from '../../lib/paymentVoiceAlert';
import { resolveBankDisplayName } from '../../../../utils/vietQrHelper';

interface Props {
  isOpen: boolean;
  branchId: string;
  orderCode: string;
  amount: number;
  expiresAtMs?: number;
  onClose: () => void;
  onCancelOrder?: () => void;
  onConfirmAndPrint: () => Promise<void> | void;
  /** Khi khách chuyển khoản thiếu -> thu phần còn thiếu bằng tiền mặt tại quầy và hoàn tất đơn. */
  onSettleRemainingByCash?: () => Promise<void> | void;
  /** Khi khách chuyển khoản thừa -> ghi nhận lấy tiền mặt trong két thối lại phần dư và in bill. */
  onRefundOverpaymentAndPrint?: () => Promise<void> | void;
}

/** Modal thanh toán chuyển khoản VietQR động (hỗ trợ cả xác nhận thủ công MANUAL và SePay tự động, xử lý chuyển thiếu & chuyển thừa). */
export const VietQrModal: FC<Props> = ({
  isOpen,
  branchId,
  orderCode,
  amount,
  expiresAtMs,
  onClose,
  onCancelOrder,
  onConfirmAndPrint,
  onSettleRemainingByCash,
  onRefundOverpaymentAndPrint,
}) => {
  const { user } = useAuthStore();
  const currentTenantId = user?.tenantId;

  /** Tính số giây đếm ngược còn lại trước khi đơn chờ VietQR hết hạn. */
  const getRemainingSeconds = () => {
    if (!expiresAtMs) return 300;
    return Math.max(0, Math.ceil((expiresAtMs - Date.now()) / 1000));
  };

  const [countdown, setCountdown] = useState<number>(() => getRemainingSeconds());
  const [isChecking, setIsChecking] = useState(false);
  const [isSuccessPaid, setIsSuccessPaid] = useState(false);
  const [copiedContent, setCopiedContent] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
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
  const [submittingAction, setSubmittingAction] = useState<'confirm' | 'refund' | null>(null);
  /** Lỗi trả về khi bấm thối tiền thừa từ két thất bại (hiển thị ngay trong modal để thu ngân chọn In bill trước). */
  const [overpaidError, setOverpaidError] = useState<string | null>(null);
  const [checkNotice, setCheckNotice] = useState<{ tone: 'info' | 'error'; text: string } | null>(null);
  const [qrTemplate, setQrTemplate] = useState<'qr_only' | 'compact2'>('qr_only');
  const [isVoiceEnabled, setIsVoiceEnabled] = useState<boolean>(() => isPaymentVoiceEnabled());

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

  /** Thực thi xác nhận/thối tiền thừa; giữ modal mở và hiển thị lỗi đúng chỗ nếu BE từ chối. */
  const runAction = useCallback(
    async (
      kind: 'confirm' | 'refund',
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

  /** Lên lịch tự động xác nhận và mở hóa đơn in sau 1 giây khi SePay xác nhận đã chuyển đủ tiền. */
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

  useEffect(() => subscribePaymentVoiceSetting(setIsVoiceEnabled), []);

  // Đọc cấu hình ngân hàng công khai của cửa hàng (Zero-Plaintext: Không chứa API Key)
  const [bankCode, setBankCode] = useState('');
  const [bankName, setBankName] = useState('');
  const [bankAccountNumber, setBankAccountNumber] = useState('');
  const [bankAccountName, setBankAccountName] = useState('');
  const [customTenantPrefix, setCustomTenantPrefix] = useState('');
  // Mặc định MANUAL cho tới khi API xác nhận SEPAY_AUTO để không khởi động SignalR ở frame 1 khi mở lại modal
  const [verificationMode, setVerificationMode] = useState<'SEPAY_AUTO' | 'MANUAL'>('MANUAL');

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
    setBankCode('');
    setBankName('');
    setBankAccountNumber('');
    setBankAccountName('');
    setCustomTenantPrefix('');
    setVerificationMode('MANUAL');
    let cancelled = false;

    if (!currentTenantId || !branchId) {
      setConfigError('Không xác định được cửa hàng hoặc chi nhánh nhận tiền. Vui lòng đăng nhập lại.');
      setIsConfigLoading(false);
      return;
    }

    // Đồng bộ cấu hình QR công khai từ Backend (An toàn cho mọi nhân viên thu ngân, không lộ API Key)
    posOrderApi
      .getPublicQrConfig({ tenantId: currentTenantId, branchId, orderCode })
      .then((data) => {
        if (cancelled) return;
        if (!data?.paymentAccountId || !data.bankCode || !data.bankAccountNumber || data.isActive === false) {
          setConfigError('Chi nhánh chưa có tài khoản nhận chuyển khoản đang hoạt động. Vui lòng liên hệ chủ cửa hàng.');
          return;
        }
        if (data.bankCode) setBankCode(data.bankCode);
        if (data.bankName) setBankName(data.bankName);
        if (data.bankAccountNumber) setBankAccountNumber(data.bankAccountNumber);
        if (data.bankAccountName) setBankAccountName(data.bankAccountName);
        if (data.tenantPrefix) setCustomTenantPrefix(data.tenantPrefix);
        const resolvedMode =
          data.verificationMode === 'MANUAL' || data.isSepayEnabled === false
            ? 'MANUAL'
            : 'SEPAY_AUTO';
        setVerificationMode(resolvedMode);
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

    return () => { cancelled = true; };
  }, [isOpen, currentTenantId, branchId, orderCode]);

  const isManualMode = verificationMode === 'MANUAL';

  // LỚP 6: Tự động Polling kiểm tra trạng thái gạch nợ mỗi 2.5 giây khi đang mở QR (Chỉ chạy ở chế độ SePay tự động)
  useEffect(() => {
    if (!isOpen || isSuccessPaid || !orderCode || isConfigLoading || configError || isManualMode) return;

    const pollTimer = setInterval(async () => {
      try {
        const statusData = await posOrderApi.checkOrderPaymentStatus(orderCode);
        if (statusData?.isPaid) {
          const expected = statusData.expectedBankAmount || amount;
          const overpaid = Math.max(0, Number(statusData.overpaidAmount ?? 0));
          announcePaymentReceived({
            orderCode,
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
        } else if (statusData?.paymentStatus === 'PARTIALLY_PAID') {
          const paidSoFar = statusData.depositAmount || 0;
          const remainingAmt = statusData.remainingAmount || 0;
          announcePaymentReceived({
            orderCode,
            totalPaid: paidSoFar,
            remainingAmount: remainingAmt,
            isFullPayment: false,
          });
          setPartialPayment({
            paidAmount: paidSoFar,
            remainingAmount: remainingAmt,
          });
        }
      } catch {
        // Bỏ qua lỗi mạng tạm thời trong khi chờ khách quét QR
      }
    }, 2500);

    return () => clearInterval(pollTimer);
  }, [isOpen, isSuccessPaid, orderCode, amount, scheduleConfirmAndPrint, isConfigLoading, configError, isManualMode]);

  // Bộ đếm ngược đồng bộ theo mốc hết hạn thực tế (không reset lại 5 phút khi đóng/mở lại hoặc chuyển tab)
  useEffect(() => {
    if (!isOpen || isSuccessPaid) return;
    if (expiresAtMs) {
      const syncRemaining = () => {
        setCountdown(Math.max(0, Math.ceil((expiresAtMs - Date.now()) / 1000)));
      };
      syncRemaining();
      const interval = setInterval(syncRemaining, 1000);
      return () => clearInterval(interval);
    }
    const interval = setInterval(() => {
      setCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [isOpen, isSuccessPaid, expiresAtMs]);

  if (!isOpen) return null;

  if (configError) {
    return (
      <div className="pos-modal-overlay" role="dialog" aria-modal="true" onClick={(e) => e.target === e.currentTarget && onClose()}>
        <div className="pos-modal-dialog pos-vietqr-error-dialog">
          <ShieldCheck size={38} className="pos-vietqr-error-icon" />
          <h3 className="pos-vietqr-error-title">Chưa thể nhận VietQR</h3>
          <p className="pos-vietqr-error-desc">{configError}</p>
          <button
            type="button"
            onClick={onClose}
            className="pos-vietqr-error-btn"
          >
            Đóng
          </button>
        </div>
      </div>
    );
  }

  const minutes = Math.floor(countdown / 60);
  const seconds = countdown % 60;
  const timerText = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;

  // Tiền tố đơn hàng phân lập theo Tenant viết liền (VD: AN02HD1005) chống app ngân hàng tự động lọc bỏ dấu gạch dưới
  const cleanCode = orderCode.replace(/^HD/i, '');
  const transferContent = `${customTenantPrefix}HD${cleanCode}`;

  const currentPayAmount = partialPayment && partialPayment.remainingAmount > 0
    ? partialPayment.remainingAmount
    : amount;

  // Link mã VietQR động chuẩn Napas 247 (chỉ tạo khi đã có đủ bankCode và số tài khoản)
  const qrUrl =
    bankCode && bankAccountNumber
      ? `https://img.vietqr.io/image/${bankCode}-${bankAccountNumber}-${qrTemplate}.png?amount=${currentPayAmount}&addInfo=${encodeURIComponent(
          transferContent
        )}&accountName=${encodeURIComponent(bankAccountName)}`
      : '';

  /** Gọi API kiểm tra trạng thái thanh toán VietQR tức thì (hỗ trợ phát hiện đủ tiền, chuyển thiếu và chuyển thừa). */
  const handleCheckPayment = async () => {
    unlockPaymentAudio();
    setIsChecking(true);
    setCheckNotice(null);
    try {
      const statusData = await posOrderApi.checkOrderPaymentStatus(orderCode);
      if (statusData?.isPaid) {
        const expected = statusData.expectedBankAmount || amount;
        const overpaid = Math.max(0, Number(statusData.overpaidAmount ?? 0));
        announcePaymentReceived({
          orderCode,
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
        return;
      }
      if (statusData?.paymentStatus === 'PARTIALLY_PAID') {
        const paidSoFar = statusData.depositAmount || 0;
        const remainingAmt = statusData.remainingAmount || 0;
        announcePaymentReceived({
          orderCode,
          totalPaid: paidSoFar,
          remainingAmount: remainingAmt,
          isFullPayment: false,
        });
        setPartialPayment({
          paidAmount: paidSoFar,
          remainingAmount: remainingAmt,
        });
        return;
      }
      setCheckNotice({
        tone: 'info',
        text: 'Chưa ghi nhận tiền tự động từ SePay — nếu khách đã chuyển, hãy kiểm tra app ngân hàng và bấm "Xác Nhận Đã Nhận Tiền & In Bill".',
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
    setTimeout(() => setCopiedContent(false), 2000);
  };

  return (
    <div className="pos-modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="pos-modal-dialog pos-vietqr-dialog">
        {/* Header theo mẫu thiết kế */}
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

        {/* Thân Modal theo bố cục dọc */}
        <div className="pos-vietqr-body">
          {isConfigLoading ? (
            <div className="pos-vietqr-loading">
              <RefreshCw size={24} className="animate-spin pos-vietqr-spinner" />
              Đang tải tài khoản nhận tiền của chi nhánh...
            </div>
          ) : isSuccessPaid && overpaidInfo ? (
            <div className="pos-vietqr-success-box" style={{ gap: 12 }}>
              <AlertTriangle size={44} color="#d97706" />
              <div className="pos-vietqr-success-title" style={{ color: '#b45309' }}>
                Khách chuyển thừa {overpaidInfo.overpaidAmount.toLocaleString('vi-VN')} đ
              </div>
              <div className="pos-vietqr-success-sub">
                Đơn <b>{orderCode}</b> cần <b>{overpaidInfo.expectedAmount.toLocaleString('vi-VN')} đ</b>,
                đã nhận <b>{overpaidInfo.totalPaid.toLocaleString('vi-VN')} đ</b>.
                Thối lại <b>{overpaidInfo.overpaidAmount.toLocaleString('vi-VN')} đ</b> tiền mặt cho khách hoặc in bill trước để xử lý sau.
              </div>
              {overpaidError && (
                <div
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    borderRadius: 8,
                    background: '#fef2f2',
                    border: '1px solid #fecaca',
                    color: '#b91c1c',
                    fontSize: 13,
                    textAlign: 'left',
                  }}
                >
                  {overpaidError}
                </div>
              )}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'center', marginTop: 6 }}>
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
          ) : isSuccessPaid ? (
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
          ) : (
            <div className="pos-vietqr-card">
              {partialPayment && partialPayment.remainingAmount > 0 && (
                <div className="pos-vietqr-partial-banner">
                  <div className="pos-vietqr-partial-text">
                    <AlertTriangle size={14} />
                    <span>
                      Khách chuyển thiếu tiền — Đã nhận: {partialPayment.paidAmount.toLocaleString('vi-VN')} đ · Còn thiếu: {partialPayment.remainingAmount.toLocaleString('vi-VN')} đ (Quét lại mã QR bên dưới hoặc thu tiền mặt phần thiếu)
                    </span>
                  </div>
                </div>
              )}

              {/* Dòng 1: Tài khoản nhận tiền */}
              <div className="pos-vietqr-info-row">
                <div className="pos-vietqr-info-label">Tài khoản nhận tiền:</div>
                <div className="pos-vietqr-info-value-wrap">
                  <div className="pos-vietqr-account-box">
                    {resolveBankDisplayName(bankCode, bankName)} - {bankAccountNumber} - {bankAccountName}
                  </div>
                </div>
              </div>

              {/* Dòng 2: Số tiền thanh toán */}
              <div className="pos-vietqr-info-row">
                <div className="pos-vietqr-info-label">Số tiền thanh toán:</div>
                <div className="pos-vietqr-amount-cell">
                  <span className="pos-vietqr-amount-value">
                    {currentPayAmount.toLocaleString('vi-VN')} đ
                  </span>
                  {partialPayment && (
                    <span className="pos-vietqr-amount-orig">
                      (Tổng đơn gốc: {amount.toLocaleString('vi-VN')} đ)
                    </span>
                  )}
                </div>
              </div>

              {/* Dòng 3: Nội dung chuyển khoản */}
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

              {/* Khung trung tâm hiển thị mã QR */}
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
                  {qrUrl ? (
                    <img
                      src={qrUrl}
                      alt={`VietQR Napas 247 - ${amount} VND`}
                      className="pos-vietqr-image"
                      onError={(e) => {
                        (e.target as HTMLElement).style.display = 'none';
                      }}
                    />
                  ) : null}
                </div>

                <div className="pos-vietqr-big-amount">
                  {currentPayAmount.toLocaleString('vi-VN')} đ
                </div>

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
                      className="pos-vietqr-mini-btn"
                    >
                      <Download size={11} /> Tải ảnh
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(qrUrl);
                        setCopiedLink(true);
                        setTimeout(() => setCopiedLink(false), 2000);
                      }}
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
                  : 'Hệ thống tự động xác nhận khi nhận tiền qua SePay.'}
              </div>
            </div>
          )}
        </div>

        {/* Footer hành động */}
        {!isConfigLoading && !configError && !isSuccessPaid && (
          <div className="pos-vietqr-footer">
            {!isManualMode && (
              <button
                type="button"
                onClick={handleCheckPayment}
                disabled={isChecking || isSuccessPaid}
                className="pos-vietqr-btn-outline-primary"
              >
                <RefreshCw size={13} className={isChecking ? 'animate-spin' : ''} />
                <span>{isChecking ? 'Đang đối soát...' : 'Kiểm tra tiền về'}</span>
              </button>
            )}
            {onCancelOrder && (
              <button
                type="button"
                onClick={onCancelOrder}
                className="pos-vietqr-btn-danger"
                title="Hủy đơn chờ chuyển khoản và hoàn tồn kho"
              >
                Hủy đơn chờ
              </button>
            )}
            <button
              type="button"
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
