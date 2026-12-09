// src/pages/store/components/AccountProfileTab.tsx
import { useEffect, useState, type FC } from 'react';
import {
  KeyRound,
  ShieldCheck,
  CheckCircle2,
} from 'lucide-react';
import type { UserProfile } from '../storeData';
import { EditProfileModal } from './EditProfileModal';
import { ChangePasswordModal } from './ChangePasswordModal';
import { authService } from '../../../features/auth/authService';
import { useAuthStore } from '../../../stores/useAuthStore';
import { TwoFactorVerificationModal } from './TwoFactorVerificationModal';

interface AccountProfileTabProps {
  userProfile: UserProfile;
  onUpdateProfile: (updated: Partial<UserProfile>) => Promise<void> | void;
}

export const AccountProfileTab: FC<AccountProfileTabProps> = ({
  userProfile,
  onUpdateProfile,
}) => {
  const [showEditModal, setShowEditModal] = useState(false);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isTwoFactorLoading, setIsTwoFactorLoading] = useState(false);
  const [twoFactorChange, setTwoFactorChange] = useState<boolean | null>(null);
  const [twoFactorChallenge, setTwoFactorChallenge] = useState('');

  useEffect(() => {
    authService.getTwoFactorStatus()
      .then((status) => {
        onUpdateProfile({ isTwoFactorEnabled: status.enabled });
        useAuthStore.getState().updateUser({ isTwoFactorEnabled: status.enabled });
        window.dispatchEvent(new CustomEvent('mtgrms:2fa-changed', { detail: { enabled: status.enabled } }));
      })
      .catch(() => undefined);
    // Initial API synchronization only; parent callback is recreated after profile updates.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const handleToggle2FA = () => setTwoFactorChange(!userProfile.isTwoFactorEnabled);

  const requestTwoFactorChallenge = async (currentPassword: string) => {
    const newVal = twoFactorChange;
    if (newVal === null) throw new Error('Không xác định được trạng thái 2FA.');
    try {
      setIsTwoFactorLoading(true);
      const challenge = await authService.requestTwoFactorChallenge(newVal, currentPassword);
      setTwoFactorChallenge(challenge.challengeToken);
      return challenge.maskedEmail;
    } finally { setIsTwoFactorLoading(false); }
  };

  const confirmTwoFactorChallenge = async (otpCode: string) => {
    try {
      setIsTwoFactorLoading(true);
      const status = await authService.confirmTwoFactorChallenge(twoFactorChallenge, otpCode);
      onUpdateProfile({ isTwoFactorEnabled: status.enabled });
      useAuthStore.getState().updateUser({ isTwoFactorEnabled: status.enabled });
      window.dispatchEvent(new CustomEvent('mtgrms:2fa-changed', { detail: { enabled: status.enabled } }));
      showToast(status.enabled ? 'Đã bật xác thực 2 lớp qua Email OTP.' : 'Đã tắt xác thực 2 lớp.');
    } finally {
      setIsTwoFactorLoading(false);
    }
  };

  return (
    <div className="profile-screen-container">
      {/* Toast Notification */}
      {toastMessage && (
        <div
          style={{
            position: 'fixed',
            bottom: 24,
            right: 24,
            backgroundColor: '#0F172A',
            color: '#FFFFFF',
            padding: '12px 20px',
            borderRadius: 'var(--radius-pill)',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            fontSize: 13.5,
            fontWeight: 600,
            boxShadow: '0 10px 25px rgba(0,0,0,0.2)',
            zIndex: 1000,
          }}
        >
          <CheckCircle2 size={18} color="#00C853" />
          <span>{toastMessage}</span>
        </div>
      )}
      {twoFactorChange !== null && <TwoFactorVerificationModal
        enable={twoFactorChange}
        onClose={() => { setTwoFactorChange(null); setTwoFactorChallenge(''); }}
        onRequest={requestTwoFactorChallenge}
        onConfirm={confirmTwoFactorChallenge}
      />}

      {/* Screen Title */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <h1 style={{ fontSize: 24, fontWeight: 800, color: '#0F172A', margin: 0 }}>
          Tài khoản
        </h1>
      </div>

      {/* Card 1: Thông tin người dùng */}
      <div className="profile-card">
        <div className="profile-card-header">
          <div className="profile-card-title">Thông tin người dùng</div>
          <button
            type="button"
            onClick={() => setShowEditModal(true)}
            style={{
              padding: '6px 16px',
              borderRadius: 'var(--radius-pill)',
              border: '1px solid #CBD5E1',
              backgroundColor: '#FFFFFF',
              color: '#334155',
              fontSize: 13,
              fontWeight: 700,
              cursor: 'pointer',
              transition: 'all 0.15s ease',
            }}
          >
            Chỉnh sửa
          </button>
        </div>

        <div className="profile-info-grid">
          {/* Row 1 */}
          <div className="profile-info-item">
            <span className="profile-info-label">Tên hiển thị</span>
            <span className="profile-info-value">{userProfile.fullName}</span>
          </div>

          <div className="profile-info-item">
            <span className="profile-info-label">Tên đăng nhập</span>
            <span className="profile-info-value" style={{ fontFamily: 'var(--font-mono)' }}>
              {userProfile.userName}
            </span>
          </div>

          <div className="profile-info-item">
            <span className="profile-info-label">Vai trò</span>
            <span className="profile-info-value">{userProfile.role}</span>
          </div>

          {/* Row 2 */}
          <div className="profile-info-item">
            <span className="profile-info-label">Điện thoại</span>
            <span
              className={`profile-info-value ${!userProfile.phone ? 'muted' : ''}`}
              style={{ fontFamily: 'var(--font-mono)' }}
            >
              {userProfile.phone || 'Chưa cập nhật'}
            </span>
          </div>

          <div className="profile-info-item">
            <span className="profile-info-label">Email</span>
            <span
              className={`profile-info-value ${!userProfile.email ? 'muted' : ''}`}
            >
              {userProfile.email || 'Chưa cập nhật'}
            </span>
          </div>

          <div className="profile-info-item">
            <span className="profile-info-label">Địa chỉ cửa hàng</span>
            <span
              className={`profile-info-value ${!userProfile.address ? 'muted' : ''}`}
            >
              {userProfile.address || 'Chưa cập nhật'}
            </span>
          </div>
        </div>
      </div>

      {/* Card 2: Đăng nhập và bảo mật */}
      <div className="profile-card">
        <div className="profile-card-header">
          <div className="profile-card-title">Đăng nhập và bảo mật</div>
        </div>

        {/* Row 1: Mật khẩu */}
        <div className="security-row">
          <div className="security-row-left">
            <div
              style={{
                width: 38,
                height: 38,
                borderRadius: '50%',
                backgroundColor: '#F1F5F9',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <KeyRound size={18} color="#334155" strokeWidth={2} />
            </div>
            <div>
              <div className="security-row-title">Mật khẩu</div>
              <div className="security-row-desc">
                Để bảo mật tài khoản tốt hơn, hãy sử dụng mật khẩu mạnh và thay đổi định kỳ 6 tháng/lần.
                MT-GRMS sẽ giữ phiên làm việc hiện tại và tự động hủy các phiên đăng nhập cũ trên tất cả thiết bị khác sau khi đổi mật khẩu thành công.
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowPasswordModal(true)}
            style={{
              padding: '8px 18px',
              borderRadius: 'var(--radius-pill)',
              border: '1px solid #CBD5E1',
              backgroundColor: '#FFFFFF',
              color: '#334155',
              fontSize: 13,
              fontWeight: 700,
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            Đổi mật khẩu
          </button>
        </div>

        {/* Row 2: Xác thực 2 lớp */}
        <div className="security-row">
          <div className="security-row-left">
            <div
              style={{
                width: 38,
                height: 38,
                borderRadius: '50%',
                backgroundColor: '#F1F5F9',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <ShieldCheck size={18} color="#334155" strokeWidth={2} />
            </div>
            <div>
              <div className="security-row-title">
                <span>Xác thực 2 lớp cho tài khoản của bạn</span>
                <span
                  title="Khi kích hoạt, mỗi lần đăng nhập sẽ yêu cầu mã OTP bảo mật gửi về Email của bạn."
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: 16,
                    height: 16,
                    borderRadius: '50%',
                    backgroundColor: '#E2E8F0',
                    fontSize: 10,
                    fontWeight: 700,
                    color: '#64748B',
                    cursor: 'help',
                  }}
                >
                  i
                </span>
              </div>
              <div className="security-row-desc">
                Yêu cầu mã xác thực Email OTP khi bạn đăng nhập.
              </div>
            </div>
          </div>

          {/* Toggle Switch */}
          <button
            type="button"
            role="switch"
            aria-checked={userProfile.isTwoFactorEnabled}
            onClick={handleToggle2FA}
            disabled={isTwoFactorLoading}
            style={{
              width: 48,
              height: 26,
              borderRadius: 'var(--radius-pill)',
              backgroundColor: userProfile.isTwoFactorEnabled ? '#0066FF' : '#CBD5E1',
              border: 'none',
              cursor: 'pointer',
              position: 'relative',
              transition: 'background-color 0.2s ease',
              padding: 0,
              flexShrink: 0,
            }}
          >
            <span
              style={{
                position: 'absolute',
                top: 3,
                left: userProfile.isTwoFactorEnabled ? 25 : 3,
                width: 20,
                height: 20,
                borderRadius: '50%',
                backgroundColor: '#FFFFFF',
                boxShadow: '0 2px 4px rgba(0,0,0,0.2)',
                transition: 'left 0.2s ease',
              }}
            />
          </button>
        </div>
      </div>

      {/* Modals */}
      {showEditModal && (
        <EditProfileModal
          userProfile={userProfile}
          onClose={() => setShowEditModal(false)}
          onSave={async (updated) => {
            await onUpdateProfile(updated);
            showToast('Đã cập nhật thông tin cá nhân thành công!');
          }}
        />
      )}

      {showPasswordModal && (
        <ChangePasswordModal
          onClose={() => setShowPasswordModal(false)}
          onSuccess={() => {
            showToast('Đổi mật khẩu thành công!');
          }}
        />
      )}
    </div>
  );
};
