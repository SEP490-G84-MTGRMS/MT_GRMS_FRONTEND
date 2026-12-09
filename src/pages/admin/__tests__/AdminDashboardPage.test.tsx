import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminDashboardPage } from '../AdminDashboardPage';
import { httpClient } from '../../../api/httpClient';

vi.mock('../../../features/admin/components', () => ({
  KpiCard: ({ metric }: { metric: { id: string; title: string; value: string } }) => (
    <article data-testid={`kpi-${metric.id}`}>
      <span>{metric.title}</span>
      <strong>{metric.value}</strong>
    </article>
  ),
}));

vi.mock('../../../api/httpClient', () => ({
  httpClient: {
    get: vi.fn(),
  },
}));

const mockedHttpClient = vi.mocked(httpClient);

const renderPage = () => render(
  <MemoryRouter>
    <AdminDashboardPage />
  </MemoryRouter>,
);

describe('AdminDashboardPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedHttpClient.get.mockResolvedValue({
      data: {
        success: true,
        data: {
          totalTenants: 9,
          purchaseAmount: 4235000,
          purchaseCount: 3,
          points: [{ date: '2026-12-06', amount: 4235000 }],
          plans: [
            { id: 'PRO', planName: 'Gói Pro', subtitle: 'Tối đa 2 CN, 100 NV', tenantCount: 3, percentage: 37.5 },
          ],
        },
      },
    });
  });

  it('loads all dashboard data from a single overview API call without MRR', async () => {
    renderPage();

    expect((await screen.findByTestId('kpi-monthly_revenue')).textContent).toContain('4.235.000');
    expect(screen.getByTestId('kpi-total_tenants').textContent).toContain('9');
    expect(screen.getByTestId('kpi-monthly_transactions').textContent).toContain('3');
    expect(screen.getByText('Gói Pro')).toBeDefined();
    expect(screen.queryByTestId('kpi-mrr')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Quản lý cửa hàng' })).toBeNull();
    expect(mockedHttpClient.get).toHaveBeenCalledTimes(1);
    expect(mockedHttpClient.get).toHaveBeenCalledWith('/admin/dashboard/overview', {
      params: { period: 'thisMonth' },
    });
  });

  it('shows an error without mock fallback and retries successfully', async () => {
    mockedHttpClient.get
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValueOnce({
        data: {
          success: true,
          data: {
            totalTenants: 5,
            purchaseAmount: 0,
            purchaseCount: 0,
            points: [],
            plans: [],
          },
        },
      });

    renderPage();

    expect((await screen.findByRole('alert')).textContent).toContain('Không tải được dữ liệu tổng quan');
    expect(screen.queryByTestId('kpi-total_tenants')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Làm mới dữ liệu' }));

    await waitFor(() => expect(screen.getByTestId('kpi-total_tenants').textContent).toContain('5'));
    expect(mockedHttpClient.get).toHaveBeenCalledTimes(2);
  });

  it('switches between the 3 periods (today, thisMonth, thisYear)', async () => {
    renderPage();

    await waitFor(() => expect(mockedHttpClient.get).toHaveBeenCalledTimes(1));

    const trigger = screen.getByRole('combobox', { name: 'Chọn khoảng thời gian thống kê' });
    fireEvent.click(trigger);

    const options = screen.getAllByRole('option');
    expect(options.map((o) => o.textContent)).toEqual(['Hôm nay', 'Tháng này', 'Năm nay']);

    fireEvent.click(screen.getByRole('option', { name: 'Năm nay' }));

    await waitFor(() =>
      expect(mockedHttpClient.get).toHaveBeenLastCalledWith('/admin/dashboard/overview', {
        params: { period: 'thisYear' },
      }),
    );
  });
});
