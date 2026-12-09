// src/pages/store/AccountManagementPage.tsx
import { useState, useEffect, type FC } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { INITIAL_USER_PROFILE, type UserProfile } from './storeData';
import { AccountProfileTab } from './components/AccountProfileTab';
import { storeApi } from './api/storeApi';
import { authService } from '../../features/auth/authService';
import { useAuthStore } from '../../stores/useAuthStore';

function buildInitialProfile(
  authUser: ReturnType<typeof useAuthStore.getState>['user'],
): UserProfile {
  if (!authUser) {
    return INITIAL_USER_PROFILE;
  }

  return {
    ...INITIAL_USER_PROFILE,
    userId: authUser.id,
    fullName: authUser.fullName || '',
    userName: authUser.phone || authUser.email || '',
    role: authUser.role || '',
    phone: authUser.phone || '',
    email: authUser.email || '',
  };
}

export const AccountManagementPage: FC = () => {
  const [searchParams] = useSearchParams();
  const { user: authUser } = useAuthStore();
  const [userProfile, setUserProfile] = useState<UserProfile>(() =>
    buildInitialProfile(authUser),
  );

  const tabParam = searchParams.get('tab');

  useEffect(() => {
    if (tabParam === 'wallet' || tabParam === 'terms') {
      return;
    }

    let active = true;
    const fetchAccountData = async () => {
      const [storeRes, meRes, twoFactorRes] = await Promise.allSettled([
        storeApi.getStoreInfo(),
        authService.getMe(),
        authService.getTwoFactorStatus(),
      ]);
      if (!active) return;

      let loadedStore = null;
      if (storeRes.status === 'fulfilled' && storeRes.value.success && storeRes.value.data) {
        loadedStore = storeRes.value.data;
      }

      if (meRes.status === 'fulfilled' && meRes.value) {
        const me = meRes.value;
        setUserProfile((prev) => ({
          ...prev,
          userId: me.id,
          fullName: me.fullName || '',
          userName: me.phone || me.email || prev.userName,
          role: me.role || prev.role,
          phone: me.phone || loadedStore?.hotline || '',
          email: me.email || '',
          address: loadedStore?.address || '',
        }));
      }

      if (twoFactorRes.status === 'fulfilled' && twoFactorRes.value) {
        setUserProfile((prev) => ({
          ...prev,
          isTwoFactorEnabled: Boolean(twoFactorRes.value.enabled),
        }));
      }
    };

    void fetchAccountData();
    return () => {
      active = false;
    };
  }, [tabParam]);

  if (tabParam === 'wallet') {
    return <Navigate to="/store-owner/subscriptions?tab=wallet" replace />;
  }

  if (tabParam === 'terms') {
    return <Navigate to="/store-owner/subscriptions?tab=terms" replace />;
  }

  const handleUpdateUserProfile = async (updated: Partial<UserProfile>) => {
    if (updated.fullName !== undefined || updated.phone !== undefined) {
      const saved = await authService.updateProfile({
        fullName: (updated.fullName ?? userProfile.fullName).trim(),
        phone: updated.phone ?? userProfile.phone,
      });
      setUserProfile((prev) => ({
        ...prev,
        fullName: saved.fullName,
        phone: saved.phone || updated.phone || prev.phone,
        userName: saved.phone || saved.email || prev.userName,
      }));
      useAuthStore.getState().updateUser({
        fullName: saved.fullName,
        phone: saved.phone || updated.phone,
      });
      return;
    }

    setUserProfile((prev) => ({ ...prev, ...updated }));
  };

  return (
    <div style={{ width: '100%', maxWidth: 1000, margin: '0 auto' }}>
      <AccountProfileTab
        userProfile={userProfile}
        onUpdateProfile={handleUpdateUserProfile}
      />
    </div>
  );
};

export default AccountManagementPage;
