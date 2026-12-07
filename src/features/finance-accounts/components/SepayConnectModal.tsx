import type { FC, FormEvent } from 'react';
import { CheckCircle2, Loader2, ShieldCheck } from 'lucide-react';
import { ModalShell } from '../../../components/common';
import type { FinanceAccountItem } from '../api/financeAccountsApi';
import { SEPAY_WEBHOOK_URL } from '../utils/financeAccountHelpers';

interface SepayConnectModalProps {
  account: FinanceAccountItem | null;
  apiToken: string;
  webhookKey: string;
  webhookUrl: string;
  saving: boolean;
  onChangeApiToken: (token: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onOpenGuide: () => void;
  onCopiedWebhook: () => void;
  onClose: () => void;
}

/**
 * Hộp thoại nhập mã kết nối SePay và hiển thị thông tin Webhook sau khi xác minh thành công.
 */
export const SepayConnectModal: FC<SepayConnectModalProps> = ({
  account,
  apiToken,
  webhookKey,
  webhookUrl,
  saving,
  onChangeApiToken,
  onSubmit,
  onOpenGuide,
  onCopiedWebhook,
  onClose,
}) => {
  const showSuccess = Boolean(webhookKey);

  return (
    <ModalShell
      open={Boolean(account)}
      onClose={onClose}
      titleId="fa-sepay-connect-title"
      title="Kết nối SePay"
      subtitle={account ? `${account.accountName} · ${account.maskedAccountNumber ?? '—'}` : undefined}
      size="sm"
      isBusy={saving}
      onSubmit={showSuccess ? undefined : onSubmit}
      footer={
        showSuccess ? (
          <button
            type="button"
            className="fa-btn-primary"
            onClick={() => {
              void navigator.clipboard?.writeText(`${webhookUrl}\n${webhookKey}`);
              onCopiedWebhook();
            }}
          >
            Sao chép cấu hình
          </button>
        ) : (
          <>
            <button
              type="button"
              className="fa-btn-secondary"
              onClick={onClose}
              disabled={saving}
            >
              Hủy
            </button>
            <button
              type="submit"
              className="fa-btn-primary"
              disabled={saving || !apiToken.trim()}
            >
              {saving && <Loader2 className="fa-spin" size={15} />}
              <span>Kiểm tra &amp; kết nối</span>
            </button>
          </>
        )
      }
    >
      {showSuccess ? (
        <div className="fa-success">
          <CheckCircle2 />
          <h3>Kết nối thành công</h3>
          <p>
            Tạo Webhook kiểu “Có tiền vào”, xác thực API Key bằng thông tin dưới đây. Khóa chỉ hiển
            thị trong lần kết nối này.
          </p>
          <small>Webhook URL</small>
          <code>{webhookUrl}</code>
          <small>Authentication API Key</small>
          <code>{webhookKey}</code>
        </div>
      ) : (
        <div className="fa-modal-stack">
          <div className="fa-field">
            <div className="fa-field-header-row">
              <label className="fa-field-label" htmlFor="fa-sepay-token-input">
                Mã kết nối SePay (API Token) <span className="fa-required">*</span>
              </label>
              <button
                type="button"
                className="fa-inline-link-btn"
                onClick={onOpenGuide}
              >
                Xem hướng dẫn lấy mã →
              </button>
            </div>
            <input
              id="fa-sepay-token-input"
              type="password"
              className="fa-input"
              required
              value={apiToken}
              onChange={(e) => onChangeApiToken(e.target.value)}
              placeholder="Nhập API Token từ SePay"
            />
          </div>

          <div className="fa-form-note">
            <ShieldCheck size={17} />
            <span>
              Mã kết nối được mã hóa an toàn trên máy chủ. Webhook nhận tiền:{' '}
              <b>{SEPAY_WEBHOOK_URL}</b>
            </span>
          </div>
        </div>
      )}
    </ModalShell>
  );
};
