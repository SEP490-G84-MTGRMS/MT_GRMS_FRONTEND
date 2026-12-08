// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { PayslipDetailModal } from '../components/payslip-management';
import { scheduleApi } from '../api/scheduleApi';

vi.mock('../api/scheduleApi', () => ({
  scheduleApi: {
    getRawSchedules: vi.fn(),
    getRawMySchedules: vi.fn(),
  },
}));

describe('PayslipDetailModal — Base salary breakdown modal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // 2 ca đã chấm công trong cùng 1 ngày + 1 ca khác ngày => 2 ngày chấm công thực tế, dù workedDays quy đổi là 1.5
    vi.mocked(scheduleApi.getRawSchedules).mockResolvedValue([
      {
        id: 's1',
        workDate: '2026-11-05',
        status: 'Completed',
        checkInTime: '2026-11-05T08:00:00',
        actualWorkHours: 4,
      },
      {
        id: 's2',
        workDate: '2026-11-05',
        status: 'InProgress',
        checkInTime: '2026-11-05T13:00:00',
        actualWorkHours: 0,
      },
      {
        id: 's3',
        workDate: '2026-11-06',
        status: 'Completed',
        checkInTime: '2026-11-06T08:00:00',
        actualWorkHours: 8,
      },
      {
        id: 's4',
        workDate: '2026-11-07',
        status: 'Scheduled',
        checkInTime: null,
        actualWorkHours: 0,
      },
    ] as any);
  });

  it('mở modal chi tiết Lương chính, lấy Số ngày chấm công từ các ca đã chấm công và đóng khi bấm Bỏ qua', async () => {
    render(
      <PayslipDetailModal
        isOpen
        onClose={vi.fn()}
        onPayNow={vi.fn()}
        payslip={{
          id: 'ps-1',
          payslipCode: 'PL-202611-0001',
          periodMonth: '2026-11',
          branchId: 'br-1',
          branchName: 'Chi nhánh 1',
          employeeId: 'emp-1',
          employeeCode: 'NV001',
          employeeName: 'Nguyen Minh Tam',
          salaryType: 'MONTHLY',
          baseRate: 10_000_000,
          standardDays: 30,
          standardDayHours: 8,
          workedDays: 0.5,
          totalWorkHours: 4,
          totalShifts: 1,
          otHours: 0,
          paidLeaveDays: 0,
          unpaidLeaveDays: 0,
          totalLateMinutes: 0,
          totalEarlyLeaveMinutes: 0,
          baseSalaryEarned: 166_667,
          overtimePay: 0,
          allowances: [],
          totalAllowance: 0,
          totalEarnings: 166_667,
          advanceDeduction: 0,
          socialInsurance: 0,
          totalDeductions: 0,
          netSalary: 166_667,
          status: 'UNPAID',
        }}
      />
    );

    await waitFor(() => {
      expect(scheduleApi.getRawSchedules).toHaveBeenCalledTimes(1);
    });

    const baseSalaryBtn = screen.getByRole('button', { name: '166,667' });
    fireEvent.click(baseSalaryBtn);

    expect(screen.getByRole('dialog', { name: 'Chi tiết lương chính' })).toBeTruthy();
    expect(screen.getByText(/Nhân viên: Nguyen Minh Tam/)).toBeTruthy();
    expect(screen.getByText(/Loại lương: Theo ngày công chuẩn/)).toBeTruthy();
    expect(screen.getByText(/Ngày công chuẩn: 30/)).toBeTruthy();
    expect(screen.getByText('333,333')).toBeTruthy();
    // Số ngày chấm công thực tế = 2 ngày (05/11 và 06/11), Số ngày tính lương = 0.5
    expect(screen.getByText('2')).toBeTruthy();
    expect(screen.getByText('0.5')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Bỏ qua' }));
    expect(screen.queryByRole('dialog', { name: 'Chi tiết lương chính' })).toBeNull();
  });

  it('opens formatted printable payslip form when clicking In', async () => {
    const mockWrite = vi.fn();
    const mockOpen = vi.fn();
    const mockClose = vi.fn();
    const openSpy = vi.spyOn(window, 'open').mockReturnValue({
      document: { open: mockOpen, write: mockWrite, close: mockClose },
    } as unknown as Window);

    render(
      <PayslipDetailModal
        isOpen={true}
        onClose={vi.fn()}
        onPayNow={vi.fn()}
        payslip={{
          id: 'p1',
          payslipCode: 'PL001',
          employeeId: 'emp-1',
          employeeCode: 'NV000001',
          employeeName: 'Nguyen Minh Tam',
          branchId: 'br-1',
          branchName: 'Chi nhánh trung tâm',
          periodMonth: '2026-11',
          salaryType: 'MONTHLY',
          baseRate: 10_000_000,
          standardDays: 30,
          workedDays: 0.5,
          totalWorkHours: 4,
          otHours: 0,
          baseSalaryEarned: 166_667,
          overtimePay: 0,
          allowances: [],
          totalAllowance: 0,
          totalEarnings: 166_667,
          advanceDeduction: 0,
          socialInsurance: 0,
          totalDeductions: 0,
          netSalary: 166_667,
          status: 'UNPAID',
          note: 'Lương tháng 11',
        }}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'In' }));

    expect(openSpy).toHaveBeenCalledTimes(1);
    const writtenHtml = mockWrite.mock.calls[0]?.[0] as string;
    expect(writtenHtml).toContain('PHIẾU LƯƠNG NHÂN VIÊN');
    expect(writtenHtml).toContain('Bảng lương tháng 11/2026');
    expect(writtenHtml).toContain('Chi nhánh trả lương: Chi nhánh trung tâm');
    expect(writtenHtml).toContain('NV000001:');
    expect(writtenHtml).toContain('Nguyen Minh Tam');
    expect(writtenHtml).toContain('10,000,000');
    expect(writtenHtml).toContain('Các khoản thu nhập');
    expect(writtenHtml).toContain('Lương chính');
    expect(writtenHtml).toContain('Các khoản giảm trừ');
    expect(writtenHtml).toContain('Tổng lương (I) - (II)');
    expect(writtenHtml).toContain('Thanh toán lương');
    expect(writtenHtml).toContain('Ngày công chuẩn:');
    expect(writtenHtml).toContain('30.00');
    expect(writtenHtml).not.toContain('Thưởng');
    expect(writtenHtml).not.toContain('Ghi chú:');
    expect(writtenHtml).toContain('Người lập phiếu');

    openSpy.mockRestore();
  });

  it('hiển thị và in tách biệt Phụ cấp, Thưởng và Phạt / Khấu trừ từ allowancesDetailJson', () => {
    const mockWrite = vi.fn();
    const mockOpen = vi.fn();
    const mockClose = vi.fn();
    const openSpy = vi.spyOn(window, 'open').mockReturnValue({
      document: { open: mockOpen, write: mockWrite, close: mockClose },
    } as unknown as Window);

    render(
      <PayslipDetailModal
        isOpen
        onClose={vi.fn()}
        onPayNow={vi.fn()}
        payslip={{
          id: 'p2',
          payslipCode: 'PL002',
          employeeId: 'emp-2',
          employeeCode: 'NV000002',
          employeeName: 'Tran Van B',
          branchId: 'br-1',
          branchName: 'Chi nhánh trung tâm',
          periodMonth: '2026-11',
          salaryType: 'MONTHLY',
          baseRate: 10_000_000,
          standardDays: 26,
          workedDays: 26,
          totalWorkHours: 208,
          otHours: 0,
          baseSalaryEarned: 10_000_000,
          overtimePay: 0,
          totalAllowance: 500_000,
          totalBonus: 1_000_000,
          totalPenalty: 200_000,
          allowancesDetailJson: JSON.stringify([
            { name: 'Phụ cấp ăn trưa', amount: 500_000 },
            { name: 'Thưởng KPI tháng 11', amount: 1_000_000, type: 'Bonus' },
            { name: 'Phạt đi muộn', amount: 200_000, type: 'Penalty' },
          ]),
          totalEarnings: 11_500_000,
          advanceDeduction: 0,
          socialInsurance: 1_050_000,
          totalDeductions: 1_250_000,
          netSalary: 10_250_000,
          status: 'UNPAID',
        }}
      />
    );

    expect(screen.queryByText('• Phụ cấp ăn trưa')).toBeNull();
    expect(screen.queryByText('• Thưởng KPI tháng 11')).toBeNull();
    expect(screen.queryByText('• Phạt đi muộn')).toBeNull();
    expect(screen.getByText('Thưởng :')).toBeTruthy();
    expect(screen.getByText('Phạt / Khấu trừ :')).toBeTruthy();

    // Click vào tổng Phụ cấp -> mở modal chi tiết phụ cấp
    fireEvent.click(screen.getByTitle('Xem chi tiết các khoản phụ cấp'));
    expect(screen.getByRole('dialog', { name: 'Chi tiết phụ cấp' })).toBeTruthy();
    expect(screen.getByText('Phụ cấp ăn trưa')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Đóng chi tiết phụ cấp'));

    // Click vào tổng Thưởng -> mở modal chi tiết thưởng
    fireEvent.click(screen.getByTitle('Xem chi tiết các khoản thưởng'));
    expect(screen.getByRole('dialog', { name: 'Chi tiết thưởng' })).toBeTruthy();
    expect(screen.getByText('Thưởng KPI tháng 11')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Đóng chi tiết thưởng'));

    // Click vào tổng Phạt / Khấu trừ -> mở modal chi tiết phạt / khấu trừ
    fireEvent.click(screen.getByTitle('Xem chi tiết các khoản phạt / khấu trừ'));
    expect(screen.getByRole('dialog', { name: 'Chi tiết phạt / khấu trừ' })).toBeTruthy();
    expect(screen.getByText('Phạt đi muộn')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Đóng chi tiết phạt / khấu trừ'));

    fireEvent.click(screen.getByRole('button', { name: 'In' }));
    const writtenHtml = mockWrite.mock.calls[0]?.[0] as string;
    expect(writtenHtml).toContain('Phụ cấp ăn trưa');
    expect(writtenHtml).toContain('Thưởng');
    expect(writtenHtml).toContain('Thưởng KPI tháng 11');
    expect(writtenHtml).toContain('Phạt / Khấu trừ');
    expect(writtenHtml).toContain('Phạt đi muộn');

    openSpy.mockRestore();
  });

  it('mở modal chi tiết Làm thêm (OT) khi click vào tổng tiền Làm thêm và hiển thị từng ca OT đã duyệt', async () => {
    vi.mocked(scheduleApi.getRawSchedules).mockResolvedValueOnce([
      {
        id: 'sch-ot-1',
        employeeId: 'emp-shift-1',
        branchId: 'br-1',
        workDate: '2026-12-01',
        shiftName: 'Ca sáng 4h',
        plannedStartTime: '08:00:00',
        plannedEndTime: '12:00:00',
        durationHours: 4,
        actualWorkHours: 4,
        overtimeMinutes: 120,
        lateMinutes: 0,
        earlyLeaveMinutes: 0,
        status: 'Completed',
        approvalStatus: 'Approved',
      } as any,
    ]);

    render(
      <PayslipDetailModal
        isOpen
        onClose={vi.fn()}
        onPayNow={vi.fn()}
        payslip={{
          id: 'p-ot',
          payslipCode: 'PL-OT',
          employeeId: 'emp-shift-1',
          employeeCode: 'NV0003',
          employeeName: 'Tran Luong Ca',
          branchId: 'br-1',
          branchName: 'Cơ sở 1',
          periodMonth: '2026-12',
          salaryType: 'SHIFT',
          baseRate: 200_000,
          standardDays: 27,
          standardDayHours: 8,
          workedDays: 0.5,
          totalWorkHours: 4,
          totalShifts: 1,
          otHours: 2,
          otWeekday: '150%',
          otSunday: '200%',
          baseSalaryEarned: 200_000,
          overtimePay: 150_000,
          totalEarnings: 350_000,
          advanceDeduction: 0,
          socialInsurance: 0,
          totalDeductions: 0,
          netSalary: 350_000,
          status: 'UNPAID',
        }}
      />
    );

    fireEvent.click(screen.getByTitle('Xem chi tiết cách tính làm thêm (OT)'));

    const dialog = await screen.findByRole('dialog', { name: 'Chi tiết làm thêm' });
    expect(dialog).toBeTruthy();
    expect(screen.getByText('Ca sáng 4h')).toBeTruthy();
    expect(screen.getByText('01/12/2026')).toBeTruthy();
    expect(screen.getByText('50,000')).toBeTruthy();
    expect(screen.getByText('Thường (150%)')).toBeTruthy();

    fireEvent.click(screen.getByLabelText('Đóng chi tiết làm thêm'));
    expect(screen.queryByRole('dialog', { name: 'Chi tiết làm thêm' })).toBeNull();
  });
});
