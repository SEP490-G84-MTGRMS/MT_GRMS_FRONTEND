/** @vitest-environment jsdom */
import '@testing-library/jest-dom';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StoreActivityLogPage } from '../pages/StoreActivityLogPage';
import { activityLogApi } from '../api/activityLogApi';

vi.mock('../api/activityLogApi', () => ({
  activityLogApi: { getActivityLogs: vi.fn() },
}));

const sampleResponse = {
  items: [
    {
      id: 'log-owner',
      timestamp: '2026-12-08T02:00:00Z',
      actorId: 'usr-owner',
      actorName: 'Nguyễn Chủ Shop',
      actorRole: 'STORE_OWNER',
      actorRoleLabel: 'Chủ cửa hàng',
      module: 'TENANT',
      moduleLabel: 'Cửa hàng',
      actionType: 'TENANT_UPDATED',
      actionTitle: 'Cập nhật cửa hàng',
      targetEntity: 'Tenant',
      targetId: 'tenant-1',
      description: 'Cập nhật thông tin cửa hàng',
      branchId: null,
      branchName: 'Toàn cửa hàng',
      ipAddress: '127.0.0.1',
      details: { oldValue: null, newValue: { name: 'Tạp hóa Việt' } },
    },
    {
      id: 'log-1',
      timestamp: '2026-12-08T01:00:00Z',
      actorId: 'usr-1',
      actorName: 'Nguyễn Thu Ngân',
      actorRole: 'STAFF',
      actorRoleLabel: 'Nhân viên',
      module: 'ORDER',
      moduleLabel: 'Bán hàng & Hóa đơn',
      actionType: 'ORDER_CREATED',
      actionTitle: 'Tạo hóa đơn',
      targetEntity: 'Order',
      targetId: 'HD-001',
      description: 'Tạo hóa đơn HD-001 trị giá 150.000 đ',
      branchId: 'br-1',
      branchName: 'Chi nhánh 1',
      ipAddress: '127.0.0.1',
      details: { oldValue: null, newValue: { orderCode: 'HD-001', finalAmount: 150000 } },
    },
  ],
  total: 2,
  page: 1,
  pageSize: 20,
  filters: {
    branches: [{ id: 'br-1', name: 'Chi nhánh 1' }],
    actors: [
      { id: 'usr-owner', name: 'Nguyễn Chủ Shop', roleLabel: 'Chủ cửa hàng', isCurrentUser: true },
      { id: 'usr-1', name: 'Nguyễn Thu Ngân', roleLabel: 'Nhân viên', isCurrentUser: false },
    ],
    modules: [{ value: 'ORDER', label: 'Bán hàng & Hóa đơn' }],
  },
};

describe('StoreActivityLogPage', () => {
  beforeEach(() => {
    vi.mocked(activityLogApi.getActivityLogs).mockReset().mockResolvedValue(sampleResponse);
  });

  afterEach(cleanup);

  it('hiển thị cả lịch sử của chủ cửa hàng và nhân viên, đổi cột thành Người dùng và bỏ cột Chi nhánh', async () => {
    render(<StoreActivityLogPage />);

    expect(screen.getByRole('heading', { name: /Lịch sử thao tác cửa hàng/i })).toBeInTheDocument();
    expect(await screen.findByText('Cập nhật thông tin cửa hàng')).toBeInTheDocument();
    expect(screen.getByText('Tạo hóa đơn HD-001 trị giá 150.000 đ')).toBeInTheDocument();
    expect(screen.getByText('Nguyễn Chủ Shop')).toBeInTheDocument();
    expect(screen.getByText('Nguyễn Thu Ngân')).toBeInTheDocument();

    expect(screen.getByRole('columnheader', { name: 'Người dùng' })).toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: 'Chi nhánh' })).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Xem chi tiết log-1' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('Chi tiết hoạt động');
    expect(dialog).toHaveTextContent('Nguyễn Thu Ngân');
    expect(dialog).toHaveTextContent('HD-001');
    expect(dialog).toHaveTextContent('150.000 đ');
    expect(dialog).not.toHaveTextContent('Dữ liệu trước thay đổi');
    expect(dialog).not.toHaveTextContent('"orderCode"');
  });

  it('chỉ lọc theo người dùng và thời gian qua API khi nhấn Tìm kiếm', async () => {
    render(<StoreActivityLogPage />);
    await screen.findByText('Tạo hóa đơn HD-001 trị giá 150.000 đ');

    fireEvent.click(screen.getByRole('combobox', { name: 'Lọc theo người dùng' }));
    fireEvent.click(screen.getByRole('option', { name: 'Nguyễn Chủ Shop (Tôi)' }));

    fireEvent.click(screen.getByRole('combobox', { name: 'Lọc theo thời gian' }));
    fireEvent.click(screen.getByRole('option', { name: '7 ngày gần nhất' }));

    fireEvent.click(screen.getByRole('button', { name: 'Tìm kiếm' }));

    await waitFor(() =>
      expect(activityLogApi.getActivityLogs).toHaveBeenLastCalledWith(
        expect.objectContaining({ actorId: 'usr-owner', dateRange: '7d', page: 1 }),
        expect.any(AbortSignal)
      )
    );
  });
});
