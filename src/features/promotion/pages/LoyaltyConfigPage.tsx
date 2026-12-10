import { useState, useRef, useEffect, type FC } from 'react';
import { Save } from 'lucide-react';
import { AdminToast, type ToastState } from '../../admin/components';
import { LoyaltyConfigForm } from '../components/loyalty/LoyaltyConfigForm';
import { promotionApi, extractPromotionApiError } from '../api/promotionApi';
import type { LoyaltySystemConfig } from '../types/promotion.types';
import '../promotion.css';

const DEFAULT_LOYALTY_CONFIG: LoyaltySystemConfig = {
  isEnabled: true,
  earningRateAmount: 10000,
  earningPoints: 1,
  redemptionRatePoints: 1,
  redemptionRateAmount: 1000,
  minRedemptionPoints: 20,
  pointsExpiryMonths: 0,
  maxRedemptionPercent: 50,
  allowPointsWithPromotions: true,
};

/** Kiểm tra tính hợp lệ của thiết lập tích điểm & đổi thưởng trước khi gửi API. */
function validateLoyaltyConfig(config: LoyaltySystemConfig): string[] {
  const errors: string[] = [];
  if (config.earningRateAmount <= 0) {
    errors.push('Số tiền tích điểm phải lớn hơn 0');
  }
  if (!Number.isInteger(config.earningPoints) || config.earningPoints <= 0) {
    errors.push('Điểm được cộng phải là số nguyên dương');
  }
  if (!Number.isInteger(config.redemptionRatePoints) || config.redemptionRatePoints <= 0) {
    errors.push('Điểm quy đổi phải là số nguyên dương');
  }
  if (config.redemptionRateAmount <= 0) {
    errors.push('Giá trị quy đổi phải lớn hơn 0');
  }
  if (!Number.isInteger(config.minRedemptionPoints) || config.minRedemptionPoints < 0) {
    errors.push('Điểm đổi tối thiểu phải là số nguyên không âm');
  }
  const maxPct = config.maxRedemptionPercent ?? 50;
  if (!Number.isInteger(maxPct) || maxPct < 1 || maxPct > 100) {
    errors.push('Giới hạn % hóa đơn được đổi điểm phải từ 1% đến 100%');
  }
  return errors;
}

/** Trang thiết lập chính sách tích điểm và quy đổi điểm thành viên toàn cửa hàng. */
export const LoyaltyConfigPage: FC = () => {
  const [config, setConfig] = useState<LoyaltySystemConfig>(DEFAULT_LOYALTY_CONFIG);
  const [isSaving, setIsSaving] = useState(false);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = (message: string, type: ToastState['type'] = 'success') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ id: String(Date.now()), message, type });
    toastTimerRef.current = setTimeout(() => setToast(null), 3500);
  };

  useEffect(() => {
    let active = true;
    promotionApi
      .getLoyaltyConfig()
      .then((data) => {
        if (!active || !data) return;
        setConfig((prev) => ({
          ...prev,
          isEnabled: data.isEnabled,
          earningRateAmount: data.earningRateAmount,
          earningPoints: data.earningPoints,
          redemptionRatePoints: data.redemptionRatePoints,
          redemptionRateAmount: data.redemptionRateAmount,
          minRedemptionPoints: data.minRedemptionPoints,
          pointsExpiryMonths: data.pointsExpiryMonths ?? prev.pointsExpiryMonths ?? 12,
          maxRedemptionPercent: data.maxRedemptionPercent ?? prev.maxRedemptionPercent ?? 50,
          allowPointsWithPromotions: data.allowPointsWithPromotions,
        }));
      })
      .catch(() => {
        // Giữ cấu hình mặc định khi chưa tải được
      });

    return () => {
      active = false;
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const handleToggleEnable = () => {
    const nextState = !config.isEnabled;
    setConfig((prev) => ({ ...prev, isEnabled: nextState }));
    showToast(
      nextState
        ? 'Đã chọn bật tích điểm — nhấn "Lưu thiết lập" để áp dụng.'
        : 'Đã chọn tạm ngưng tích điểm — nhấn "Lưu thiết lập" để áp dụng.',
      'info'
    );
  };

  /** Validate cấu hình tích điểm và gọi API lưu thiết lập của cửa hàng. */
  const handleSaveConfig = async () => {
    const errors = validateLoyaltyConfig(config);
    if (errors.length > 0) {
      setValidationErrors(errors);
      return;
    }

    setValidationErrors([]);
    try {
      setIsSaving(true);
      await promotionApi.updateLoyaltyConfig({
        isEnabled: config.isEnabled,
        earningRateAmount: config.earningRateAmount,
        earningPoints: config.earningPoints,
        redemptionRatePoints: config.redemptionRatePoints,
        redemptionRateAmount: config.redemptionRateAmount,
        minRedemptionPoints: config.minRedemptionPoints,
        pointsExpiryMonths: config.pointsExpiryMonths,
        maxRedemptionPercent: config.maxRedemptionPercent ?? 50,
        allowPointsWithPromotions: config.allowPointsWithPromotions,
      });
      showToast('Đã lưu thành công chính sách tích điểm & đổi thưởng!');
    } catch (err: unknown) {
      showToast(extractPromotionApiError(err, 'Lỗi khi lưu cấu hình tích điểm'), 'error');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="promotion-page loyalty-page">
      {toast && (
        <AdminToast
          toast={toast}
          onClose={() => {
            if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
            setToast(null);
          }}
        />
      )}

      <div className="so-list-header loyalty-header">
        <h1 className="so-list-title">Thiết lập tích điểm</h1>

        <div className="loyalty-header-actions">
          <button
            type="button"
            role="switch"
            aria-checked={config.isEnabled}
            aria-label={config.isEnabled ? 'Tích điểm: Đang bật' : 'Tích điểm: Đang tắt'}
            className={`loyalty-toggle ${config.isEnabled ? 'is-on' : ''}`}
            onClick={handleToggleEnable}
          >
            <span className={`loyalty-toggle-track ${config.isEnabled ? 'is-on' : ''}`}>
              <span className="loyalty-toggle-thumb" />
            </span>
            <span className="loyalty-toggle-label">
              {config.isEnabled ? 'Đang bật' : 'Đang tắt'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleSaveConfig}
            className="loyalty-save-btn"
            disabled={isSaving}
          >
            <Save size={15} />
            <span>{isSaving ? 'Đang lưu...' : 'Lưu thiết lập'}</span>
          </button>
        </div>
      </div>

      <div className="loyalty-page-wrapper">
        {validationErrors.length > 0 && (
          <div role="alert" className="promo-validation-summary">
            <strong>Vui lòng kiểm tra lại thiết lập:</strong>
            <ul>
              {validationErrors.map((error) => (
                <li key={error}>{error}</li>
              ))}
            </ul>
          </div>
        )}

        <LoyaltyConfigForm
          config={config}
          onChange={(nextConfig) => {
            setConfig(nextConfig);
            if (validationErrors.length > 0) setValidationErrors([]);
          }}
        />
      </div>
    </div>
  );
};
