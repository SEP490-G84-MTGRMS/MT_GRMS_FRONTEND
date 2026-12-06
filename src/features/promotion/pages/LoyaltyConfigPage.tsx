import { useState, useRef, useEffect, type FC } from 'react';
import { Award, Save } from 'lucide-react';
import { AdminToast, type ToastState } from '../../admin/components';
import { LoyaltyConfigForm } from '../components/loyalty/LoyaltyConfigForm';
import { promotionApi } from '../api/promotionApi';
import { INITIAL_LOYALTY_CONFIG } from '../mock/promotionMockData';
import type { LoyaltySystemConfig } from '../types/promotion.types';
import '../promotion.css';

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
  if (!Number.isInteger(config.pointsExpiryMonths) || config.pointsExpiryMonths < 0) {
    errors.push('Thời hạn sử dụng điểm (tháng) phải là số nguyên không âm');
  }
  const maxPct = config.maxRedemptionPercent ?? 50;
  if (!Number.isInteger(maxPct) || maxPct < 1 || maxPct > 100) {
    errors.push('Giới hạn % hóa đơn được đổi điểm phải từ 1% đến 100%');
  }
  return errors;
}

export const LoyaltyConfigPage: FC = () => {
  const [config, setConfig] = useState<LoyaltySystemConfig>(INITIAL_LOYALTY_CONFIG);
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
    } catch (err: any) {
      const msg =
        err?.response?.data?.message ||
        err?.response?.data?.detail ||
        'Lỗi khi lưu cấu hình tích điểm';
      showToast(msg, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="promotion-page"
      style={{
        width: '100%',
        display: 'flex',
        flexDirection: 'column',
        minHeight: 0,
        flex: 1,
      }}
    >
      {toast && (
        <AdminToast
          toast={toast}
          onClose={() => {
            if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
            setToast(null);
          }}
        />
      )}

      <div className="so-list-header" style={{ marginBottom: 12 }}>
        <h1 className="so-list-title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Award className="w-5 h-5" style={{ color: '#0f766e' }} />
          <span>Thiết Lập Tích Điểm &amp; Đổi Thưởng</span>
        </h1>

        <div className="loyalty-header-right-actions">
          <button
            type="button"
            role="switch"
            aria-checked={config.isEnabled}
            aria-label={config.isEnabled ? 'Tích điểm: Đang bật' : 'Tích điểm: Tắt'}
            className={`loyalty-switch-pill ${config.isEnabled ? 'active' : 'inactive'}`}
            onClick={handleToggleEnable}
            title={config.isEnabled ? 'Nhấp để tạm ngưng tích điểm' : 'Nhấp để kích hoạt tích điểm'}
          >
            <span className="loyalty-switch-status-text">
              {config.isEnabled ? 'Tích điểm: Đang bật' : 'Tích điểm: Tắt'}
            </span>
            <span className={`switch-track switch-track-sm ${config.isEnabled ? 'switch-active' : ''}`}>
              <span className="switch-thumb switch-thumb-sm" />
            </span>
          </button>

          <button
            type="button"
            onClick={handleSaveConfig}
            className="btn-primary-pill loyalty-save-btn-top"
            disabled={isSaving}
          >
            <Save size={15} />
            <span>{isSaving ? 'Đang lưu...' : 'Lưu thiết lập'}</span>
          </button>
        </div>
      </div>

      <div className="loyalty-page-wrapper">
        <div style={{ flex: '1 1 auto', minHeight: 0, overflowY: 'auto' }}>
          {validationErrors.length > 0 && (
            <div role="alert" className="promo-validation-summary">
              <strong>Vui lòng kiểm tra lại thiết lập tích điểm:</strong>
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
            onSave={handleSaveConfig}
          />
        </div>
      </div>
    </div>
  );
};
