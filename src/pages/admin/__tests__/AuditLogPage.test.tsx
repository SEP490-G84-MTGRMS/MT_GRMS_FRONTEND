/** @vitest-environment jsdom */
import '@testing-library/jest-dom';
import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { AuditLogPage } from '../AuditLogPage';
import { auditApi } from '../../../features/admin/api/auditApi';

vi.mock('../../../features/admin/api/auditApi', () => ({
  auditApi: { getAuditLogs: vi.fn() },
}));

const result = {
  items: [{
    id: 'log-1', timestamp: '2026-11-15T02:30:00Z', actorName: 'Quản trị viên',
    actorRole: 'ADMIN', actorEmail: '', actionType: 'TENANT_CREATED',
    actionTitle: 'TENANT_CREATED', targetType: 'Tenant', targetName: 'Tenant',
    targetId: 'tenant-1', tenantId: 'tenant-1', ipAddress: '127.0.0.1',
    userAgent: '', location: '', reason: '', riskLevel: 'INFO' as const,
  }],
  total: 21, page: 1, pageSize: 20, actionTypes: ['TENANT_CREATED'],
};

describe('AuditLogPage', () => {
  beforeEach(() => { vi.mocked(auditApi.getAuditLogs).mockReset().mockResolvedValue(result); });
  afterEach(cleanup);

  it('renders records without CSV export button', async () => {
    render(<AuditLogPage />);
    expect(screen.getByRole('heading', { name: 'Nhật ký kiểm toán' })).toBeInTheDocument();
    expect(await screen.findByText('Quản trị viên')).toBeInTheDocument();
    expect(screen.getAllByText('21')).toHaveLength(2);
    expect(screen.queryByRole('button', { name: /Xuất CSV/i })).not.toBeInTheDocument();
  });

  it('passes selected filters to the API only when clicking Tìm kiếm', async () => {
    render(<AuditLogPage />);
    await screen.findByText('Quản trị viên');
    expect(auditApi.getAuditLogs).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('combobox', { name: 'Loại hành động' }));
    fireEvent.click(screen.getByRole('option', { name: 'TENANT_CREATED' }));

    fireEvent.click(screen.getByRole('combobox', { name: 'Thời gian' }));
    fireEvent.click(screen.getByRole('option', { name: 'Hôm nay' }));

    expect(auditApi.getAuditLogs).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Tìm kiếm/i }));

    await waitFor(() => expect(auditApi.getAuditLogs).toHaveBeenLastCalledWith(
      expect.objectContaining({ actionType: 'TENANT_CREATED', dateRange: 'today', page: 1 }),
      expect.any(AbortSignal),
    ));
  });

  it('shows a retry action when the API fails', async () => {
    vi.mocked(auditApi.getAuditLogs).mockRejectedValue(new Error('Unavailable'));
    render(<AuditLogPage />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Không tải được nhật ký');
    vi.mocked(auditApi.getAuditLogs).mockResolvedValue(result);
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByText('Quản trị viên')).toBeInTheDocument();
  });
});
