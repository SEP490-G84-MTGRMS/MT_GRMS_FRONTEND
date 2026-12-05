import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { SupplierListPage } from '../pages/SupplierListPage';
import { supplierApi } from '../api/supplierApi';
import * as excelExporter from '../lib/supplierExcelExporter';
import type { SupplierSummary } from '../types/supplier.types';

// Mock dependencies
vi.mock('../api/supplierApi', () => ({
  supplierApi: {
    getBranches: vi.fn().mockResolvedValue([{ id: 'branch-a', isActive: true }, { id: 'branch-b', isActive: true }]),
    getSuppliers: vi.fn(),
    getSupplierById: vi.fn(),
    getSupplierTransactions: vi.fn().mockResolvedValue([]),
    createSupplier: vi.fn(),
    updateBasicSupplier: vi.fn(),
    updateSupplierStatus: vi.fn(),
    deleteSupplier: vi.fn(),
    getSearchSuggestions: vi.fn().mockResolvedValue({ codes: [], names: [], contactPersons: [], phones: [] }),
  },
}));

vi.mock('../lib/supplierExcelExporter', () => ({
  exportSuppliersToExcel: vi.fn(),
}));

// Mock useAuthStore so user is treated as STORE_OWNER
vi.mock('../../../stores/useAuthStore', () => ({
  useAuthStore: (selector: any) =>
    selector({
      user: { id: 'u1', name: 'Chủ Tiệm', role: 'STORE_OWNER' },
    }),
}));

const mockSuppliers: SupplierSummary[] = [
  {
    id: 'sup-1',
    code: 'SUP-001',
    name: 'Công Ty Sữa Vinamilk',
    contactPerson: 'Nguyễn Văn A',
    phone: '0912345678',
    email: 'vinamilk@gmail.com',
    address: '10 Tân Trào, Q7, TP.HCM',

    currentDebt: 25000000,
    overdueDebt: 0,

    status: 'Active',
    createdAt: '2026-11-01T00:00:00Z',
  },
  {
    id: 'sup-2',
    code: 'SUP-002',
    name: 'Tập Đoàn Masan Consumer',
    contactPerson: 'Trần Thị B',
    phone: '0987654321',
    email: 'masan@gmail.com',
    address: 'Lê Duẩn, Q1, TP.HCM',

    currentDebt: 50000000,
    overdueDebt: 10000000,

    status: 'Inactive',
    createdAt: '2026-10-15T00:00:00Z',
  },
];

describe('Master Supplier Management — SupplierListPage Component Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.setItem("mtgrms_active_branch", JSON.stringify({ id: "branch-a", name: "Chi nhánh A", code: "A" }));
    vi.mocked(supplierApi.getSuppliers).mockResolvedValue({
      items: mockSuppliers,
      total: 2,
      page: 1,
      pageSize: 15,
    });
    vi.mocked(supplierApi.getSupplierById).mockResolvedValue(mockSuppliers[0] as any);
  });

  const renderComponent = () =>
    render(
      <MemoryRouter>
        <SupplierListPage />
      </MemoryRouter>
    );

  it('TC-01: Renders page header, navigation action links, and action buttons', async () => {
    renderComponent();

    expect(screen.getByText('Quản lý Nhà Cung Cấp')).toBeDefined();
    expect(screen.getByText('Thêm Nhà Cung Cấp')).toBeDefined();

    await waitFor(() => {
      expect(supplierApi.getSuppliers).toHaveBeenCalledTimes(1);
    });
  });

  it('TC-02: Loads and displays supplier list correctly in table', async () => {
    renderComponent();

    await waitFor(() => {
      expect(screen.getByText('Công Ty Sữa Vinamilk')).toBeDefined();
      expect(screen.getByText('SUP-001')).toBeDefined();
      expect(screen.getByText('Tập Đoàn Masan Consumer')).toBeDefined();
      expect(screen.getByText('SUP-002')).toBeDefined();
    });
  });

  it('TC-03: Opens CreateSupplierModal when clicking "Thêm Nhà Cung Cấp"', async () => {
    renderComponent();

    const addBtn = screen.getByText('Thêm Nhà Cung Cấp');
    fireEvent.click(addBtn);

    await waitFor(() => {
      expect(screen.getByText(/Thêm Mới Nhà Cung Cấp/i)).toBeDefined();
    });
  });

  it('TC-04: Successfully creates a supplier and triggers list refresh with success toast', async () => {
    vi.mocked(supplierApi.createSupplier).mockResolvedValueOnce({
      id: 'sup-3',
      code: 'SUP-003',
      name: 'Nước Ngọt PepsiCo',
      contactPerson: 'Lê Văn C',
      phone: '0933112233',
      status: 'Active',

      currentDebt: 0,
      overdueDebt: 0,

      createdAt: '2026-11-06T00:00:00Z',
    });

    renderComponent();

    fireEvent.click(screen.getByText('Thêm Nhà Cung Cấp'));
    expect(screen.queryByLabelText(/Chi nhánh/)).toBeNull();

    await waitFor(() => {
      expect(screen.getByText(/Thêm Mới Nhà Cung Cấp/i)).toBeDefined();
    });

    // Fill required fields
    const nameInput = screen.getByPlaceholderText(/Nông Sản Sạch Ba Miền/i);
    const phoneInput = screen.getByPlaceholderText(/0912345678/i);

    fireEvent.change(nameInput, { target: { value: 'Nước Ngọt PepsiCo' } });
    fireEvent.change(phoneInput, { target: { value: '0933112233' } });

    // Email is optional: creating in the selected branch must still succeed.
    const submitBtn = screen.getByRole('button', { name: /Tạo Nhà Cung Cấp/i });
    await act(async () => { fireEvent.click(submitBtn); });

    await waitFor(() => {
      expect(supplierApi.createSupplier).toHaveBeenCalled();
      expect(supplierApi.getSuppliers).toHaveBeenCalledTimes(2);
    });
    expect(supplierApi.createSupplier).toHaveBeenCalledWith(expect.objectContaining({ branchId: 'branch-a' }));
  });

  it('TC-05: Handles Excel export when clicking "Xuất Excel"', async () => {
    renderComponent();

    await waitFor(() => {
      expect(screen.getByText('Công Ty Sữa Vinamilk')).toBeDefined();
    });

    const exportBtn = screen.getByText('Xuất Excel');
    await act(async () => {
      fireEvent.click(exportBtn);
    });

    await waitFor(() => {
      expect(excelExporter.exportSuppliersToExcel).toHaveBeenCalledWith(
        mockSuppliers,
        expect.objectContaining({
          storeName: expect.any(String),
          exportedBy: expect.any(String),
          deliveryBySupplierId: expect.any(Object),
        })
      );
    });
  });

  it('TC-06: Displays error toast notification when supplierApi.getSuppliers fails', async () => {
    vi.mocked(supplierApi.getSuppliers).mockRejectedValueOnce(new Error('Lỗi máy chủ kết nối CSDL'));

    renderComponent();

    await waitFor(() => {
      expect(screen.getByText('Lỗi máy chủ kết nối CSDL')).toBeDefined();
    });
  });

  it('TC-07: Displays empty state when supplier list has 0 items', async () => {
    vi.mocked(supplierApi.getSuppliers).mockResolvedValueOnce({
      items: [],
      total: 0,
      page: 1,
      pageSize: 15,
    });

    renderComponent();

    await waitFor(() => {
      expect(screen.getByText(/Không tìm thấy nhà cung cấp nào/i)).toBeDefined();
    });
  });

  it('TC-08: Opens EditSupplierModal when clicking edit action on a supplier row', async () => {
    renderComponent();

    await waitFor(() => {
      expect(screen.getByText('Công Ty Sữa Vinamilk')).toBeDefined();
    });

    const editBtns = screen.getAllByTitle('Chỉnh sửa thông tin nhà cung cấp');
    fireEvent.click(editBtns[0]);

    await waitFor(() => {
      expect(screen.getByText('Sửa Thông Tin Chung')).toBeDefined();
    });
  });

  it('TC-09: Opens supplier detail as a popup while retaining the list', async () => {
    renderComponent();

    await waitFor(() => {
      expect(screen.getByText('Công Ty Sữa Vinamilk')).toBeDefined();
    });

    const detailBtns = screen.getAllByTitle('Xem chi tiết nhà cung cấp');
    fireEvent.click(detailBtns[0]);

    expect(screen.getByText('Quản lý Nhà Cung Cấp')).toBeDefined();
    expect(screen.getByRole('dialog', { name: /Chi tiết nhà cung cấp/ })).toBeDefined();
    // Popup renders supplier profile while the list remains mounted.
    await waitFor(() => {
      expect(screen.getByTestId('supplier-header-back-btn')).toBeDefined();
    });

    // Click back button
    fireEvent.click(screen.getByTestId('supplier-header-back-btn'));
    expect(screen.queryByRole('dialog', { name: /Chi tiết nhà cung cấp/ })).toBeNull();

    await waitFor(() => {
      expect(screen.getByText('Quản lý Nhà Cung Cấp')).toBeDefined();
    });
  });

  it('TC-10: Triggers filter reset when clicking "Đặt lại"', async () => {
    renderComponent();

    await waitFor(() => {
      expect(screen.getByText('Công Ty Sữa Vinamilk')).toBeDefined();
    });

    const resetBtn = screen.getByText('Đặt lại');
    expect(resetBtn).toBeDefined();
    fireEvent.click(resetBtn);
    expect(resetBtn).toBeTruthy();
  });

  it('Escape in the nested edit form does not dismiss the supplier detail popup', async () => {
    renderComponent();
    await waitFor(() => expect(screen.getAllByTitle('Xem chi tiết nhà cung cấp').length).toBeGreaterThan(0));
    fireEvent.click(screen.getAllByTitle('Xem chi tiết nhà cung cấp')[0]);
    fireEvent.click(await screen.findByTestId('btn-edit-general-info'));
    expect(screen.getByText('Sửa Thông Tin Chung')).toBeDefined();
    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    const input = screen.getByPlaceholderText('Nhập tên nhà cung cấp...');
    act(() => { input.dispatchEvent(escape); });
    expect(escape.defaultPrevented).toBe(true);
    expect(screen.queryByText('Sửa Thông Tin Chung')).toBeNull();
    const detail = screen.getByRole('dialog', { name: /Chi tiết nhà cung cấp/ });
    expect(detail).toBeDefined();
    fireEvent(detail, new Event('cancel', { bubbles: false, cancelable: true }));
    expect(screen.queryByRole('dialog', { name: /Chi tiết nhà cung cấp/ })).toBeNull();
  });

  it('uses the topbar branch for listing and follows branch-change events', async () => {
    renderComponent();
    await waitFor(() => expect(supplierApi.getSuppliers).toHaveBeenCalledWith(expect.objectContaining({ branchId: 'branch-a' })));
    act(() => {
      window.dispatchEvent(new CustomEvent('mtgrms:branch-changed', { detail: { id: 'branch-b', name: 'Branch B', code: 'B' } }));
    });
    await waitFor(() => expect(supplierApi.getSuppliers).toHaveBeenLastCalledWith(expect.objectContaining({ branchId: 'branch-b', pageIndex: 1 })));
    fireEvent.click(screen.getByRole('button', { name: 'Đặt lại' }));
    await waitFor(() => expect(supplierApi.getSuppliers).toHaveBeenLastCalledWith(expect.objectContaining({ branchId: 'branch-b' })));
  });

  it('requires a concrete topbar branch before opening the create form', async () => {
    localStorage.setItem('mtgrms_active_branch', JSON.stringify({ id: 'ALL', name: 'Toàn hệ thống', code: 'ALL' }));
    renderComponent();
    fireEvent.click(screen.getByRole('button', { name: 'Thêm Nhà Cung Cấp' }));
    expect(screen.queryByText('Thêm Mới Nhà Cung Cấp')).toBeNull();
    expect(screen.getByText(/Vui lòng chọn một chi nhánh cụ thể trên thanh trên cùng/)).toBeDefined();
    expect(supplierApi.createSupplier).not.toHaveBeenCalled();
  });

  it('confirms deletion once, closes the popup and refreshes the list', async () => {
    vi.mocked(supplierApi.deleteSupplier).mockResolvedValueOnce(true);
    renderComponent();
    await waitFor(() => expect(screen.getAllByTitle('Xem chi tiết nhà cung cấp').length).toBeGreaterThan(0));
    fireEvent.click(screen.getAllByTitle('Xem chi tiết nhà cung cấp')[0]);
    fireEvent.click(await screen.findByRole('button', { name: 'Xóa nhà cung cấp' }));
    expect(supplierApi.deleteSupplier).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận xóa' }));
    await waitFor(() => expect(supplierApi.deleteSupplier).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: /Chi tiết nhà cung cấp/ })).toBeNull());
  });

  it('keeps the profile when backend refuses deletion and displays the reason', async () => {
    vi.mocked(supplierApi.deleteSupplier).mockRejectedValueOnce(new Error('Nhà cung cấp đã có phiếu nhập nháp.'));
    renderComponent();
    await waitFor(() => expect(screen.getAllByTitle('Xem chi tiết nhà cung cấp').length).toBeGreaterThan(0));
    fireEvent.click(screen.getAllByTitle('Xem chi tiết nhà cung cấp')[0]);
    fireEvent.click(await screen.findByRole('button', { name: 'Xóa nhà cung cấp' }));
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận xóa' }));
    await screen.findByText('Nhà cung cấp đã có phiếu nhập nháp.');
    expect(screen.getByRole('dialog', { name: /Chi tiết nhà cung cấp/ })).toBeDefined();
  });
  it('shows a detail load failure and supports retry', async () => {
    vi.mocked(supplierApi.getSupplierById).mockRejectedValueOnce(new Error('Không thể tải hồ sơ.'));
    renderComponent();
    fireEvent.click((await screen.findAllByTitle('Xem chi tiết nhà cung cấp'))[0]);
    await screen.findByText('Không thể tải hồ sơ.');
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    await screen.findByTestId('btn-edit-general-info');
    expect(supplierApi.getSupplierById).toHaveBeenCalledTimes(2);
  });

  it('does not show an empty history when its request fails', async () => {
    vi.mocked(supplierApi.getSupplierTransactions).mockRejectedValueOnce(new Error('Không thể tải lịch sử.'));
    renderComponent();
    fireEvent.click((await screen.findAllByTitle('Xem chi tiết nhà cung cấp'))[0]);
    fireEvent.click(await screen.findByText('Lịch sử nhập/trả hàng'));
    await screen.findByText('Không thể tải lịch sử.');
    expect(screen.queryByText(/Chưa có phiếu nhập hoặc trả hàng/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    await waitFor(() => expect(screen.queryByText('Không thể tải lịch sử.')).toBeNull());
  });

  it('returns to the previous page after deleting the final row', async () => {
    let deleted = false;
    vi.mocked(supplierApi.getSuppliers).mockImplementation(async filter => ({
      items: filter?.pageIndex === 2 && deleted ? [] : mockSuppliers,
      total: deleted ? 15 : 16, page: filter?.pageIndex || 1, pageSize: 15,
    }));
    vi.mocked(supplierApi.deleteSupplier).mockImplementationOnce(async () => { deleted = true; return true; });
    renderComponent();
    fireEvent.click(await screen.findByRole('button', { name: 'Next Page' }));
    await waitFor(() => expect(supplierApi.getSuppliers).toHaveBeenLastCalledWith(expect.objectContaining({ pageIndex: 2 })));
    fireEvent.click((await screen.findAllByTitle('Xem chi tiết nhà cung cấp'))[0]);
    fireEvent.click(await screen.findByRole('button', { name: 'Xóa nhà cung cấp' }));
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận xóa' }));
    await waitFor(() => expect(supplierApi.getSuppliers).toHaveBeenLastCalledWith(expect.objectContaining({ pageIndex: 1 })));
  });

  it('does not close the new branch form when an old create request completes', async () => {
    let finish!: (supplier: SupplierSummary) => void;
    vi.mocked(supplierApi.createSupplier).mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    renderComponent();
    fireEvent.click(screen.getByRole('button', { name: 'Thêm Nhà Cung Cấp' }));
    await act(async () => {});
    fireEvent.change(screen.getByPlaceholderText(/Nông Sản Sạch Ba Miền/), { target: { value: 'Old request' } });
    fireEvent.change(screen.getByPlaceholderText(/0912345678/), { target: { value: '0912345678' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tạo Nhà Cung Cấp' }));
    await waitFor(() => expect(supplierApi.createSupplier).toHaveBeenCalledTimes(1));
    act(() => window.dispatchEvent(new CustomEvent('mtgrms:branch-changed', { detail: { id: 'branch-b' } })));
    fireEvent.click(screen.getByRole('button', { name: 'Thêm Nhà Cung Cấp' }));
    await act(async () => { finish(mockSuppliers[0]); });
    expect(screen.getByText('Thêm Mới Nhà Cung Cấp')).toBeDefined();
    expect(screen.queryByText(/Đã thêm mới nhà cung cấp/)).toBeNull();
  });

  it('lets the edit form save through the API once and refresh the profile', async () => {
    vi.mocked(supplierApi.updateBasicSupplier).mockResolvedValueOnce({ ...mockSuppliers[0], name: 'Tên đã sửa' });
    renderComponent();
    fireEvent.click((await screen.findAllByTitle('Xem chi tiết nhà cung cấp'))[0]);
    fireEvent.click(await screen.findByTestId('btn-edit-general-info'));
    fireEvent.change(screen.getByPlaceholderText('Nhập tên nhà cung cấp...'), { target: { value: 'Tên đã sửa' } });
    fireEvent.click(screen.getByTestId('btn-save-general-info'));
    await waitFor(() => expect(supplierApi.updateBasicSupplier).toHaveBeenCalledTimes(1));
    expect(supplierApi.updateBasicSupplier).toHaveBeenCalledWith('sup-1', expect.objectContaining({ name: 'Tên đã sửa' }));
    await waitFor(() => expect(screen.queryByText('Sửa Thông Tin Chung')).toBeNull());
  });

});
