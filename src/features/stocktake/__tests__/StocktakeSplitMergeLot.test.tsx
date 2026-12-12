// @vitest-environment jsdom
import '@testing-library/jest-dom';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { StocktakeFormPage } from '../pages/StocktakeFormPage';
import { StocktakeListPage } from '../pages/StocktakeListPage';
import { StocktakeDetailPage } from '../pages/StocktakeDetailPage';
import { InventoryListPage } from '../../inventory/pages/InventoryListPage';
import { stocktakeApi } from '../api/stocktakeApi';
import { inventoryApi } from '../../inventory/api/inventoryApi';
import { supplierVisitApi } from '../../inventory/api/supplierVisitApi';
import { branchApi } from '../../purchase-order/api/branchApi';
import { productApi } from '../../product/api/productApi';
import * as lotExpand from '../utils/stocktakeLotExpand';
import { useAuthStore } from '../../../stores/useAuthStore';
import type { BatchItem } from '../../batch/types/batch.types';

const makeBatch = (overrides: Partial<BatchItem> = {}): BatchItem => ({
  id: 'bs-1',
  productId: 'prod-1',
  branchId: 'br-1',
  branchName: 'Chi nhánh chính',
  sku: 'NL-002',
  productName: 'Sữa đặc có đường ngôi sao',
  categoryName: '',
  supplierId: '',
  supplierName: '',
  batchCode: '20270306',
  mfgDate: '',
  rawExpiryDate: '2027-03-06T00:00:00',
  expiryDate: '06/03/2027',
  unit: 'hộp',
  stockUnit: 'hộp',
  purchaseToStockRate: 1,
  qtyInitial: 60,
  qtyCurrent: 60,
  costPrice: 20000,
  totalValuation: 1200000,
  status: 'Normal',
  daysLeft: 90,
  zoneArea: '',
  shelfLocation: '',
  originalGrnNo: '',
  movements: [],
  ...overrides,
});

const renderCreatePage = (preselectedBatches: BatchItem[]) =>
  render(
    <MemoryRouter
      initialEntries={[
        {
          pathname: '/store-owner/stocktakes/create',
          state: { branchId: 'br-1', preselectedBatches },
        },
      ]}
    >
      <Routes>
        <Route path="/store-owner/stocktakes/create" element={<StocktakeFormPage />} />
        <Route path="/store-owner/stocktakes" element={<div>Stocktake List</div>} />
      </Routes>
    </MemoryRouter>
  );

describe('StocktakeFormPage — UI labels, badges, button style & split/merge lots', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useAuthStore.setState({
      isAuthenticated: true,
      user: {
        id: 'usr-1',
        fullName: 'Chủ cửa hàng',
        email: 'owner@test.com',
        role: 'STORE_OWNER',
        tenantId: 'tenant-1',
        isAdmin: false,
      },
    });
    vi.spyOn(branchApi, 'getBranches').mockResolvedValue({
      items: [{ id: 'br-1', code: 'CN01', name: 'Chi nhánh chính', status: 'ACTIVE' }],
      totalItems: 1,
      page: 1,
      pageSize: 100,
      totalPages: 1,
    } as never);
    vi.spyOn(lotExpand, 'fetchBranchInventoryProducts').mockResolvedValue([]);
    vi.spyOn(productApi, 'getProductUnits').mockResolvedValue([]);
  });

  it('hiển thị trạng thái Khởi tạo, ẩn Chi nhánh kiểm & Lưu nháp, và đồng bộ bo góc nút modal Chọn sản phẩm', async () => {
    renderCreatePage([makeBatch({ qtyCurrent: 60 })]);

    await waitFor(() => {
      expect(screen.getByText('20270306')).toBeInTheDocument();
    });

    // Trạng thái khởi tạo khi chưa lưu & bỏ ô Chi nhánh kiểm (lấy tự động theo Topbar)
    expect(screen.getByText('Khởi tạo')).toBeInTheDocument();
    expect(screen.queryByText('Bản nháp (Lưu tạm)')).not.toBeInTheDocument();
    expect(screen.queryByText(/Chi nhánh kiểm/i)).not.toBeInTheDocument();

    // Không còn badge "Tự sinh khi lưu" và không còn nút "Lưu nháp"
    expect(screen.queryByText('Tự sinh khi lưu')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Lưu nháp/i })).not.toBeInTheDocument();

    // Header bảng không còn badge "X mặt hàng" và "X lệch"
    const tableHeading = screen.getByRole('heading', {
      name: /Danh sách mặt hàng kiểm đếm thực tế/i,
    });
    const headingWrap = tableHeading.parentElement!;
    expect(within(headingWrap).queryByText(/\d+\s+mặt hàng/i)).not.toBeInTheDocument();
    expect(within(headingWrap).queryByText(/\d+\s+lệch/i)).not.toBeInTheDocument();
    expect(headingWrap.querySelectorAll('span')).toHaveLength(0);

    // Nút Chọn sản phẩm trùng màu header (--blue-primary / #0f766e) & các nút trong modal bo góc 8px
    const pickProductBtn = screen.getByRole('button', { name: /Chọn sản phẩm/i });
    expect(pickProductBtn.style.backgroundColor).toBe('var(--blue-primary, #0f766e)');
    fireEvent.click(pickProductBtn);

    const addDialog = await screen.findByRole('dialog');
    expect(within(addDialog).getByRole('button', { name: /^Hủy$/i })).toHaveStyle({
      borderRadius: '8px',
    });
    expect(within(addDialog).getByRole('button', { name: /Thêm vào phiếu/i })).toHaveStyle({
      borderRadius: '8px',
    });
  });

  it('cho phép tách lô sang HSD mới, cộng dồn nếu trùng HSD anh em, và gộp lô mới xóa dòng tạm', async () => {
    renderCreatePage([makeBatch({ id: 'bs-1', qtyCurrent: 60, costPrice: 20000 })]);

    await waitFor(() => {
      expect(screen.getByText('20270306')).toBeInTheDocument();
    });

    // Dòng nhóm sản phẩm hiển thị Giá vốn từ bảng Product thay cho "(X lô)"
    expect(screen.getByText('(Giá vốn: 20.000 đ)')).toBeInTheDocument();
    expect(screen.queryByText('(1 lô)')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Gộp lô/i })).not.toBeInTheDocument();

    // Mở modal tách lô từ dòng 20270306 -> không còn header tiêu đề, các nút bo vuông 8px
    fireEvent.click(screen.getByTitle('Tách lô sang hạn sử dụng khác'));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).queryByRole('heading', { name: /Tách lô kiểm kê/i })).not.toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: /^Hủy$/i })).toHaveStyle({ borderRadius: '8px' });
    expect(within(dialog).getByRole('button', { name: /Xác nhận tách lô/i })).toHaveStyle({
      borderRadius: '8px',
    });

    fireEvent.change(within(dialog).getByLabelText(/Hạn sử dụng lô mới/i), {
      target: { value: '2027-06-15' },
    });
    fireEvent.change(within(dialog).getByLabelText(/Số lượng tách/i), {
      target: { value: '20' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: /Xác nhận tách lô/i }));

    // Đã tách thành 2 lô (40 và 20), lô mới có nhãn "Mới" và xuất hiện nút Gộp lô
    expect(screen.getByRole('button', { name: /Gộp lô/i })).toBeInTheDocument();
    expect(screen.getByText('20270615')).toBeInTheDocument();
    expect(screen.getByText('Mới')).toBeInTheDocument();

    // Tách thêm 10 từ lô 20270306 sang cùng HSD 2027-06-15 -> cộng dồn không tạo dòng thứ 3
    const splitButtons = screen.getAllByTitle('Tách lô sang hạn sử dụng khác');
    fireEvent.click(splitButtons[0]);
    const dialog2 = screen.getByRole('dialog');
    fireEvent.change(within(dialog2).getByLabelText(/Hạn sử dụng lô mới/i), {
      target: { value: '2027-06-15' },
    });
    fireEvent.change(within(dialog2).getByLabelText(/Số lượng tách/i), {
      target: { value: '10' },
    });
    fireEvent.click(within(dialog2).getByRole('button', { name: /Tách & cộng dồn/i }));

    const spinInputs = screen.getAllByRole('spinbutton') as HTMLInputElement[];
    expect(spinInputs.map((i) => i.value)).toEqual(['30', '30']);

    // Gộp lô tạm (20270615) ngược lại vào lô gốc (20270306) -> không còn header tiêu đề, nút bo vuông 8px
    fireEvent.click(screen.getByRole('button', { name: /Gộp lô/i }));
    const mergeDialog = screen.getByRole('dialog');
    expect(within(mergeDialog).queryByRole('heading', { name: /Gộp lô kiểm kê/i })).not.toBeInTheDocument();
    expect(within(mergeDialog).getByRole('button', { name: /^Hủy$/i })).toHaveStyle({
      borderRadius: '8px',
    });
    expect(within(mergeDialog).getByRole('button', { name: /Xác nhận gộp lô/i })).toHaveStyle({
      borderRadius: '8px',
    });
    fireEvent.click(within(mergeDialog).getByRole('button', { name: /Xác nhận gộp lô/i }));

    expect(screen.queryByRole('button', { name: /Gộp lô/i })).not.toBeInTheDocument();
    expect(screen.queryByText('20270615')).not.toBeInTheDocument();
    expect((screen.getByRole('spinbutton') as HTMLInputElement).value).toBe('60');
  });

  it('khi gộp 2 lô kho đã tồn tại (có branchStockId) thì đưa lô nguồn về 0 và báo đúng toast', async () => {
    renderCreatePage([
      makeBatch({
        id: 'bs-1',
        batchCode: '20270306',
        rawExpiryDate: '2027-03-06T00:00:00',
        expiryDate: '06/03/2027',
        qtyCurrent: 40,
      }),
      makeBatch({
        id: 'bs-2',
        batchCode: '20270510',
        rawExpiryDate: '2027-05-10T00:00:00',
        expiryDate: '10/05/2027',
        qtyCurrent: 20,
      }),
    ]);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Gộp lô/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Gộp lô/i }));
    const mergeDialog = screen.getByRole('dialog');
    fireEvent.click(within(mergeDialog).getByRole('button', { name: /Xác nhận gộp lô/i }));

    // Cả 2 dòng vẫn giữ để backend cân bằng tồn kho bs-2 về 0
    const spinInputs = screen.getAllByRole('spinbutton') as HTMLInputElement[];
    expect(spinInputs.map((i) => i.value)).toEqual(['60', '0']);
    expect(screen.getByDisplayValue('Đã gộp sang lô 20270306')).toBeInTheDocument();
    expect(
      screen.getByText(/1 lô kho nguồn đưa về 0 để cân bằng khi hoàn tất/i)
    ).toBeInTheDocument();
  });

  it('modal Tách lô: chặn nhập chữ & tự giới hạn số lượng tách tối đa, đồng thời mở bảng chọn ngày có select Tháng/Năm', async () => {
    renderCreatePage([makeBatch({ id: 'bs-1', qtyCurrent: 8, unit: 'Hộp', stockUnit: 'Hộp' })]);

    await waitFor(() => {
      expect(screen.getByText('20270306')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTitle('Tách lô sang hạn sử dụng khác'));
    const dialog = screen.getByRole('dialog');

    // 1. Ô Số lượng tách chặn chữ và tự clamp về tối đa 8
    const qtyInput = within(dialog).getByLabelText(/Số lượng tách/i) as HTMLInputElement;
    fireEvent.change(qtyInput, { target: { value: 'abc-eE+' } });
    expect(qtyInput.value).toBe('');

    fireEvent.change(qtyInput, { target: { value: '99' } });
    expect(qtyInput.value).toBe('8');

    fireEvent.change(qtyInput, { target: { value: 'abc12.5' } });
    expect(qtyInput.value).toBe('8');

    fireEvent.change(qtyInput, { target: { value: '3' } });
    expect(qtyInput.value).toBe('3');

    // 2. Ô Hạn sử dụng lô mới mở bảng lịch có Select Tháng & Select Năm
    const expiryInput = within(dialog).getByLabelText(/Hạn sử dụng lô mới/i) as HTMLInputElement;
    fireEvent.click(expiryInput);

    const monthSelect = within(dialog).getByLabelText('Chọn tháng hạn sử dụng');
    const yearSelect = within(dialog).getByLabelText('Chọn năm hạn sử dụng');
    fireEvent.change(monthSelect, { target: { value: '7' } }); // Tháng 8 (0-indexed = 7)
    fireEvent.change(yearSelect, { target: { value: '2028' } });
    fireEvent.click(within(dialog).getByRole('button', { name: '15' }));

    expect(expiryInput.value).toBe('15/08/2028');
    expect(within(dialog).getByText('Mã: 20280815')).toBeInTheDocument();
  });
});

describe('InventoryListPage, StocktakeListPage & StocktakeDetailPage UI updates', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useAuthStore.setState({
      isAuthenticated: true,
      user: {
        id: 'usr-1',
        fullName: 'Chủ cửa hàng',
        email: 'owner@test.com',
        role: 'STORE_OWNER',
        tenantId: 'tenant-1',
        isAdmin: false,
      },
    });
    vi.spyOn(branchApi, 'getBranches').mockResolvedValue({
      items: [{ id: 'br-1', code: 'CN01', name: 'Chi nhánh 1', status: 'ACTIVE' }],
      totalItems: 1,
      page: 1,
      pageSize: 100,
      totalPages: 1,
    } as never);
  });

  it('InventoryListPage bỏ góc pill (8px) và có nút Kiểm kê kho điều hướng đúng', async () => {
    vi.spyOn(inventoryApi, 'getStockSummary').mockResolvedValue({ items: [], totalCount: 0 } as never);
    vi.spyOn(supplierVisitApi, 'getEligibility').mockResolvedValue(null as never);

    render(
      <MemoryRouter initialEntries={['/store-owner/inventory']}>
        <Routes>
          <Route path="/store-owner/inventory" element={<InventoryListPage />} />
          <Route path="/store-owner/stocktakes" element={<div data-testid="stocktakes-route">OK</div>} />
        </Routes>
      </MemoryRouter>
    );

    const exportBtn = await screen.findByRole('button', { name: /Xuất Excel/i });
    const printBtn = screen.getByRole('button', { name: /In báo cáo/i });
    const stocktakeBtn = screen.getByRole('button', { name: /Kiểm kê kho/i });

    expect(exportBtn).toHaveStyle({ borderRadius: '8px' });
    expect(printBtn).toHaveStyle({ borderRadius: '8px' });
    expect(stocktakeBtn).toHaveStyle({ borderRadius: '8px' });

    fireEvent.click(stocktakeBtn);
    expect(screen.getByTestId('stocktakes-route')).toBeInTheDocument();
  });

  it('StocktakeListPage bỏ cột Chi nhánh và dùng bảng fit tỉ lệ giống màn tồn kho', async () => {
    vi.spyOn(stocktakeApi, 'getList').mockResolvedValue({
      items: [
        {
          id: 'st-1',
          code: 'KK-20261207-001',
          branchId: 'br-1',
          branchCode: 'CN01',
          branchName: 'Chi nhánh 1',
          scope: 'LOT',
          reasonType: 'PERIODIC',
          status: 'COMPLETED',
          createdByName: 'Chủ cửa hàng',
          createdAt: '2026-12-07T15:26:15Z',
          completedAt: '2026-12-07T15:26:15Z',
          lineCount: 3,
          discrepancyLines: 3,
          totalVarianceQty: -3,
          totalVarianceValue: -520000,
        },
      ],
      totalCount: 1,
    } as never);

    const { container } = render(
      <MemoryRouter initialEntries={['/store-owner/stocktakes']}>
        <Routes>
          <Route path="/store-owner/stocktakes" element={<StocktakeListPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('KK-20261207-001')).toBeInTheDocument();
    });

    expect(screen.queryByRole('columnheader', { name: /Chi nhánh/i })).not.toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: /Loại phiếu/i })).toBeInTheDocument();
    expect(screen.getByText('Kiểm kê & Cân bằng kho')).toBeInTheDocument();
    expect(screen.getByLabelText('Loại phiếu kiểm kê')).toBeInTheDocument();
    expect(container.querySelector('.so-list-table-card--fit')).toBeInTheDocument();
    expect(container.querySelector('.so-list-table-card--dense')).not.toBeInTheDocument();
  });

  it('StocktakeDetailPage ẩn badge/thẻ thừa, rút gọn tên 2 bước và bo vuông các nút header', async () => {
    vi.spyOn(stocktakeApi, 'getById').mockResolvedValue({
      id: 'st-1',
      code: 'KK-20261207-001',
      branchId: 'br-1',
      branchCode: 'CN01',
      branchName: 'Chi nhánh 1',
      scope: 'LOT',
      reasonType: 'PERIODIC',
      status: 'COMPLETED',
      createdByName: 'Chủ cửa hàng',
      createdAt: '2026-12-07T15:26:15Z',
      completedAt: '2026-12-07T15:26:15Z',
      note: null,
      totalSystemQty: 110,
      totalActualQty: 107,
      totalVarianceQty: -3,
      totalVarianceValue: -520000,
      discrepancyLines: 1,
      lines: [
        {
          id: 'ln-1',
          productId: 'prod-1',
          branchStockId: 'bs-1',
          sku: 'NL-002',
          productName: 'Sữa đặc',
          unit: 'hộp',
          batchCode: '20270306',
          expiryDate: '2027-03-06',
          hasBatches: true,
          unitCost: 20000,
          systemQty: 60,
          actualQty: 57,
          varianceQty: -3,
          note: null,
        },
      ],
    } as never);

    render(
      <MemoryRouter initialEntries={['/store-owner/stocktakes/st-1']}>
        <Routes>
          <Route path="/store-owner/stocktakes/:id" element={<StocktakeDetailPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('KK-20261207-001')).toBeInTheDocument();
    });

    expect(screen.getByText(/Loại kiểm kê:/i)).toBeInTheDocument();
    expect(screen.getByText('Kiểm kê & Cân bằng kho')).toBeInTheDocument();

    // Bỏ badge trạng thái ở header, thẻ Thông tin Chi nhánh và thanh tóm tắt trên bảng
    expect(screen.queryByText('Đã cân bằng kho')).not.toBeInTheDocument();
    expect(screen.queryByText(/Thông tin Chi nhánh/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Chi tiết kiểm kê \(/i)).not.toBeInTheDocument();

    // Tên 2 bước rút gọn đúng yêu cầu
    expect(screen.getByText('1. Lập phiếu & Đếm thực tế')).toBeInTheDocument();
    expect(screen.queryByText(/\(Bản nháp\)/i)).not.toBeInTheDocument();
    expect(screen.getByText('2. Hoàn thành')).toBeInTheDocument();
    expect(screen.queryByText(/2\. Hoàn thành & Cân bằng tồn kho/i)).not.toBeInTheDocument();

    // Nút quay lại & In biên bản bo vuông hơn (8px)
    const backBtn = screen.getByTitle('Quay lại danh sách phiếu kiểm kê');
    const printBtn = screen.getByRole('button', { name: /In biên bản/i });
    expect(backBtn).toHaveStyle({ borderRadius: '8px' });
    expect(printBtn).toHaveStyle({ borderRadius: '8px' });
  });
});

describe('Employee RBAC — ẩn giá vốn và tổng giá trị trên tồn kho & kiểm kê', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useAuthStore.setState({
      isAuthenticated: true,
      user: {
        id: 'usr-staff-1',
        fullName: 'Nhân viên kho',
        email: 'staff@test.com',
        role: 'STAFF',
        tenantId: 'tenant-1',
        branchId: 'br-1',
        isAdmin: false,
      },
    });
    vi.spyOn(branchApi, 'getBranches').mockResolvedValue({
      items: [{ id: 'br-1', code: 'CN01', name: 'Chi nhánh 1', status: 'ACTIVE' }],
      totalItems: 1,
      page: 1,
      pageSize: 100,
      totalPages: 1,
    } as never);
    vi.spyOn(lotExpand, 'fetchBranchInventoryProducts').mockResolvedValue([]);
    vi.spyOn(productApi, 'getProductUnits').mockResolvedValue([]);
  });

  it('InventoryListPage ẩn cột Giá vốn và Giá trị khi nhân viên đăng nhập', async () => {
    vi.spyOn(inventoryApi, 'getStockSummary').mockResolvedValue({
      items: [
        {
          id: 'inv-1',
          productId: 'prod-1',
          sku: 'NL-002',
          productName: 'Sữa đặc ngôi sao',
          category: 'Dairy',
          categoryLabel: 'Sữa',
          branchId: 'br-1',
          branchName: 'Chi nhánh 1',
          location: '—',
          unit: 'hộp',
          onHand: 60,
          committed: 0,
          available: 60,
          onOrder: 0,
          reorderPoint: 10,
          avgCost: 20000,
          totalValue: 1200000,
          status: 'OK',
          batchCount: 1,
          expiredQty: 0,
        },
      ],
      totalCount: 1,
    } as never);

    render(
      <MemoryRouter initialEntries={['/employee/inventory']}>
        <Routes>
          <Route path="/employee/inventory" element={<InventoryListPage defaultRole="employee" />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Sữa đặc ngôi sao')).toBeInTheDocument();
    });

    expect(screen.queryByRole('columnheader', { name: /Giá vốn/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: /Giá trị/i })).not.toBeInTheDocument();
    expect(screen.queryByText('20.000')).not.toBeInTheDocument();
    expect(screen.queryByText('1.200.000')).not.toBeInTheDocument();
  });

  it('StocktakeFormPage ẩn Giá vốn và Tổng giá trị chênh lệch đối với nhân viên', async () => {
    render(
      <MemoryRouter
        initialEntries={[
          {
            pathname: '/employee/stocktakes/create',
            state: {
              branchId: 'br-1',
              preselectedBatches: [makeBatch({ id: 'bs-1', qtyCurrent: 60, costPrice: 20000 })],
            },
          },
        ]}
      >
        <Routes>
          <Route
            path="/employee/stocktakes/create"
            element={<StocktakeFormPage defaultRole="employee" />}
          />
          <Route path="/employee/stocktakes" element={<div>Employee Stocktake List</div>} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('20270306')).toBeInTheDocument();
    });

    expect(screen.queryByText(/Giá vốn:/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Tổng giá trị chênh lệch/i)).not.toBeInTheDocument();
  });

  it('StocktakeListPage và StocktakeDetailPage ẩn Giá vốn và Giá trị lệch đối với nhân viên', async () => {
    vi.spyOn(stocktakeApi, 'getList').mockResolvedValue({
      items: [
        {
          id: 'st-1',
          code: 'KK-20261207-001',
          branchId: 'br-1',
          branchCode: 'CN01',
          branchName: 'Chi nhánh 1',
          reasonType: 'PERIODIC',
          status: 'COMPLETED',
          createdByName: 'Nhân viên kho',
          createdAt: '2026-12-07T15:26:15Z',
          completedAt: '2026-12-07T15:26:15Z',
          lineCount: 1,
          discrepancyLines: 1,
          totalSystemQty: 60,
          totalActualQty: 57,
          totalVarianceQty: -3,
          totalVarianceValue: -60000,
        },
      ],
      totalCount: 1,
      pageIndex: 1,
      pageSize: 20,
    });

    const { unmount } = render(
      <MemoryRouter initialEntries={['/employee/stocktakes']}>
        <Routes>
          <Route path="/employee/stocktakes" element={<StocktakeListPage defaultRole="employee" />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('KK-20261207-001')).toBeInTheDocument();
    });
    expect(screen.queryByRole('columnheader', { name: /Giá trị lệch/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/-60\.000 đ/)).not.toBeInTheDocument();
    unmount();

    vi.spyOn(stocktakeApi, 'getById').mockResolvedValue({
      id: 'st-1',
      code: 'KK-20261207-001',
      branchId: 'br-1',
      branchCode: 'CN01',
      branchName: 'Chi nhánh 1',
      reasonType: 'PERIODIC',
      status: 'COMPLETED',
      createdByName: 'Nhân viên kho',
      createdAt: '2026-12-07T15:26:15Z',
      completedAt: '2026-12-07T15:26:15Z',
      note: null,
      lineCount: 1,
      totalSystemQty: 60,
      totalActualQty: 57,
      totalVarianceQty: -3,
      totalVarianceValue: -60000,
      discrepancyLines: 1,
      lines: [
        {
          id: 'ln-1',
          productId: 'prod-1',
          branchStockId: 'bs-1',
          sku: 'NL-002',
          productName: 'Sữa đặc',
          unit: 'hộp',
          batchCode: '20270306',
          expiryDate: '2027-03-06',
          hasBatches: true,
          unitCost: 20000,
          systemQty: 60,
          actualQty: 57,
          varianceQty: -3,
          note: null,
        },
      ],
    });

    render(
      <MemoryRouter initialEntries={['/employee/stocktakes/st-1']}>
        <Routes>
          <Route
            path="/employee/stocktakes/:id"
            element={<StocktakeDetailPage defaultRole="employee" />}
          />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('KK-20261207-001')).toBeInTheDocument();
    });
    expect(screen.queryByRole('columnheader', { name: /Giá vốn/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: /Giá trị lệch/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/Giá trị chênh lệch:/i)).not.toBeInTheDocument();
    expect(screen.queryByText('20.000 đ')).not.toBeInTheDocument();
  });
});
