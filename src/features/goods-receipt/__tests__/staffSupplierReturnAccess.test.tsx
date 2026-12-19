import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { SupplierReturnCreatePage } from '../pages/SupplierReturnCreatePage';
import { GoodsReceiptReturnListPage } from '../pages/GoodsReceiptReturnListPage';

const mocks = vi.hoisted(() => ({
  session: { user: { role: 'STAFF', branchId: 'assigned-branch' } },
  getBranches: vi.fn(),
  getSuppliers: vi.fn(),
  getReturns: vi.fn(),
  getReturnById: vi.fn(),
  getReturnableStocks: vi.fn(),
}));

vi.mock('../../../stores/useAuthStore', () => ({
  useAuthStore: (selector: (state: typeof mocks.session) => unknown) => selector(mocks.session),
}));
vi.mock('../../../hooks/useBranchScope', () => ({
  useBranchScope: () => ({
    isEmployee: mocks.session.user.role === 'STAFF',
    scopedBranchIdOrAll: mocks.session.user.role === 'STAFF' ? mocks.session.user.branchId : 'ALL',
    lockedBranchId: mocks.session.user.role === 'STAFF' ? mocks.session.user.branchId : '',
  }),
}));
vi.mock('../../purchase-order/api/branchApi', () => ({ branchApi: { getBranches: mocks.getBranches } }));
vi.mock('../../supplier/api/supplierApi', () => ({ supplierApi: { getSuppliers: mocks.getSuppliers } }));
vi.mock('../api/goodsReceiptReturnApi', () => ({
  goodsReceiptReturnApi: {
    getReturns: mocks.getReturns,
    getReturnById: mocks.getReturnById,
    getReturnableStocks: mocks.getReturnableStocks,
  },
}));
vi.mock('../../admin/components', () => ({ AdminToast: () => null }));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.session.user = { role: 'STAFF', branchId: 'assigned-branch' };
  mocks.getBranches.mockResolvedValue({ items: [
    { id: 'other-branch', code: 'B2', name: 'Other branch' },
    { id: 'assigned-branch', code: 'B1', name: 'Assigned branch' },
  ] });
  mocks.getSuppliers.mockResolvedValue({ items: [] });
  mocks.getReturns.mockResolvedValue({ items: [], totalItems: 0 });
  mocks.getReturnableStocks.mockResolvedValue([]);
  mocks.getReturnById.mockResolvedValue({
    id: 'return-1', code: 'RTV-1', goodsReceiptId: 'receipt-1', goodsReceiptCode: 'GRN-1',
    totalReturnAmount: 100, refundAmount: 0, createdAt: '2026-12-18T00:00:00Z', lines: [],
  });
});
afterEach(cleanup);

function renderCreate() {
  return render(
    <MemoryRouter initialEntries={['/employee/supplier-returns/create?role=store_owner&branch=other-branch']}>
      <Routes>
        <Route path="/employee/supplier-returns/create" element={<SupplierReturnCreatePage defaultRole="employee" />} />
        <Route path="/employee/supplier-returns" element={<div>Staff returns list</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('supplier return create branch access', () => {
  it('locks STAFF to the assigned branch despite URL overrides', async () => {
    const { container } = renderCreate();
    await waitFor(() => expect(container.querySelector('option[value="assigned-branch"]')).not.toBeNull());
    const selector = container.querySelector('option[value="assigned-branch"]')!.closest('select')!;
    expect(selector.value).toBe('assigned-branch');
    expect(selector.disabled).toBe(true);
    expect(container.querySelector('option[value="other-branch"]')).toBeNull();
  });

  it('never falls back to another branch when the staff assignment is missing', async () => {
    mocks.session.user.branchId = '';
    const { container } = renderCreate();
    await waitFor(() => expect(mocks.getBranches).toHaveBeenCalled());
    expect(container.querySelector('option[value="other-branch"]')).toBeNull();
    expect(mocks.getReturnableStocks).not.toHaveBeenCalled();
  });

  it('returns to the employee supplier return list', async () => {
    renderCreate();
    await waitFor(() => expect(mocks.getBranches).toHaveBeenCalled());
    fireEvent.click(screen.getByTitle('Quay lại danh sách phiếu trả hàng nhà cung cấp'));
    expect(screen.getByText('Staff returns list')).toBeTruthy();
  });
});

function renderList(portal = '/employee', detail = false) {
  return render(
    <MemoryRouter initialEntries={[`${portal}/supplier-returns${detail ? '/return-1' : ''}`]}>
      <Routes>
        <Route path={`${portal}/supplier-returns`} element={<GoodsReceiptReturnListPage defaultRole={portal === '/employee' ? 'employee' : 'store_owner'} />} />
        <Route path={`${portal}/supplier-returns/:id`} element={<GoodsReceiptReturnListPage defaultRole={portal === '/employee' ? 'employee' : 'store_owner'} />} />
        <Route path={`${portal}/supplier-returns/create`} element={<div>Create destination</div>} />
        <Route path={`${portal}/goods-receipts/:id`} element={<div>Receipt destination</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('supplier return list navigation', () => {
  it('requests only the staff branch and opens the employee create form', async () => {
    renderList();
    await waitFor(() => expect(mocks.getReturns).toHaveBeenCalledWith(expect.objectContaining({ branchId: 'assigned-branch' })));
    fireEvent.click(screen.getByRole('button', { name: 'Lập phiếu trả hàng' }));
    expect(screen.getByText('Create destination')).toBeTruthy();
  });

  it('opens the linked receipt inside the employee portal', async () => {
    renderList('/employee', true);
    fireEvent.click(await screen.findByRole('button', { name: 'GRN-1' }));
    expect(screen.getByText('Receipt destination')).toBeTruthy();
  });

  it('closes a detail URL back to the employee list', async () => {
    renderList('/employee', true);
    await screen.findByRole('button', { name: 'GRN-1' });
    fireEvent.click(screen.getByTitle('Đóng (ESC)'));
    await waitFor(() => expect(screen.queryByTitle('Đóng (ESC)')).toBeNull());
    expect(screen.getByRole('button', { name: 'Lập phiếu trả hàng' })).toBeTruthy();
  });

  it('preserves the owner create destination', async () => {
    mocks.session.user.role = 'STORE_OWNER';
    renderList('/store-owner');
    await waitFor(() => expect(mocks.getReturns).toHaveBeenCalled());
    fireEvent.click(screen.getByRole('button', { name: 'Lập phiếu trả hàng' }));
    expect(screen.getByText('Create destination')).toBeTruthy();
  });
});
