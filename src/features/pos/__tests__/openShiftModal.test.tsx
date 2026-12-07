import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { OpenShiftModal } from '../components/modals/OpenShiftModal';
import { posShiftApi } from '../api/posShiftApi';
import type { ShiftDetailResponse } from '../types/posShift.types';

const makeClosedShift = (overrides: Partial<ShiftDetailResponse> = {}): ShiftDetailResponse => ({
  id: 'shift-prev-1',
  tenantId: 'tenant-1',
  branchId: 'branch-1',
  tillId: 'cd5e8d1b-b08b-448d-beff-b85ea5873d52',
  shiftCode: 'CA-20261207-01',
  shiftName: 'Ca Sáng',
  cashierUserId: 'user-1',
  openedAtUtc: '2026-12-07T01:00:00Z',
  closedAtUtc: '2026-12-07T05:00:00Z',
  openingFloatExpected: 1000000,
  openingFloat: 1000000,
  openingDiscrepancy: 0,
  totalCashIn: 0,
  totalCashOut: 0,
  totalBankRevenue: 0,
  totalOrdersCount: 5,
  expectedCash: 2500000,
  retainedFloatAmount: 1200000,
  droppedToSafeAmount: 1300000,
  handoverStatus: 'CONFIRMED',
  status: 'Closed',
  cashMovements: [],
  ...overrides,
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('OpenShiftModal — first shift vs handover from previous closed shift', () => {
  it('shows first-shift state (0đ, no fake 1.5tr handover or discrepancy) when branch has no prior closed shift', async () => {
    vi.spyOn(posShiftApi, 'getShiftHistory').mockResolvedValue([]);
    const openedShift = makeClosedShift({ id: 'shift-new', status: 'Open', openingFloat: 0 });
    const openSpy = vi.spyOn(posShiftApi, 'openShift').mockResolvedValue(openedShift);
    const onShiftOpened = vi.fn();

    render(
      <OpenShiftModal
        isOpen
        branchId="branch-1"
        branchName="Chi nhánh Test"
        onShiftOpened={onShiftOpened}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Ca đầu tiên (Chưa có ca bàn giao)')).toBeTruthy();
    });

    expect(screen.getByText('Ca đầu tiên · Không đối chiếu ca trước')).toBeTruthy();
    expect(screen.queryByText(/1\.500\.000 đ/)).toBeNull();
    expect(screen.queryByText(/Thiếu tiền/)).toBeNull();

    // Có thể mở ca đầu tiên với 0 đ mà không bị HTML5 required chặn
    fireEvent.click(screen.getByRole('button', { name: /Mở ca/i }));

    await waitFor(() => {
      expect(openSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          branchId: 'branch-1',
          openingFloat: 0,
        })
      );
    });
    expect(onShiftOpened).toHaveBeenCalledWith(openedShift);
  });

  it('pre-fills retainedFloatAmount from previous closed shift and calculates discrepancy accurately', async () => {
    vi.spyOn(posShiftApi, 'getShiftHistory').mockResolvedValue([makeClosedShift()]);

    render(
      <OpenShiftModal
        isOpen
        branchId="branch-1"
        branchName="Chi nhánh Test"
        onShiftOpened={vi.fn()}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('1.200.000 đ')).toBeTruthy();
    });

    expect(screen.getByText('Tiền bàn giao ca trước (CA-20261207-01)')).toBeTruthy();
    expect(screen.getByText('Khớp 100% (0 đ)')).toBeTruthy();

    const floatInput = screen.getByPlaceholderText('0') as HTMLInputElement;
    expect(floatInput.value).toBe('1200000');

    fireEvent.change(floatInput, { target: { value: '1000000' } });
    expect(screen.getByText('-200.000 đ (Thiếu tiền)')).toBeTruthy();

    fireEvent.change(floatInput, { target: { value: '1500000' } });
    expect(screen.getByText('+300.000 đ (Thừa tiền)')).toBeTruthy();
  });
});
