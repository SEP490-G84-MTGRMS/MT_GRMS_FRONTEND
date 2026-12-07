import { useEffect, useState } from 'react';
import type { FC } from 'react';
import { QrCode, Download, Copy, Check, Eye, AlertCircle } from 'lucide-react';
import { getVietQrUrl } from '../../../supplier/lib/vietQrHelper';
import '../../css/components/EmployeeVietQrCard.css';

interface EmployeeVietQrCardProps {
  bankName?: string;
  accountNo: string;
  accountHolder?: string;
  amount?: number;
  description?: string;
  compact?: boolean;
}

/**
 * Thẻ hiển thị mã VietQR Napas 247 cho tài khoản nhận lương của nhân viên,
 * kèm thông tin chuyển khoản, nút sao chép nhanh, phóng to và tải ảnh QR.
 */
export const EmployeeVietQrCard: FC<EmployeeVietQrCardProps> = ({
  bankName,
  accountNo,
  accountHolder,
  amount,
  description,
  compact = false,
}) => {
  const [copiedAcc, setCopiedAcc] = useState(false);
  const [copiedDesc, setCopiedDesc] = useState(false);
  const [isZoomed, setIsZoomed] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);
  const [imageError, setImageError] = useState(false);

  const trimmedAccountNo = accountNo.trim();
  const qrUrl = getVietQrUrl({
    bankName,
    accountNo: trimmedAccountNo,
    accountHolder,
    amount,
    description,
    template: 'compact2',
  });

  useEffect(() => {
    setImageLoaded(false);
    setImageError(false);
  }, [qrUrl]);

  if (!trimmedAccountNo || trimmedAccountNo.length < 3) {
    return null;
  }

  /**
   * Sao chép số tài khoản hoặc nội dung chuyển khoản vào clipboard và bật trạng thái phản hồi trong 2 giây.
   */
  const handleCopy = (value: string, target: 'acc' | 'desc') => {
    if (!value) return;
    navigator.clipboard?.writeText(value);
    if (target === 'acc') {
      setCopiedAcc(true);
      setTimeout(() => setCopiedAcc(false), 2000);
    } else {
      setCopiedDesc(true);
      setTimeout(() => setCopiedDesc(false), 2000);
    }
  };

  /**
   * Tạo thẻ liên kết tạm để tải ảnh mã VietQR hiện tại về máy người dùng.
   */
  const handleDownloadQr = () => {
    const a = document.createElement('a');
    a.href = qrUrl;
    a.download = `VietQR_${bankName || 'Bank'}_${trimmedAccountNo}.png`;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const formattedAmount = amount && amount > 0 ? `${Math.round(amount).toLocaleString('en-US')} đ` : '0 đ';

  return (
    <>
      <div
        data-testid="employee-vietqr-card"
        className={`evqr-card${compact ? ' evqr-card--compact' : ''}`}
      >
        {/* Header Badge */}
        <div className="evqr-header">
          <div className="evqr-badge">
            <QrCode size={14} />
            <span>VietQR • Napas 247</span>
          </div>
          <span className="evqr-hint">Tự động nhận diện tài khoản</span>
        </div>

        {/* Main Content: QR + Transfer Info */}
        <div className="evqr-content">
          {/* QR Image Box */}
          <div className={`evqr-qr-box${compact ? ' evqr-qr-box--compact' : ''}`}>
            {!imageLoaded && !imageError && (
              <div className="evqr-qr-loading">
                Đang tạo mã VietQR...
              </div>
            )}
            {imageError ? (
              <div className="evqr-qr-error">
                <AlertCircle size={18} />
                <span>Không tải được ảnh QR</span>
              </div>
            ) : (
              <img
                src={qrUrl}
                alt={`Mã VietQR chuyển khoản ${trimmedAccountNo}`}
                onLoad={() => setImageLoaded(true)}
                onError={() => setImageError(true)}
                onClick={() => setIsZoomed(true)}
                title="Bấm để phóng to mã QR"
                className={`evqr-qr-img${imageLoaded ? ' evqr-qr-img--loaded' : ''}`}
              />
            )}
          </div>

          {/* Transfer Details & Quick Actions */}
          <div className="evqr-details">
            <div>
              <span className="evqr-detail-label">Ngân hàng: </span>
              <strong className="evqr-detail-value">{bankName || 'Chưa xác định'}</strong>
            </div>
            <div>
              <span className="evqr-detail-label">Số tài khoản: </span>
              <strong className="evqr-detail-value--account">{trimmedAccountNo}</strong>
            </div>
            {accountHolder && (
              <div>
                <span className="evqr-detail-label">Chủ tài khoản: </span>
                <strong className="evqr-detail-value">{accountHolder.toUpperCase()}</strong>
              </div>
            )}
            <div>
              <span className="evqr-detail-label">Số tiền: </span>
              <strong className="evqr-detail-value">{formattedAmount}</strong>
            </div>
            {description && (
              <div>
                <span className="evqr-detail-label">Nội dung CK: </span>
                <strong className="evqr-detail-value--mono">{description}</strong>
              </div>
            )}

            <div className="evqr-actions">
              <button
                type="button"
                onClick={() => handleCopy(trimmedAccountNo, 'acc')}
                className="emp-btn emp-btn-secondary evqr-action-btn"
              >
                {copiedAcc ? <Check size={13} color="#16A34A" /> : <Copy size={13} />}
                <span>{copiedAcc ? 'Đã sao chép STK' : 'Sao chép STK'}</span>
              </button>

              {description && (
                <button
                  type="button"
                  onClick={() => handleCopy(description, 'desc')}
                  className="emp-btn emp-btn-secondary evqr-action-btn"
                >
                  {copiedDesc ? <Check size={13} color="#16A34A" /> : <Copy size={13} />}
                  <span>{copiedDesc ? 'Đã sao chép ND' : 'Sao chép ND'}</span>
                </button>
              )}

              {!imageError && (
                <>
                  <button
                    type="button"
                    onClick={() => setIsZoomed(true)}
                    className="emp-btn emp-btn-secondary evqr-action-btn"
                  >
                    <Eye size={13} />
                    <span>Phóng to</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadQr}
                    className="emp-btn emp-btn-primary evqr-action-btn evqr-action-btn--primary"
                  >
                    <Download size={13} />
                    <span>Tải QR</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Modal phóng to QR */}
      {isZoomed && (
        <div
          className="emp-modal-overlay evqr-zoom-overlay"
          onClick={() => setIsZoomed(false)}
        >
          <div
            className="emp-modal-card evqr-zoom-card"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="evqr-zoom-header">
              <div className="evqr-zoom-title">
                <QrCode size={18} color="#0F766E" />
                <span>VietQR • Napas 247 — {bankName || 'Ngân hàng'}</span>
              </div>
              <button type="button" className="emp-modal-close-btn" onClick={() => setIsZoomed(false)}>
                &times;
              </button>
            </div>
            <div className="evqr-zoom-body">
              <img
                src={qrUrl}
                alt={`VietQR Zoom ${trimmedAccountNo}`}
                className="evqr-zoom-img"
              />
              <div className="evqr-zoom-meta">
                <div><strong>STK:</strong> {trimmedAccountNo}</div>
                {accountHolder && <div><strong>Chủ TK:</strong> {accountHolder.toUpperCase()}</div>}
                <div><strong>Số tiền:</strong> {formattedAmount}</div>
                {description && <div><strong>Nội dung:</strong> {description}</div>}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
