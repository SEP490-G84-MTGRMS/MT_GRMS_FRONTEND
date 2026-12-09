// @vitest-environment jsdom
import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MasterProductTable } from '../components/MasterProductTable';
import { ProductFormModal } from '../components/ProductFormModal';
import type { ProductItem } from '../types';

const makeProduct = (overrides: Partial<ProductItem> = {}): ProductItem => ({
  id: 'prod-1',
  productCode: 'SP-001',
  barcode: '',
  productName: 'Sữa tươi 1 lít',
  categoryId: 'cat-1',
  categoryName: 'Sữa',
  baseUnit: 'Hộp',
  sellingPrice: 30000,
  costPrice: 20000,
  onHand: 0,
  committed: 0,
  status: 'Active',
  hasBatches: true,
  nearExpiryThresholdDays: 30,
  createdAt: '',
  updatedAt: '',
  ...overrides,
});

describe('Product unit select, price=0, and initial lot expiry validation', () => {
  it('MasterProductTable bỏ cột #, hiển thị text tĩnh khi có 1 ĐVT và dùng SelectDropdown cho nhiều ĐVT & trạng thái', () => {
    const singleUnitProduct = makeProduct({
      id: 'p-1',
      productName: 'Sữa tươi 1 lít',
      baseUnit: 'Hộp',
      uomConversions: [],
    });
    const multiUnitProduct = makeProduct({
      id: 'p-2',
      productCode: 'SP-002',
      productName: 'Nước ngọt',
      baseUnit: 'Lon',
      uomConversions: [
        { id: 'u-1', unitName: 'Thùng', conversionRate: 24, price: 200000, barcode: '', productCode: 'SP-002' },
      ],
    });
    const onChangeStatus = vi.fn();

    render(
      <MasterProductTable
        products={[singleUnitProduct, multiUnitProduct]}
        totalCount={2}
        pageIndex={1}
        pageSize={20}
        userRole="StoreOwner"
        onPageChange={vi.fn()}
        onPageSizeChange={vi.fn()}
        onEdit={vi.fn()}
        onChangeStatus={onChangeStatus}
        onOpenCreate={vi.fn()}
      />
    );

    expect(screen.queryByRole('columnheader', { name: '#' })).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Đơn vị tính Sữa tươi 1 lít' })).not.toBeInTheDocument();
    expect(screen.getByText('Hộp')).toBeInTheDocument();

    const unitCombobox = screen.getByRole('combobox', { name: 'Đơn vị tính Nước ngọt' });
    fireEvent.click(unitCombobox);
    fireEvent.click(screen.getByRole('option', { name: 'Thùng' }));
    expect(unitCombobox).toHaveTextContent('Thùng');

    const statusCombobox = screen.getByRole('combobox', { name: 'Trạng thái Sữa tươi 1 lít' });
    fireEvent.click(statusCombobox);
    fireEvent.click(screen.getByRole('option', { name: 'Ngừng KD' }));
    expect(onChangeStatus).toHaveBeenCalledWith(singleUnitProduct, 'Discontinued');
  });

  it('ProductFormModal cho phép giá vốn = 0, giá bán = 0 khi tồn kho ban đầu = 0; nhưng bắt buộc giá vốn > 0 và giá bán > 0 khi nhập số lượng ban đầu', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    const { container } = render(
      <ProductFormModal
        isOpen={true}
        onClose={vi.fn()}
        onSave={onSave}
        onOpenCreateCategoryModal={vi.fn()}
        categories={[{ id: 'cat-1', name: 'Sữa', code: 'SUA' } as never]}
        userRole="StoreOwner"
      />
    );

    fireEvent.change(screen.getByPlaceholderText('Nhập tên sản phẩm (Bắt buộc)'), {
      target: { value: 'Sữa không tồn đầu' },
    });
    fireEvent.change(screen.getByPlaceholderText('Hộp, Lốc, Thùng...'), {
      target: { value: 'Hộp' },
    });

    // Tồn kho ban đầu = 0 -> cho phép lưu với giá vốn = 0, giá bán = 0
    const initialStockInput = container.querySelector('input[type="number"]') as HTMLInputElement;
    expect(initialStockInput.value).toBe('0');

    // Nhập số lượng ban đầu = 10 khi giá vốn = 0, giá bán = 0 -> báo lỗi ngay và chặn Lưu
    fireEvent.change(initialStockInput, { target: { value: '10' } });
    expect(screen.getByText('Giá vốn phải lớn hơn 0 khi có tồn kho ban đầu.')).toBeInTheDocument();
    expect(screen.getByText('Giá bán phải lớn hơn 0 khi có tồn kho ban đầu.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Lưu$/i }));
    expect(onSave).not.toHaveBeenCalled();
    expect(
      screen.getByText('Khi nhập số lượng tồn kho ban đầu, giá vốn và giá bán phải lớn hơn 0.')
    ).toBeInTheDocument();
    fireEvent.click(screen.getByText('Đã hiểu'));

    // Nhập giá vốn > 0 nhưng giá bán vẫn = 0 -> vẫn chặn Lưu
    const moneyInputs = screen.getAllByPlaceholderText('0') as HTMLInputElement[];
    fireEvent.change(moneyInputs[0], { target: { value: '15000' } });
    fireEvent.click(screen.getByRole('button', { name: /^Lưu$/i }));
    expect(onSave).not.toHaveBeenCalled();
    expect(
      screen.getByText('Khi nhập số lượng tồn kho ban đầu, giá bán phải lớn hơn 0.')
    ).toBeInTheDocument();
    fireEvent.click(screen.getByText('Đã hiểu'));

    // Nhập thêm giá bán > 0 -> Lưu thành công
    fireEvent.change(moneyInputs[1], { target: { value: '20000' } });
    fireEvent.click(screen.getByRole('button', { name: /^Lưu$/i }));
    await waitFor(() => {
      expect(onSave).toHaveBeenCalledTimes(1);
    });
    expect(onSave.mock.calls[0][0]).toMatchObject({
      productName: 'Sữa không tồn đầu',
      costPrice: 15000,
      sellingPrice: 20000,
      initialStock: 10,
    });
  });

  it('ProductFormModal mở date picker khi click, chặn HSD < hiện tại, chặn trùng HSD và bắt buộc giá vốn, giá bán > 0 khi có lô tồn đầu', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    const { container } = render(
      <ProductFormModal
        isOpen={true}
        onClose={vi.fn()}
        onSave={onSave}
        onOpenCreateCategoryModal={vi.fn()}
        categories={[{ id: 'cat-1', name: 'Sữa', code: 'SUA' } as never]}
        userRole="StoreOwner"
      />
    );

    fireEvent.change(screen.getByPlaceholderText('Nhập tên sản phẩm (Bắt buộc)'), {
      target: { value: 'Sữa kiểm thử' },
    });
    fireEvent.change(screen.getByPlaceholderText('Hộp, Lốc, Thùng...'), {
      target: { value: 'Hộp' },
    });

    // Bật Quản lý theo lô & hạn sử dụng (FEFO)
    fireEvent.click(screen.getByRole('switch', { name: /Quản lý theo lô & hạn sử dụng/i }));

    const dateInputs = () =>
      Array.from(container.querySelectorAll('input[type="date"]')) as HTMLInputElement[];
    const qtyInputs = () =>
      Array.from(container.querySelectorAll('input[type="number"]')) as HTMLInputElement[];

    // Click vào ô date gọi showPicker()
    const firstDate = dateInputs()[0];
    const showPickerSpy = vi.fn();
    (firstDate as HTMLInputElement & { showPicker?: () => void }).showPicker = showPickerSpy;
    fireEvent.click(firstDate);
    expect(showPickerSpy).toHaveBeenCalledTimes(1);
    expect(firstDate.min).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    // Chọn HSD trong quá khứ -> báo lỗi ngay lập tức
    fireEvent.change(firstDate, { target: { value: '2020-01-01' } });
    expect(
      screen.getByText(/hạn sử dụng không được nhỏ hơn ngày hiện tại/i)
    ).toBeInTheDocument();

    // Đổi sang HSD hợp lệ trong tương lai + nhập số lượng -> thêm lô 2
    fireEvent.change(firstDate, { target: { value: '2099-11-11' } });
    fireEvent.change(qtyInputs()[0], { target: { value: '10' } });
    fireEvent.click(screen.getByRole('button', { name: /Thêm lô/i }));

    expect(dateInputs()).toHaveLength(2);

    // Chọn trùng HSD 2099-11-11 ở Lô 2 -> báo lỗi trùng HSD
    fireEvent.change(dateInputs()[1], { target: { value: '2099-11-11' } });
    expect(
      screen.getByText(/không được chọn trùng hạn sử dụng đã tạo ở trên/i)
    ).toBeInTheDocument();

    // Sửa Lô 2 sang HSD khác hợp lệ, nhưng giá vốn & giá bán đang = 0 -> chặn Lưu
    fireEvent.change(dateInputs()[1], { target: { value: '2099-12-12' } });
    fireEvent.change(qtyInputs()[1], { target: { value: '5' } });

    fireEvent.click(screen.getByRole('button', { name: /^Lưu$/i }));
    expect(onSave).not.toHaveBeenCalled();
    expect(
      screen.getByText('Khi nhập số lượng tồn kho ban đầu, giá vốn và giá bán phải lớn hơn 0.')
    ).toBeInTheDocument();
    fireEvent.click(screen.getByText('Đã hiểu'));

    // Nhập giá vốn > 0 và giá bán > 0 -> Lưu thành công
    const moneyInputs = screen.getAllByPlaceholderText('0') as HTMLInputElement[];
    fireEvent.change(moneyInputs[0], { target: { value: '20000' } });
    fireEvent.change(moneyInputs[1], { target: { value: '30000' } });

    fireEvent.click(screen.getByRole('button', { name: /^Lưu$/i }));
    await waitFor(() => {
      expect(onSave).toHaveBeenCalledTimes(1);
    });
    expect(onSave.mock.calls[0][0]).toMatchObject({
      productName: 'Sữa kiểm thử',
      costPrice: 20000,
      sellingPrice: 30000,
      initialLots: [
        { expiryDate: '2099-11-11', quantity: 10 },
        { expiryDate: '2099-12-12', quantity: 5 },
      ],
    });
  });
});
