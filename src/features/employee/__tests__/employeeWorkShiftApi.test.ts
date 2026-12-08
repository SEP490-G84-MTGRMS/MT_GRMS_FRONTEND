import { beforeEach, describe, expect, it, vi } from 'vitest';
import { httpClient } from '../../../api/httpClient';
import { employeeWorkShiftApi } from '../api/employeeWorkShiftApi';

vi.mock('../../../api/httpClient', () => ({
  httpClient: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

describe('employeeWorkShiftApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('calls GET /hr/work-shifts/eligibility with branchId', async () => {
    const payload = { isAllowed: true, isExempt: false, canOpenShift: true, canSell: true, canCloseShift: true };
    vi.mocked(httpClient.get).mockResolvedValueOnce({ data: { data: payload } });

    const res = await employeeWorkShiftApi.checkEligibility('branch-1');

    expect(httpClient.get).toHaveBeenCalledWith('/hr/work-shifts/eligibility', {
      params: { branchId: 'branch-1' },
    });
    expect(res).toEqual(payload);
  });

  it('calls GET /hr/work-shifts/active and returns null when no shift is open', async () => {
    vi.mocked(httpClient.get).mockResolvedValueOnce({ data: { data: null } });

    const res = await employeeWorkShiftApi.getActiveWorkShift('branch-1');

    expect(httpClient.get).toHaveBeenCalledWith('/hr/work-shifts/active', {
      params: { branchId: 'branch-1' },
    });
    expect(res).toBeNull();
  });

  it('calls GET /hr/work-shifts/{id}/handover-summary', async () => {
    const summary = { shiftId: 'shift-1', shiftCode: 'CA-01', totalSales: 1350000, expectedCash: 1340000 };
    vi.mocked(httpClient.get).mockResolvedValueOnce({ data: { data: summary } });

    const res = await employeeWorkShiftApi.getHandoverSummary('shift-1');

    expect(httpClient.get).toHaveBeenCalledWith('/hr/work-shifts/shift-1/handover-summary');
    expect(res).toEqual(summary);
  });

  it('calls POST /hr/work-shifts/open with Idempotency-Key header', async () => {
    const summary = { shiftId: 'shift-2', shiftCode: 'CA-02', openingFloat: 500000 };
    vi.mocked(httpClient.post).mockResolvedValueOnce({ data: { data: summary } });

    const res = await employeeWorkShiftApi.openWorkShift({
      branchId: 'branch-1',
      openingFloat: 500000,
      shiftName: 'Ca Sáng',
    });

    expect(httpClient.post).toHaveBeenCalledWith(
      '/hr/work-shifts/open',
      { branchId: 'branch-1', openingFloat: 500000, shiftName: 'Ca Sáng' },
      expect.objectContaining({
        headers: expect.objectContaining({
          'Idempotency-Key': expect.any(String),
        }),
      })
    );
    expect(res).toEqual(summary);
  });

  it('calls POST /hr/work-shifts/{id}/close with allocation payload and Idempotency-Key', async () => {
    const summary = { shiftId: 'shift-2', status: 'Closed', retainedFloatAmount: 500000, droppedToSafeAmount: 840000 };
    vi.mocked(httpClient.post).mockResolvedValueOnce({ data: { data: summary } });

    const res = await employeeWorkShiftApi.closeWorkShift('shift-2', {
      actualCashCounted: 1340000,
      retainedFloatAmount: 500000,
      droppedToSafeAmount: 840000,
      notes: 'Bàn giao đủ',
    });

    expect(httpClient.post).toHaveBeenCalledWith(
      '/hr/work-shifts/shift-2/close',
      {
        actualCashCounted: 1340000,
        retainedFloatAmount: 500000,
        droppedToSafeAmount: 840000,
        notes: 'Bàn giao đủ',
      },
      expect.objectContaining({
        headers: expect.objectContaining({
          'Idempotency-Key': expect.any(String),
        }),
      })
    );
    expect(res).toEqual(summary);
  });
});
