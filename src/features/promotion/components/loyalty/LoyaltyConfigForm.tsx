import type { FC } from 'react';
import type { LoyaltySystemConfig } from '../../types/promotion.types';

interface LoyaltyConfigFormProps {
  config: LoyaltySystemConfig;
  onChange: (newConfig: LoyaltySystemConfig) => void;
}

const SAMPLE_ORDER_AMOUNT = 200000;

export const LoyaltyConfigForm: FC<LoyaltyConfigFormProps> = ({ config, onChange }) => {
  const updateField = <K extends keyof LoyaltySystemConfig>(
    field: K,
    value: LoyaltySystemConfig[K]
  ) => {
    onChange({ ...config, [field]: value });
  };

  const maxRedemptionPercent = config.maxRedemptionPercent ?? 50;
  const samplePoints =
    config.earningRateAmount > 0
      ? Math.floor(SAMPLE_ORDER_AMOUNT / config.earningRateAmount)
      : 0;
  const sampleRedeemValue =
    samplePoints > 0 && config.redemptionRateAmount > 0
      ? samplePoints * config.redemptionRateAmount
      : 0;

  return (
    <div className="loyalty-sheet">
      {!config.isEnabled && (
        <div className="loyalty-disabled-notice">
          Tích điểm đang tạm tắt. Đơn hàng tại POS sẽ không cộng hoặc trừ điểm cho đến khi bật lại và lưu thiết lập.
        </div>
      )}

      <div className="loyalty-sheet-columns">
        <section className={`loyalty-section ${!config.isEnabled ? 'is-disabled' : ''}`}>
          <div className="loyalty-section-head">
            <h2>Tích điểm từ đơn hàng</h2>
            <p>Quy đổi giá trị thanh toán sang điểm tích lũy cho khách hàng.</p>
          </div>

          <div className="loyalty-fields-stack">
            <div className="loyalty-field">
              <label htmlFor="loyalty-earn-amount" className="loyalty-label">
                Số tiền để nhận 1 điểm
              </label>
              <div className="loyalty-input-group">
                <input
                  id="loyalty-earn-amount"
                  type="number"
                  value={config.earningRateAmount}
                  onChange={(e) => updateField('earningRateAmount', Number(e.target.value))}
                  className="loyalty-input"
                  disabled={!config.isEnabled}
                  min={1000}
                  step={1000}
                />
                <span className="loyalty-addon">đ = 1 điểm</span>
              </div>
              <span className="loyalty-hint">Mặc định 10.000 đ = 1 điểm</span>
            </div>

            <div className="loyalty-field">
              <label htmlFor="loyalty-expiry-months" className="loyalty-label">
                Thời hạn sử dụng điểm
              </label>
              <div className="loyalty-input-group">
                <input
                  id="loyalty-expiry-months"
                  type="number"
                  value={config.pointsExpiryMonths}
                  onChange={(e) => updateField('pointsExpiryMonths', Number(e.target.value))}
                  className="loyalty-input"
                  disabled={!config.isEnabled}
                  min={0}
                  step={1}
                />
                <span className="loyalty-addon">tháng</span>
              </div>
              <span className="loyalty-hint">Nhập 0 nếu điểm không hết hạn</span>
            </div>
          </div>
        </section>

        <section className={`loyalty-section ${!config.isEnabled ? 'is-disabled' : ''}`}>
          <div className="loyalty-section-head">
            <h2>Đổi điểm tại quầy POS</h2>
            <p>Áp dụng khi khách dùng điểm để trừ trực tiếp vào hóa đơn.</p>
          </div>

          <div className="loyalty-grid-2">
            <div className="loyalty-field">
              <label htmlFor="loyalty-redeem-amount" className="loyalty-label">
                Giá trị quy đổi
              </label>
              <div className="loyalty-input-group">
                <input
                  id="loyalty-redeem-amount"
                  type="number"
                  value={config.redemptionRateAmount}
                  onChange={(e) => updateField('redemptionRateAmount', Number(e.target.value))}
                  className="loyalty-input"
                  disabled={!config.isEnabled}
                  min={100}
                  step={100}
                />
                <span className="loyalty-addon">đ / điểm</span>
              </div>
              <span className="loyalty-hint">Trừ trực tiếp vào tổng thanh toán</span>
            </div>

            <div className="loyalty-field">
              <label htmlFor="loyalty-min-points" className="loyalty-label">
                Điểm tối thiểu để đổi
              </label>
              <div className="loyalty-input-group">
                <input
                  id="loyalty-min-points"
                  type="number"
                  value={config.minRedemptionPoints}
                  onChange={(e) => updateField('minRedemptionPoints', Number(e.target.value))}
                  className="loyalty-input"
                  disabled={!config.isEnabled}
                  min={0}
                  step={1}
                />
                <span className="loyalty-addon">điểm</span>
              </div>
              <span className="loyalty-hint">
                Từ {config.minRedemptionPoints} điểm trở lên mới được đổi
              </span>
            </div>

            <div className="loyalty-field loyalty-field--full">
              <label htmlFor="loyalty-max-percent" className="loyalty-label">
                Mức trừ tối đa mỗi hóa đơn
              </label>
              <div className="loyalty-input-group">
                <input
                  id="loyalty-max-percent"
                  type="number"
                  value={maxRedemptionPercent}
                  onChange={(e) => updateField('maxRedemptionPercent', Number(e.target.value))}
                  className="loyalty-input"
                  disabled={!config.isEnabled}
                  min={1}
                  max={100}
                  step={1}
                />
                <span className="loyalty-addon">% giá trị đơn</span>
              </div>
              <span className="loyalty-hint">
                Không vượt quá {maxRedemptionPercent}% giá trị đơn
              </span>
            </div>
          </div>

          <label className="loyalty-checkbox-row">
            <input
              type="checkbox"
              checked={config.allowPointsWithPromotions}
              onChange={(e) => updateField('allowPointsWithPromotions', e.target.checked)}
              disabled={!config.isEnabled}
            />
            <span>Cho phép dùng điểm cùng Voucher và chương trình khuyến mãi khác</span>
          </label>
        </section>
      </div>

      <footer className="loyalty-preview-bar">
        <span>
          Ví dụ quy đổi: đơn <strong>200.000 đ</strong> tích{' '}
          <strong>+{samplePoints.toLocaleString('vi-VN')} điểm</strong>
          {sampleRedeemValue > 0 && (
            <>
              {' '}
              (tương đương giảm{' '}
              <strong>{sampleRedeemValue.toLocaleString('vi-VN')} đ</strong>)
            </>
          )}
          .
        </span>
      </footer>
    </div>
  );
};
