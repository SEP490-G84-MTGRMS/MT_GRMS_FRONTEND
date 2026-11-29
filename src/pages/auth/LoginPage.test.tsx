// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { authService } from '../../features/auth/authService';
import { ApiError, UserRoleEnum } from '../../features/auth/authTypes';
import { useAuthStore } from '../../stores/useAuthStore';
import { LoginPage } from './LoginPage';

const owner = { id: 'owner', tenantId: 'tenant', email: 'owner@example.com', fullName: 'Owner', role: UserRoleEnum.STORE_OWNER };

function openLogin() {
  render(
    <MemoryRouter initialEntries={['/auth/login']}>
      <Routes>
        <Route path="/auth/login" element={<LoginPage />} />
        <Route path="/store-owner/dashboard" element={<h1>Dashboard</h1>} />
      </Routes>
    </MemoryRouter>,
  );
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  useAuthStore.getState().setAuth(null);
});

it('opens the dashboard for a verified cookie session without a cached user', async () => {
  vi.spyOn(authService, 'getMe').mockResolvedValue(owner);
  openLogin();
  expect(screen.queryByRole('heading', { name: 'Đăng nhập' })).toBeNull();
  await screen.findByRole('heading', { name: 'Dashboard' });
  expect(useAuthStore.getState().user?.id).toBe(owner.id);
});

it('shows the form when the session is rejected even with a cached user', async () => {
  useAuthStore.getState().setAuth(owner);
  vi.spyOn(authService, 'getMe').mockRejectedValue(new ApiError(401, 'Expired'));
  openLogin();
  await screen.findByRole('heading', { name: 'Đăng nhập' });
  expect(useAuthStore.getState().user).toBeNull();
});
