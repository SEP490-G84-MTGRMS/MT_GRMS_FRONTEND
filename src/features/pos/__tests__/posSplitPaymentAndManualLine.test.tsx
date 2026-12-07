import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { PosPaymentPanel } from '../components/PosPaymentPanel';
import { PosCartTable } from '../components/PosCartTable';
import { PosReceiptModal } from '../components/PosReceiptModal';
import type { CartItem, Customer, ReceiptData } from '../types/pos.types';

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
  membershipTier: 'Standard',
  debtCount: 0,
  totalDebtPurchased: 0,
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
        onOpenVietQrModal={vi.fn()}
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
        onOpenVietQrModal={vi.fn()}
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
