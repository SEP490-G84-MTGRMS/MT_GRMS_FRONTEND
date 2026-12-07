/** @vitest-environment jsdom */
import '@testing-library/jest-dom';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StoreActivityLogPage } from '../pages/StoreActivityLogPage';
import { activityLogApi } from '../api/activityLogApi';

vi.mock('../api/activityLogApi', () => ({
  activityLogApi: { getActivityLogs: vi.fn() },
}));

vi.mock('../../../stores/useActiveBranchStore', () => ({
  useActiveBranchStore: (selector: (s: { activeBranchId: string }) => string) =>
    selector({ activeBranchId: 'ALL' }),
}));

const sampleResponse = {
  items: [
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
  total: 1,
  page: 1,
  pageSize: 20,
  filters: {
    branches: [{ id: 'br-1', name: 'Chi nhánh 1' }],
    actors: [{ id: 'usr-1', name: 'Nguyễn Thu Ngân', roleLabel: 'Nhân viên' }],
    modules: [{ value: 'ORDER', label: 'Bán hàng & Hóa đơn' }],
  },
};

describe('StoreActivityLogPage', () => {
  beforeEach(() => {
    vi.mocked(activityLogApi.getActivityLogs).mockReset().mockResolvedValue(sampleResponse);
  });

  afterEach(cleanup);

  it('hiển thị lịch sử thao tác nhân viên theo chi nhánh và mở modal chi tiết', async () => {
    render(<StoreActivityLogPage />);

    expect(screen.getByRole('heading', { name: /Lịch sử thao tác cửa hàng/i })).toBeInTheDocument();
    expect(await screen.findByText('Tạo hóa đơn HD-001 trị giá 150.000 đ')).toBeInTheDocument();
    expect(screen.getByText('Nguyễn Thu Ngân')).toBeInTheDocument();
    expect(screen.getByText('Chi nhánh 1')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Xem chi tiết log-1' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('Chi tiết lịch sử thao tác');
    expect(screen.getByRole('dialog')).toHaveTextContent('HD-001');
  });

  it('gửi bộ lọc chi nhánh và chức năng lên API khi nhấn Tìm kiếm', async () => {
    render(<StoreActivityLogPage />);
    await screen.findByText('Tạo hóa đơn HD-001 trị giá 150.000 đ');

    fireEvent.click(screen.getByRole('combobox', { name: 'Lọc theo chi nhánh' }));
    fireEvent.click(screen.getByRole('option', { name: 'Chi nhánh 1' }));

    fireEvent.click(screen.getByRole('combobox', { name: 'Lọc theo chức năng' }));
    fireEvent.click(screen.getByRole('option', { name: 'Bán hàng & Hóa đơn' }));

    fireEvent.click(screen.getByRole('button', { name: 'Tìm kiếm' }));

    await waitFor(() =>
      expect(activityLogApi.getActivityLogs).toHaveBeenLastCalledWith(
        expect.objectContaining({ branchId: 'br-1', module: 'ORDER', page: 1 }),
        expect.any(AbortSignal)
      )
    );
  });
});
