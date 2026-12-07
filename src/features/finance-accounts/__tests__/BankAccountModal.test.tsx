import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { BankAccountModal, type BankSetupMode } from '../components/BankAccountModal';
import { createInitialBankForm } from '../utils/financeAccountHelpers';

const branches = [
  { id: 'branch-1', code: 'CN1', name: 'Chi nhánh 1', isActive: true, isHeadquarter: true },
] as never[];

function ModalHarness({ onSubmit = vi.fn() }: { onSubmit?: () => void }) {
  const [form, setForm] = useState(() => createInitialBankForm('branch-1'));
  const [mode, setMode] = useState<BankSetupMode>('manual');
  const [verified, setVerified] = useState(false);

  return (
    <BankAccountModal
      isOpen
      editingItem={null}
      form={form}
      bankSetupMode={mode}
      manualAccountVerified={verified}
      banks={[]}
      branches={branches}
      saving={false}
      onChangeForm={setForm}
      onSelectBankSetupMode={setMode}
      onChangeManualVerified={setVerified}
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
      onClose={vi.fn()}
    />
  );
}

describe('BankAccountModal', () => {
  it('cho phép chuyển sang phạm vi Dùng chung toàn cửa hàng (không yêu cầu chi nhánh hay quét VietQR POS)', () => {
    const onSubmit = vi.fn();
    render(<ModalHarness onSubmit={onSubmit} />);

    // Mặc định là Gắn 1 chi nhánh
    expect(screen.getByText('Chi nhánh áp dụng')).toBeTruthy();

    // Chuyển sang Dùng chung toàn cửa hàng
    fireEvent.click(screen.getByRole('button', { name: /Dùng chung toàn cửa hàng/i }));
    expect(screen.queryByText('Chi nhánh áp dụng')).toBeNull();

    fireEvent.change(screen.getByPlaceholderText(/VD: Vietcombank/i), {
      target: { value: 'TK Tổng Cửa Hàng' },
    });
    fireEvent.change(screen.getByPlaceholderText('6–19 chữ số'), {
      target: { value: '19038889999' },
    });
    fireEvent.change(screen.getByPlaceholderText('NGUYEN VAN A'), {
      target: { value: 'Nguyen Van A' },
    });

    const submitBtn = screen.getByRole('button', { name: 'Lưu tài khoản dùng chung' }) as HTMLButtonElement;
    expect(submitBtn.disabled).toBe(false);
    fireEvent.click(submitBtn);
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('hiển thị lỗi validation khi số tài khoản dưới 6 chữ số và khóa nút lưu', () => {
    render(<ModalHarness />);

    fireEvent.change(screen.getByPlaceholderText('6–19 chữ số'), {
      target: { value: '12345' },
    });

    expect(
      screen.getByText(/Số tài khoản chỉ gồm 6–19 chữ số/i)
    ).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Lưu tài khoản' }) as HTMLButtonElement).disabled).toBe(true);
  });
});
