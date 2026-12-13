import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import '@testing-library/jest-dom/vitest';
import { PosPaymentPanel } from '../components/PosPaymentPanel';
import { PosCartTable, validateManualCartItems } from '../components/PosCartTable';
import { PosHeader } from '../components/PosHeader';
import { PosReceiptModal } from '../components/PosReceiptModal';
import { collectReturnRecords } from '../api/posOrderApi';
import type { CartItem, Customer, Product, ReceiptData } from '../types/pos.types';

vi.mock('../../../stores/useAuthStore', () => ({
  useAuthStore: () => ({
    user: {
      id: 'owner-1',
      fullName: 'Trần Minh Chủ Tiệm',
      role: 'STORE_OWNER',
    },
  }),
}));

const sampleCustomer: Customer = {
  id: 'cust-1',
  code: 'KH001',
  name: 'Nguyễn Văn Hưng',
  phone: '0901234567',
  loyaltyPoints: 0,
  debtCount: 0,
  currentDebt: 0,
};

describe('PosPaymentPanel — Split Payment & Clean Debt Ledger', () => {
  it('opens 3-dots menu and activates split payment mode', () => {
    const onPaymentMethodChange = vi.fn();
    const onSplitPaymentChange = vi.fn();

    render(
      <PosPaymentPanel
        customer={sampleCustomer}
        onSelectCustomer={vi.fn()}
        onOpenAddCustomerModal={vi.fn()}
        totalItemAmount={150000}
        totalItemQuantity={2}
        orderDiscountPercent={0}
        couponCode=""
        onCouponCodeChange={vi.fn()}
        usePoints={false}
        onToggleUsePoints={vi.fn()}
        paymentMethod="cash"
        onPaymentMethodChange={onPaymentMethodChange}
        cashTendered={100000}
        onCashTenderedChange={vi.fn()}
        onSplitPaymentChange={onSplitPaymentChange}
        onSubmitCheckout={vi.fn()}
        customerSearchList={[sampleCustomer]}
      />
    );

    const moreBtn = screen.getByRole('button', { name: 'Tùy chọn thanh toán kết hợp' });
    fireEvent.click(moreBtn);
    const splitOption = screen.getByRole('menuitem', { name: /Thanh toán kết hợp/i });
    fireEvent.click(splitOption);

    expect(onPaymentMethodChange).toHaveBeenCalledWith('mixed');
    expect(onSplitPaymentChange).toHaveBeenCalledWith({
      cashAmount: 100000,
      bankAmount: 50000,
      debtAmount: 0,
    });
  });

  it('renders split payment allocation inputs and clean debt ledger when debt is used', () => {
    render(
      <PosPaymentPanel
        customer={sampleCustomer}
        onSelectCustomer={vi.fn()}
        onOpenAddCustomerModal={vi.fn()}
        totalItemAmount={122000}
        totalItemQuantity={1}
        orderDiscountPercent={0}
        couponCode=""
        onCouponCodeChange={vi.fn()}
        usePoints={false}
        onToggleUsePoints={vi.fn()}
        paymentMethod="mixed"
        onPaymentMethodChange={vi.fn()}
        cashTendered={0}
        onCashTenderedChange={vi.fn()}
        splitPayment={{ cashAmount: 100000, bankAmount: 0, debtAmount: 22000 }}
        onSplitPaymentChange={vi.fn()}
        onSubmitCheckout={vi.fn()}
        customerSearchList={[sampleCustomer]}
      />
    );

    expect(screen.getByLabelText('Số tiền mặt')).toHaveValue('100.000');
    expect(screen.getByLabelText('Số tiền ghi nợ')).toHaveValue('22.000');
    expect(screen.getByText('Đã đủ')).toBeInTheDocument();
    expect(screen.getByText('Nợ hiện tại')).toBeInTheDocument();
    expect(screen.getByText('Tổng nợ sau đơn')).toBeInTheDocument();
    expect(screen.getByText('22.000 đ')).toBeInTheDocument();
  });

  it('disables checkout button and blocks repeated clicks while isSubmitting is true', () => {
    const onSubmitCheckout = vi.fn();

    render(
      <PosPaymentPanel
        customer={sampleCustomer}
        onSelectCustomer={vi.fn()}
        onOpenAddCustomerModal={vi.fn()}
        totalItemAmount={50000}
        totalItemQuantity={1}
        orderDiscountPercent={0}
        couponCode=""
        onCouponCodeChange={vi.fn()}
        usePoints={false}
        onToggleUsePoints={vi.fn()}
        paymentMethod="cash"
        onPaymentMethodChange={vi.fn()}
        cashTendered={50000}
        onCashTenderedChange={vi.fn()}
        onSubmitCheckout={onSubmitCheckout}
        customerSearchList={[sampleCustomer]}
        isSubmitting={true}
      />
    );

    const submitBtn = screen.getByRole('button', { name: 'ĐANG XỬ LÝ...' });
    expect(submitBtn).toBeDisabled();
    fireEvent.click(submitBtn);
    fireEvent.click(submitBtn);
    expect(onSubmitCheckout).not.toHaveBeenCalled();
  });

  it('shows active bank account dropdown for VietQR and Mixed payments when bankAmount > 0', () => {
    const onSelectBankAccount = vi.fn();
    const bankOptions = [
      {
        id: 'bank-branch-1',
        accountName: 'VCB Cầu Giấy',
        bankCode: 'VCB',
        bankName: 'Vietcombank',
        accountNumber: '0123456789',
        accountHolderName: 'NGUYEN VAN A',
        scope: 'Branch',
        isDefaultForVietQr: true,
      },
      {
        id: 'bank-shared-1',
        accountName: 'MB Tổng Toàn Chuỗi',
        bankCode: 'MB',
        bankName: 'MBBank',
        accountNumber: '0987654321',
        accountHolderName: 'NGUYEN VAN A',
        scope: 'Shared',
        isDefaultForVietQr: false,
      },
    ];

    const { rerender } = render(
      <PosPaymentPanel
        customer={sampleCustomer}
        onSelectCustomer={vi.fn()}
        onOpenAddCustomerModal={vi.fn()}
        totalItemAmount={150000}
        totalItemQuantity={1}
        orderDiscountPercent={0}
        couponCode=""
        onCouponCodeChange={vi.fn()}
        usePoints={false}
        onToggleUsePoints={vi.fn()}
        paymentMethod="vietqr"
        onPaymentMethodChange={vi.fn()}
        cashTendered={0}
        onCashTenderedChange={vi.fn()}
        bankAccounts={bankOptions}
        selectedBankAccountId="bank-branch-1"
        onSelectBankAccount={onSelectBankAccount}
        onSubmitCheckout={vi.fn()}
        customerSearchList={[sampleCustomer]}
      />
    );

    const qrSelect = screen.getByLabelText('Tài khoản nhận chuyển khoản') as HTMLSelectElement;
    expect(qrSelect.value).toBe('bank-branch-1');
    expect(qrSelect.options[0].textContent).toBe('VCB · 0123456789 — VCB Cầu Giấy (Mặc định)');
    expect(qrSelect.options[1].textContent).toBe('MB · 0987654321 — MB Tổng Toàn Chuỗi');
    fireEvent.change(qrSelect, { target: { value: 'bank-shared-1' } });
    expect(onSelectBankAccount).toHaveBeenCalledWith('bank-shared-1');

    // Mixed với bankAmount = 0 -> ẩn dropdown ngân hàng
    rerender(
      <PosPaymentPanel
        customer={sampleCustomer}
        onSelectCustomer={vi.fn()}
        onOpenAddCustomerModal={vi.fn()}
        totalItemAmount={150000}
        totalItemQuantity={1}
        orderDiscountPercent={0}
        couponCode=""
        onCouponCodeChange={vi.fn()}
        usePoints={false}
        onToggleUsePoints={vi.fn()}
        paymentMethod="mixed"
        onPaymentMethodChange={vi.fn()}
        cashTendered={0}
        onCashTenderedChange={vi.fn()}
        splitPayment={{ cashAmount: 100000, bankAmount: 0, debtAmount: 50000 }}
        onSplitPaymentChange={vi.fn()}
        bankAccounts={bankOptions}
        selectedBankAccountId="bank-shared-1"
        onSelectBankAccount={onSelectBankAccount}
        onSubmitCheckout={vi.fn()}
        customerSearchList={[sampleCustomer]}
      />
    );
    expect(screen.queryByLabelText('Tài khoản nhận chuyển khoản')).not.toBeInTheDocument();

    // Mixed với bankAmount > 0 -> hiện dropdown chọn TK ngân hàng ngay trong khối thanh toán kết hợp
    rerender(
      <PosPaymentPanel
        customer={sampleCustomer}
        onSelectCustomer={vi.fn()}
        onOpenAddCustomerModal={vi.fn()}
        totalItemAmount={150000}
        totalItemQuantity={1}
        orderDiscountPercent={0}
        couponCode=""
        onCouponCodeChange={vi.fn()}
        usePoints={false}
        onToggleUsePoints={vi.fn()}
        paymentMethod="mixed"
        onPaymentMethodChange={vi.fn()}
        cashTendered={0}
        onCashTenderedChange={vi.fn()}
        splitPayment={{ cashAmount: 50000, bankAmount: 100000, debtAmount: 0 }}
        onSplitPaymentChange={vi.fn()}
        bankAccounts={bankOptions}
        selectedBankAccountId="bank-shared-1"
        onSelectBankAccount={onSelectBankAccount}
        onSubmitCheckout={vi.fn()}
        customerSearchList={[sampleCustomer]}
      />
    );
    const mixedSelect = screen.getByLabelText('Tài khoản nhận chuyển khoản') as HTMLSelectElement;
    expect(mixedSelect.value).toBe('bank-shared-1');
  });
});

describe('PosCartTable — Manual Item Batch Expiry Field', () => {
  it('shows expiry date input only when product hasBatches is enabled', () => {
    const manualItemNoBatch: CartItem = {
      id: 'manual-1',
      product: {
        id: 'manual-1',
        sku: 'SP001',
        barcode: 'SP001',
        name: 'Nước rửa chén',
        category: 'Khác',
        baseUnit: 'Chai',
        basePrice: 30000,
        costPrice: 20000,
        quantityOnHand: 10,
        hasBatches: false,
      },
      unit: 'Chai',
      quantity: 1,
      unitPrice: 30000,
      discountPerItem: 0,
      discountType: 'vnd',
      actualPrice: 30000,
      totalAmount: 30000,
    };

    const { rerender } = render(
      <PosCartTable
        cart={[manualItemNoBatch]}
        onUpdateQuantity={vi.fn()}
        onRemoveItem={vi.fn()}
        onUpdateManualItem={vi.fn()}
        orderNote=""
        onOrderNoteChange={vi.fn()}
      />
    );

    expect(screen.queryByLabelText('Hạn sử dụng')).not.toBeInTheDocument();

    const manualItemWithBatch: CartItem = {
      ...manualItemNoBatch,
      expiryDate: '2026-12-31',
      product: { ...manualItemNoBatch.product, hasBatches: true },
    };

    rerender(
      <PosCartTable
        cart={[manualItemWithBatch]}
        onUpdateQuantity={vi.fn()}
        onRemoveItem={vi.fn()}
        onUpdateManualItem={vi.fn()}
        orderNote=""
        onOrderNoteChange={vi.fn()}
      />
    );

    expect(screen.getByLabelText('Hạn sử dụng')).toHaveValue('2026-12-31');
  });

  it('supports GRN-style inline quick search by name/SKU/barcode with unit expansion on manual line', () => {
    const existingMilk: Product = {
      id: 'prod-milk-1',
      sku: 'AN-SUA-01',
      barcode: '893000111222',
      name: 'Sữa tươi Mộc Châu 900ml',
      category: 'Sữa',
      baseUnit: 'Chai',
      basePrice: 39000,
      costPrice: 30000,
      quantityOnHand: 12,
      hasBatches: true,
      unitPrices: [
        { unitId: 'u-chai', unitName: 'Chai', conversionRate: 1, price: 39000, isBaseUnit: true },
        { unitId: 'u-thung', unitName: 'Thùng', conversionRate: 12, price: 450000, isBaseUnit: false, barcode: '893000111299' },
      ],
    };
    const blankManual: CartItem = {
      id: 'manual-2',
      product: {
        id: 'manual-2',
        sku: '',
        barcode: '',
        name: '893000111299',
        category: 'Khác',
        baseUnit: 'Cái',
        basePrice: 0,
        costPrice: 0,
        quantityOnHand: 9999,
        hasBatches: false,
      },
      unit: 'Cái',
      quantity: 1,
      unitPrice: 0,
      discountPerItem: 0,
      discountType: 'vnd',
      actualPrice: 0,
      totalAmount: 0,
    };
    const onSelectManualProduct = vi.fn();

    render(
      <PosCartTable
        cart={[blankManual]}
        catalogProducts={[existingMilk]}
        onUpdateQuantity={vi.fn()}
        onRemoveItem={vi.fn()}
        onSelectManualProduct={onSelectManualProduct}
        orderNote=""
        onOrderNoteChange={vi.fn()}
      />
    );

    const quickSearchInput = screen.getByLabelText('Tìm nhanh sản phẩm theo tên, SKU hoặc mã vạch');
    fireEvent.focus(quickSearchInput);
    expect(screen.getByText('Chai')).toBeInTheDocument();
    expect(screen.getByText('Thùng')).toBeInTheDocument();

    // Quét barcode của ĐVT Thùng + nhấn Enter -> chọn đúng sản phẩm + đúng ĐVT Thùng
    fireEvent.keyDown(quickSearchInput, { key: 'Enter' });
    expect(onSelectManualProduct).toHaveBeenCalledWith(
      'manual-2',
      existingMilk,
      expect.objectContaining({ unitId: 'u-thung', unitName: 'Thùng', conversionRate: 12, price: 450000 })
    );

    // Đồng thời ô quét/gõ Mã/Barcode vẫn hiển thị song song
    expect(screen.getByLabelText('Mã hàng hoặc Barcode')).toBeInTheDocument();
  });

  it('requires both selling price and cost price (> 0) for quick-import manual lines and shows inline error', () => {
    const manualMissingBoth: CartItem = {
      id: 'manual-val-1',
      product: {
        id: 'manual-val-1',
        sku: 'AN-RAU-01',
        barcode: 'AN-RAU-01',
        name: 'Cải ngọt hữu cơ VietGAP 500g',
        category: 'Rau củ',
        baseUnit: 'Túi',
        basePrice: 0,
        costPrice: 0,
        quantityOnHand: 0,
        hasBatches: false,
      },
      matchedProductId: 'prod-rau-1',
      unit: 'Túi',
      quantity: 2,
      unitPrice: 0,
      discountPerItem: 0,
      discountType: 'vnd',
      actualPrice: 0,
      totalAmount: 0,
    };

    expect(validateManualCartItems([manualMissingBoth])).toContain('giá bán lớn hơn 0');
    expect(
      validateManualCartItems([{ ...manualMissingBoth, unitPrice: 22000, actualPrice: 22000, totalAmount: 44000 }])
    ).toContain('giá vốn lớn hơn 0');
    expect(
      validateManualCartItems([
        {
          ...manualMissingBoth,
          unitPrice: 22000,
          actualPrice: 22000,
          totalAmount: 44000,
          product: { ...manualMissingBoth.product, costPrice: 14000 },
        },
      ])
    ).toBeNull();

    render(
      <PosCartTable
        cart={[manualMissingBoth]}
        onUpdateQuantity={vi.fn()}
        onRemoveItem={vi.fn()}
        orderNote=""
        onOrderNoteChange={vi.fn()}
      />
    );

    expect(screen.getByText('Bắt buộc nhập giá vốn và giá bán (> 0)')).toBeInTheDocument();
  });

  it('hides batch controls for existing non-batch products and provides existing-lot/new-lot picker with GRN validation for batch products', () => {
    const existingNonBatchItem: CartItem = {
      id: 'manual-existing-nobatch',
      product: {
        id: 'prod-nb-1',
        sku: 'NB-01',
        barcode: 'NB-01',
        name: 'Nước suối không lô',
        category: 'Đồ uống',
        baseUnit: 'Chai',
        basePrice: 8000,
        costPrice: 4000,
        quantityOnHand: 0,
        hasBatches: false,
      },
      matchedProductId: 'prod-nb-1',
      unit: 'Chai',
      quantity: 2,
      unitPrice: 8000,
      discountPerItem: 0,
      discountType: 'vnd',
      actualPrice: 8000,
      totalAmount: 16000,
    };

    const { unmount } = render(
      <PosCartTable
        cart={[existingNonBatchItem]}
        onUpdateQuantity={vi.fn()}
        onRemoveItem={vi.fn()}
        orderNote=""
        onOrderNoteChange={vi.fn()}
      />
    );

    expect(screen.queryByText('Theo lô')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Chọn lô nhập nhanh')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Hạn sử dụng')).not.toBeInTheDocument();
    unmount();

    const existingBatchItem: CartItem = {
      id: 'manual-existing-batch',
      product: {
        id: 'prod-b-1',
        sku: 'B-01',
        barcode: 'B-01',
        name: 'Sữa tươi quản lý lô',
        category: 'Sữa',
        baseUnit: 'Hộp',
        basePrice: 32000,
        costPrice: 20000,
        quantityOnHand: 5,
        hasBatches: true,
      },
      matchedProductId: 'prod-b-1',
      unit: 'Hộp',
      quantity: 3,
      unitPrice: 32000,
      discountPerItem: 0,
      discountType: 'vnd',
      actualPrice: 32000,
      totalAmount: 96000,
      expiryDate: '',
    };

    // Validation giống Tạo phiếu nhập: thiếu HSD hoặc HSD quá khứ đều bị chặn; HSD hợp lệ thì pass
    expect(validateManualCartItems([existingBatchItem])).toContain('quản lý theo lô');
    expect(validateManualCartItems([{ ...existingBatchItem, expiryDate: '2020-01-01' }])).toContain('quá khứ');
    expect(validateManualCartItems([{ ...existingBatchItem, expiryDate: '2099-12-31' }])).toBeNull();

    const onUpdateManualItem = vi.fn();
    render(
      <PosCartTable
        cart={[existingBatchItem]}
        onUpdateQuantity={vi.fn()}
        onRemoveItem={vi.fn()}
        onUpdateManualItem={onUpdateManualItem}
        manualProductBatchesById={{
          'prod-b-1': [
            {
              batchId: 'lot-1',
              batchCode: '20990615',
              expiryDate: '2099-06-15',
              quantityOnHand: 5,
              reservedQty: 0,
              availableQty: 5,
              status: 'ACTIVE',
            },
            {
              batchId: 'lot-expired',
              batchCode: '20200101',
              expiryDate: '2020-01-01',
              quantityOnHand: 2,
              reservedQty: 0,
              availableQty: 2,
              status: 'EXPIRED',
            },
          ],
        }}
        orderNote=""
        onOrderNoteChange={vi.fn()}
      />
    );

    // Không cho tắt checkbox Theo lô với SP đã có trong chi nhánh
    expect(screen.queryByText('Theo lô')).not.toBeInTheDocument();
    expect(screen.getByText('Bắt buộc chọn lô hoặc nhập HSD')).toBeInTheDocument();

    // Mở dropdown chọn lô: chỉ hiển thị lô còn hạn và tùy chọn + Thêm lô mới
    fireEvent.click(screen.getByRole('button', { name: 'Chọn lô nhập nhanh' }));
    expect(screen.getByText(/20990615 · HSD 15\/06\/2099/)).toBeInTheDocument();
    expect(screen.queryByText(/20200101/)).not.toBeInTheDocument();
    expect(screen.getByText('+ Thêm lô mới')).toBeInTheDocument();

    // Chọn lô có sẵn -> cập nhật expiryDate của lô đã chọn
    fireEvent.click(screen.getByText(/20990615 · HSD 15\/06\/2099/));
    expect(onUpdateManualItem).toHaveBeenCalledWith('manual-existing-batch', {
      expiryDate: '2099-06-15',
    });

    // Chuyển sang "+ Thêm lô mới" -> hiện ô chọn Hạn sử dụng
    fireEvent.click(screen.getByRole('button', { name: 'Chọn lô nhập nhanh' }));
    fireEvent.click(screen.getByText('+ Thêm lô mới'));
    expect(screen.getByLabelText('Hạn sử dụng')).toBeInTheDocument();
  });

  it('hides Chọn lô button on normal cart line when product hasBatches is false and shows it when true', () => {
    const onOpenInventoryLookup = vi.fn();
    const nonBatchCartItem: CartItem = {
      id: 'prod-nb-1',
      product: {
        id: 'prod-nb-1',
        sku: 'NB-01',
        barcode: '111',
        name: 'Khăn giấy không theo lô',
        category: 'Tạp hóa',
        baseUnit: 'Gói',
        basePrice: 12000,
        costPrice: 8000,
        quantityOnHand: 20,
        hasBatches: false,
      },
      quantity: 1,
      unit: 'Gói',
      unitPrice: 12000,
      discountType: 'vnd',
      discountPerItem: 0,
      actualPrice: 12000,
      totalAmount: 12000,
    };
    const batchCartItem: CartItem = {
      ...nonBatchCartItem,
      id: 'prod-b-1',
      product: {
        ...nonBatchCartItem.product,
        id: 'prod-b-1',
        sku: 'B-01',
        name: 'Sữa tươi theo lô',
        hasBatches: true,
      },
    };

    render(
      <PosCartTable
        cart={[nonBatchCartItem, batchCartItem]}
        onUpdateQuantity={vi.fn()}
        onRemoveItem={vi.fn()}
        onOpenInventoryLookup={onOpenInventoryLookup}
        orderNote=""
        onOrderNoteChange={vi.fn()}
      />
    );

    const pickBatchBtns = screen.getAllByRole('button', { name: 'Chọn lô' });
    expect(pickBatchBtns).toHaveLength(1);
    fireEvent.click(pickBatchBtns[0]);
    expect(onOpenInventoryLookup).toHaveBeenCalledWith(batchCartItem.product, 'prod-b-1');
  });
});

describe('PosHeader — Multi-Unit Product Search Dropdown', () => {
  it('lists all units of matching products and passes selected unit on click', () => {
    const cocaProduct: Product = {
      id: 'prod-coca',
      sku: 'COCA-01',
      barcode: '8935049500018',
      name: 'Coca-Cola Lon 330ml',
      category: 'Đồ uống',
      baseUnit: 'Lon',
      basePrice: 10000,
      costPrice: 7000,
      quantityOnHand: 48,
      hasBatches: false,
      unitPrices: [
        { unitId: 'u-lon', unitName: 'Lon', conversionRate: 1, price: 10000, isBaseUnit: true },
        { unitId: 'u-thung', unitName: 'Thùng', conversionRate: 24, price: 220000, isBaseUnit: false, barcode: '8935049500099' },
      ],
    };
    const onSelectProduct = vi.fn();
    const onSearchChange = vi.fn();

    render(
      <MemoryRouter>
        <PosHeader
          searchQuery="Coca"
          onSearchChange={onSearchChange}
          products={[cocaProduct]}
          onSelectProduct={onSelectProduct}
        />
      </MemoryRouter>
    );

    const input = screen.getByPlaceholderText('Tìm hàng hóa');
    fireEvent.focus(input);

    expect(screen.getByText('10.000')).toBeInTheDocument();
    expect(screen.getByText('220.000')).toBeInTheDocument();
    expect(screen.getByText('Thùng (×24)')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Thùng (×24)'));
    expect(onSelectProduct).toHaveBeenCalledWith(
      cocaProduct,
      expect.objectContaining({ unitId: 'u-thung', unitName: 'Thùng', conversionRate: 24, price: 220000 })
    );
  });
});

describe('PosReceiptModal — Partial Credit Prepayment & Customer Spacing (R18-BUG-02)', () => {
  const baseReceipt: ReceiptData = {
    orderCode: 'HD261206175957698',
    createdAt: '07/12/2026 01:00',
    storeName: 'SIÊU THỊ THỰC PHẨM AN NHIÊN',
    branchName: 'Chi nhánh Cầu Giấy',
    storeAddress: '123 Xuân Thủy, Cầu Giấy',
    storePhone: '02438229988',
    hotline: '02438229988',
    cashierName: 'Thu ngân An',
    customer: { name: 'Chị Thu Hà', phone: '0976543210', address: '28 Ngọc Hà', loyaltyPoints: 50 },
    items: [{ name: 'Gạo ST25', quantity: 1, unitPrice: 8950, totalAmount: 8950 }],
    totalItemAmount: 8950,
    orderDiscountAmount: 0,
    pointsDiscountAmount: 0,
    finalAmount: 8950,
    paymentMethodText: 'Ghi nợ · Trả trước một phần',
    cashTendered: 2000,
    debtAmount: 6950,
  };

  it('shows prepaid cash line and non-stuck customer spacing for partial-credit receipt', () => {
    const { container } = render(
      <PosReceiptModal isOpen={true} receiptData={baseReceipt} onClose={vi.fn()} />
    );

    expect(screen.getByText('Đã trả trước (Tiền mặt):')).toBeInTheDocument();
    expect(screen.getByText('2.000 đ')).toBeInTheDocument();
    expect(screen.getByText('Ghi nợ đơn:')).toBeInTheDocument();
    expect(screen.getAllByText('6.950 đ').length).toBeGreaterThanOrEqual(2);
    expect(container.textContent).toContain('Tên khách hàng: Chị Thu Hà');
    expect(container.textContent).toContain('Địa chỉ: 28 Ngọc Hà');
    expect(container.textContent).toContain('Số điện thoại: 0976543210');
  });

  it('hides prepaid cash line when entire order is on credit', () => {
    render(
      <PosReceiptModal
        isOpen={true}
        receiptData={{ ...baseReceipt, paymentMethodText: 'Ghi nợ', cashTendered: 0, debtAmount: 8950 }}
        onClose={vi.fn()}
      />
    );

    expect(screen.queryByText('Đã trả trước (Tiền mặt):')).not.toBeInTheDocument();
  });

  it('renders 58mm thermal 2-line layout and prints via browser without calling localhost:3300', () => {
    const fetchSpy = vi.spyOn(window, 'fetch');
    const printSpy = vi.spyOn(window, 'print').mockImplementation(() => {});

    const { container } = render(
      <PosReceiptModal
        isOpen={true}
        receiptData={baseReceipt}
        onClose={vi.fn()}
      />
    );

    expect(container.textContent).toContain('HÓA ĐƠN BÁN LẺ');
    expect(container.textContent).toContain('Đơn giá / Số lượng');
    expect(container.textContent).toContain('1. Gạo ST25');
    expect(container.textContent).toContain('1 x 8.950');
    expect(container.textContent).toContain('CẢM ƠN QUÝ KHÁCH & HẸN GẶP LẠI!');
    expect(screen.queryByText('Tự động in bill sau khi thanh toán')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /In bill/i }));

    expect(printSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy).not.toHaveBeenCalled();

    printSpy.mockRestore();
    fetchSpy.mockRestore();
  });
});

describe('collectReturnRecords — vi-VN Amount Separator Normalization (R19-BUG-04)', () => {
  it('normalizes comma-formatted returned item amounts from legacy backend notes to vi-VN dot format', () => {
    const grouped = collectReturnRecords([
      {
        id: 'dt-1',
        orderCode: 'DT261207182552390',
        orderDate: '2026-12-07T18:25:52Z',
        paymentMethod: 'CASH',
        totalAmount: 10000,
        note: "Đổi/Trả từ đơn 'HD261207175848482'. Tiền hàng trả: 4,475 đ. Tiền hàng mới: 10,000 đ. Chênh lệch: 5,525 đ. [HÀNG TRẢ: Mì Hảo Hảo x 1 Gói (Nhập lại kho) - 4,475 đ] [LÝ DO: EXCHANGE]",
        items: [],
      },
    ]);

    const rec = grouped['HD261207175848482']?.[0];
    expect(rec).toBeDefined();
    expect(rec?.returnedAmount).toBe(4475);
    expect(rec?.returnedItems[0]?.amountText).toBe('4.475 đ');
  });
});
