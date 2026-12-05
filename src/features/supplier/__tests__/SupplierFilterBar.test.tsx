import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { SupplierFilterBar } from '../components/SupplierFilterBar';
import type { SupplierFilterState } from '../types/supplier.types';

const filters: SupplierFilterState = {
  branchId: 'branch-a', code: '', name: '', phone: '', status: '', debtStatus: '', pageIndex: 3, pageSize: 15,
};

describe('SupplierFilterBar plain inputs', () => {
  it('applies trimmed single values only when the form is submitted', () => {
    const onSearch = vi.fn();
    render(<SupplierFilterBar filters={{ ...filters, codes: ['OLD'] }} onSearch={onSearch} onReset={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Mã NCC:'), { target: { value: ' NCC001 ' } });
    fireEvent.change(screen.getByLabelText('Tên NCC:'), { target: { value: ' Supplier ' } });
    fireEvent.change(screen.getByLabelText('SĐT:'), { target: { value: ' 0901234567 ' } });
    fireEvent.change(screen.getByLabelText('Trạng thái:'), { target: { value: 'Active' } });
    expect(onSearch).not.toHaveBeenCalled();
    fireEvent.submit(screen.getByRole('form', { name: 'Bộ lọc nhà cung cấp' }));
    expect(onSearch).toHaveBeenCalledWith(expect.objectContaining({
      code: 'NCC001', name: 'Supplier', phone: '0901234567', status: 'Active',
      pageIndex: 1, pageSize: 15, codes: [], names: [], phones: [],
      branchId: 'branch-a',
    }));
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(screen.queryByTitle('Xóa giá trị')).toBeNull();
  });

  it('clears all visible controls and invokes reset without submitting', () => {
    const onReset = vi.fn();
    const onSearch = vi.fn();
    render(<SupplierFilterBar filters={{ ...filters, code: 'NCC001', name: 'Supplier', phone: '0901', status: 'Active' }}
      onSearch={onSearch} onReset={onReset} />);
    fireEvent.click(screen.getByRole('button', { name: 'Đặt lại' }));
    for (const label of ['Mã NCC:', 'Tên NCC:', 'SĐT:', 'Trạng thái:'])
      expect((screen.getByLabelText(label) as HTMLInputElement).value).toBe('');
    expect(onReset).toHaveBeenCalledOnce();
    expect(onSearch).not.toHaveBeenCalled();
  });

  it('syncs controls when the parent applies another filter', () => {
    const props = { onSearch: vi.fn(), onReset: vi.fn() };
    const { rerender } = render(<SupplierFilterBar filters={filters} {...props} />);
    rerender(<SupplierFilterBar filters={{ ...filters, name: 'Updated' }} {...props} />);
    expect((screen.getByLabelText('Tên NCC:') as HTMLInputElement).value).toBe('Updated');
  });

  it('exports through the parent callback and disables export while busy', () => {
    const props = { onSearch: vi.fn(), onReset: vi.fn(), onExportExcel: vi.fn() };
    const { rerender } = render(<SupplierFilterBar filters={filters} {...props} />);
    fireEvent.click(screen.getByRole('button', { name: 'Xuất Excel' }));
    expect(props.onExportExcel).toHaveBeenCalledOnce();
    expect(props.onSearch).not.toHaveBeenCalled();
    rerender(<SupplierFilterBar filters={filters} {...props} excelBusy />);
    expect((screen.getByRole('button', { name: 'Đang xuất...' }) as HTMLButtonElement).disabled).toBe(true);
  });
});
