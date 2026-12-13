// @vitest-environment jsdom
import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TenantManagementPage } from '../TenantManagementPage';
import { tenantApi, planApi } from '../../../features/admin/api';

vi.mock('../../../features/admin/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../features/admin/api')>();
  return {
    ...actual,
    tenantApi: {
      ...actual.tenantApi,
      getTenants: vi.fn(),
      extendGrace: vi.fn(),
      lock: vi.fn(),
      unlock: vi.fn(),
    },
    planApi: {
      ...actual.planApi,
      getPlans: vi.fn(),
    },
  };
});

describe('TenantManagementPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(planApi.getPlans).mockResolvedValue({
      success: true,
      data: [
        {
          id: 'p-pro',
          code: 'PRO',
          name: 'Gói Pro',
          description: '',
          monthlyPrice: 250000,
          yearlyPrice: 2500000,
          status: 'ACTIVE',
          activeTenantCount: 3,
          quotas: { maxBranches: 2, maxEmployees: 100, maxStorageGb: 10, backupFrequency: 'Daily' },
          features: {
            fefoExpiryAlert: true,
            multiUnitConversion: true,
            vietQrDynamic: true,
            debtZaloBook: true,
            barcodeScanning: true,
            financialReporting: true,
          },
          createdAt: '2026-01-01T00:00:00Z',
        },
      ],
    });

    vi.mocked(tenantApi.getTenants).mockResolvedValue({
      success: true,
      data: {
        items: [
          {
            id: 't1',
            subdomain: 'tap-hoa-1',
            name: 'Tạp Hóa Một',
            ownerName: 'Chủ 1',
            ownerEmail: 'chu1@mtgrms.vn',
            ownerPhone: '0911111111',
            plan: 'Gói Pro',
            branchCount: 2,
            maxBranches: 5,
            staffCount: 4,
            maxStaff: 20,
            status: 'ACTIVE',
          },
        ],
        totalItems: 1,
        page: 1,
        pageSize: 10,
      },
    });
  });

  it('hides hero banner and Quy mô column, and filters via backend API only when clicking Tìm kiếm', async () => {
    render(
      <MemoryRouter>
        <TenantManagementPage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Tạp Hóa Một')).toBeInTheDocument();
    });

    expect(screen.getByRole('heading', { name: 'Quản lý khách hàng thuê' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Làm mới/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Xuất Excel/i })).not.toBeInTheDocument();
    expect(screen.queryByText('Quy mô')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Tạo cửa hàng mới/i })).toBeInTheDocument();

    expect(tenantApi.getTenants).toHaveBeenCalledTimes(1);

    fireEvent.change(screen.getByLabelText('Tìm khách hàng thuê'), {
      target: { value: 'tap-hoa' },
    });

    // Nhập chữ không tự gọi API — chỉ gọi khi bấm Tìm kiếm
    expect(tenantApi.getTenants).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('combobox', { name: 'Gói dịch vụ' }));
    fireEvent.click(screen.getByRole('option', { name: 'Gói Pro' }));
    expect(tenantApi.getTenants).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Tìm kiếm/i }));

    await waitFor(() => {
      expect(tenantApi.getTenants).toHaveBeenLastCalledWith({
        keyword: 'tap-hoa',
        status: undefined,
        planCode: 'PRO',
        page: 1,
        pageSize: 10,
      });
    });
  });

  it('opens plan/duration grant modal without verbose header and submits planCode + additionalDays', async () => {
    vi.mocked(tenantApi.extendGrace).mockResolvedValue({ success: true, data: true });

    render(
      <MemoryRouter>
        <TenantManagementPage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Tạp Hóa Một')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Cấp gói hoặc gia hạn cho Tạp Hóa Một/i }));

    expect(screen.queryByText(/Gia hạn Thời gian Ân hạn/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('combobox', { name: 'Chọn loại gói cấp' }));
    fireEvent.click(screen.getByRole('option', { name: 'Gói Pro' }));

    fireEvent.change(screen.getByPlaceholderText(/Nhập lý do cấp gói/i), {
      target: { value: 'Cấp gói Pro hỗ trợ khách hàng mới' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Lưu Gia Hạn' }));

    await waitFor(() => {
      expect(tenantApi.extendGrace).toHaveBeenCalledWith('t1', {
        additionalDays: 30,
        reason: 'Cấp gói Pro hỗ trợ khách hàng mới',
        planCode: 'PRO',
      });
    });
  });

  it('shows red short-reason warning for < 10 chars and keeps ExtendGraceModal open on API error', async () => {
    vi.mocked(tenantApi.extendGrace).mockResolvedValue({
      success: false,
      data: false,
      message: 'Không tìm thấy gói dịch vụ.',
    });

    render(
      <MemoryRouter>
        <TenantManagementPage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Tạp Hóa Một')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Cấp gói hoặc gia hạn cho Tạp Hóa Một/i }));

    expect(screen.getByRole('heading', { name: 'Cấp gói / Gia hạn' })).toBeInTheDocument();
    expect(screen.getByText('0/10 ký tự tối thiểu')).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText(/Nhập lý do cấp gói/i), {
      target: { value: 'asddddd' },
    });

    expect(screen.getByText('7/10 ký tự tối thiểu')).toBeInTheDocument();
    expect(screen.getByText(/Cần nhập thêm 3 ký tự nữa/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Lưu Gia Hạn' })).toBeDisabled();

    fireEvent.change(screen.getByPlaceholderText(/Nhập lý do cấp gói/i), {
      target: { value: 'Gia hạn hỗ trợ khách hàng' },
    });

    expect(screen.getByRole('button', { name: 'Lưu Gia Hạn' })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Lưu Gia Hạn' }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Không tìm thấy gói dịch vụ.');
    });
    expect(screen.getByRole('heading', { name: 'Cấp gói / Gia hạn' })).toBeInTheDocument();
  });

  it('guides user through ApplyLockModal validation and submits when valid', async () => {
    vi.mocked(tenantApi.lock).mockResolvedValue({ success: true, data: true });

    render(
      <MemoryRouter>
        <TenantManagementPage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Tạp Hóa Một')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Khóa Tạp Hóa Một/i }));

    expect(screen.getByRole('heading', { name: 'Khóa cửa hàng' })).toBeInTheDocument();
    expect(screen.getByText('0/10 ký tự tối thiểu')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Lưu' })).toBeDisabled();

    fireEvent.change(screen.getByPlaceholderText(/Nhập lý do khóa/i), {
      target: { value: 'Vi phạm thanh toán nhiều kỳ liên tiếp' },
    });

    expect(screen.getByRole('button', { name: 'Lưu' })).toBeDisabled();
    expect(screen.getByText(/tích xác nhận lệnh khóa/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('checkbox'));
    expect(screen.getByRole('button', { name: 'Lưu' })).toBeEnabled();

    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));

    await waitFor(() => {
      expect(tenantApi.lock).toHaveBeenCalledWith('t1', {
        lockType: 'SOFT',
        reason: 'Vi phạm thanh toán nhiều kỳ liên tiếp',
      });
    });

    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'Khóa cửa hàng' })).not.toBeInTheDocument();
    });
  });
});
