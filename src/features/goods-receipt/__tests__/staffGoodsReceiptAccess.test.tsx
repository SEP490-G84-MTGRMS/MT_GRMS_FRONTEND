import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, renderHook, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { useGoodsReceiptAccess } from '../hooks/useGoodsReceiptAccess';
import { StaffGoodsReceiptRedirect } from '../components/StaffGoodsReceiptRedirect';

const session = vi.hoisted(() => ({
  isAuthenticated: true,
  user: { role: 'STAFF', branchId: 'assigned-branch', isAdmin: false },
}));

vi.mock('../../../stores/useAuthStore', () => ({
  useAuthStore: (selector?: (state: typeof session) => unknown) =>
    selector ? selector(session) : session,
}));

afterEach(() => {
  cleanup();
  session.isAuthenticated = true;
  session.user = { role: 'STAFF', branchId: 'assigned-branch', isAdmin: false };
});

describe('goods receipt staff access', () => {
  it('uses the assigned branch when opening create directly without query parameters', () => {
    const { result } = renderHook(() => useGoodsReceiptAccess('employee', new URLSearchParams()));
    expect(result.current).toEqual({ isStaff: true, role: 'employee', employeeBranchId: 'assigned-branch' });
  });

  it('ignores role and branch overrides in the URL for STAFF', () => {
    const query = new URLSearchParams('role=store_owner&branch=another-branch');
    const { result } = renderHook(() => useGoodsReceiptAccess('store_owner', query));
    expect(result.current).toEqual({ isStaff: true, role: 'employee', employeeBranchId: 'assigned-branch' });
  });

  it('does not fall back to a URL branch when the staff assignment is missing', () => {
    session.user.branchId = '';
    const { result } = renderHook(() => useGoodsReceiptAccess('employee', new URLSearchParams('branch=another-branch')));
    expect(result.current.employeeBranchId).toBe('');
  });

  it('preserves the owner form mode', () => {
    session.user.role = 'STORE_OWNER';
    const { result } = renderHook(() => useGoodsReceiptAccess('store_owner', new URLSearchParams()));
    expect(result.current).toEqual({ isStaff: false, role: 'store_owner', employeeBranchId: '' });
  });
});

function renderEntry(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/store-owner/*" element={
          <StaffGoodsReceiptRedirect><div>Owner layout guard</div></StaffGoodsReceiptRedirect>
        } />
        <Route path="/employee/goods-receipts/create" element={<div>Staff create form</div>} />
        <Route path="/employee/supplier-returns/create" element={<div>Staff supplier return form</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('staff entry through the owner create URL', () => {
  it('redirects STAFF to the employee form and discards query overrides', () => {
    renderEntry('/store-owner/goods-receipts/create?role=store_owner&branch=another-branch');
    expect(screen.getByText('Staff create form')).toBeTruthy();
    expect(screen.queryByText('Owner layout guard')).toBeNull();
  });

  it.each(['/store-owner/dashboard', '/store-owner/goods-receipts', '/store-owner/goods-receipts/receipt-1/edit'])
    ('keeps the owner guard for %s', (path) => {
      renderEntry(path);
      expect(screen.getByText('Owner layout guard')).toBeTruthy();
      expect(screen.queryByText('Staff create form')).toBeNull();
    });

  it('keeps owners on their original layout', () => {
    session.user.role = 'STORE_OWNER';
    renderEntry('/store-owner/goods-receipts/create');
    expect(screen.getByText('Owner layout guard')).toBeTruthy();
  });

  it('keeps unauthenticated visitors on the existing login guard', () => {
    session.isAuthenticated = false;
    renderEntry('/store-owner/goods-receipts/create');
    expect(screen.getByText('Owner layout guard')).toBeTruthy();
  });

  it('redirects STAFF from the supplier return create URL', () => {
    renderEntry('/store-owner/supplier-returns/create?role=store_owner&branch=another-branch');
    expect(screen.getByText('Staff supplier return form')).toBeTruthy();
    expect(screen.queryByText('Owner layout guard')).toBeNull();
  });

  it.each(['/store-owner/supplier-returns', '/store-owner/supplier-returns/return-1'])
    ('keeps the owner guard for %s', (path) => {
      renderEntry(path);
      expect(screen.getByText('Owner layout guard')).toBeTruthy();
    });

  it('keeps owners on the original supplier return create URL', () => {
    session.user.role = 'STORE_OWNER';
    renderEntry('/store-owner/supplier-returns/create');
    expect(screen.getByText('Owner layout guard')).toBeTruthy();
  });
});
