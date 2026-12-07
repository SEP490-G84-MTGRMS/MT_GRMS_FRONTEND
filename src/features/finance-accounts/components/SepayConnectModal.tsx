import type { FC, FormEvent } from 'react';
import { CheckCircle2, Loader2, ShieldCheck } from 'lucide-react';
import type { FinanceAccountItem } from '../api/financeAccountsApi';
import { SEPAY_WEBHOOK_URL } from '../utils/financeAccountHelpers';
import { AccountModalShell } from './AccountModalShell';

interface SepayConnectModalProps {
  account: FinanceAccountItem | null;
  apiToken: string;
  webhookKey: string;
  webhookUrl: string;
  saving: boolean;
  onChangeApiToken: (token: string) => void;
  onSubmit: (event: FormEvent) => void;
  onOpenGuide: () => void;
  onCopiedWebhook: () => void;
  onClose: () => void;
}

/**
 * Hộp thoại nhập API Token SePay và hiển thị thông tin Webhook Key sau khi kết nối thành công.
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
  if (!account) return null;

  return (
    <AccountModalShell title="Kết nối SePay" onClose={onClose}>
      {webhookKey ? (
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
          <button
            type="button"
            className="fa-primary"
            onClick={() => {
              void navigator.clipboard.writeText(`${webhookUrl}\n${webhookKey}`);
              onCopiedWebhook();
            }}
          >
            Sao chép cấu hình
          </button>
        </div>
      ) : (
        <form className="fa-connect" onSubmit={onSubmit}>
          <p>
            Tài khoản: <b>{account.accountName}</b> · {account.maskedAccountNumber}
          </p>

          <div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 4,
              }}
            >
              <label style={{ margin: 0 }}>API Token SePay</label>
              <button
                type="button"
                onClick={onOpenGuide}
                style={{
                  border: 0,
                  background: 'none',
                  color: '#087e78',
                  fontSize: 10,
                  fontWeight: 600,
                  cursor: 'pointer',
                  textDecoration: 'underline',
                }}
              >
                Xem ảnh hướng dẫn lấy token →
              </button>
            </div>
            <input
              type="password"
              required
              autoFocus
              value={apiToken}
              onChange={(e) => onChangeApiToken(e.target.value)}
              placeholder="Nhập API Token từ SePay"
            />
          </div>

          <div className="fa-form-note">
            <ShieldCheck size={17} /> Token được gửi tới backend để kiểm tra. Webhook nhận tiền:{' '}
            <b>{SEPAY_WEBHOOK_URL}</b>
          </div>

          <footer>
            <button type="button" className="fa-btn-cancel" onClick={onClose}>
              Hủy
            </button>
            <button type="submit" className="fa-primary" disabled={saving}>
              {saving && <Loader2 className="fa-spin" size={16} />} Kiểm tra &amp; kết nối
            </button>
          </footer>
        </form>
      )}
    </AccountModalShell>
  );
};
