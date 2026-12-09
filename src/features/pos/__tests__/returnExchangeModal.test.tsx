import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ReturnExchangeModal } from '../components/modals/ReturnExchangeModal';
import { InvoiceListTab } from '../components/orders/InvoiceListTab';
import { posOrderApi, type ReturnRecord } from '../api/posOrderApi';
import { InvoiceDTO } from '../types/inventory.types';
import type { Product } from '../types/pos.types';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const invoice = new InvoiceDTO({
  orderUuid: 'order-1',
  invoiceId: 'HD2611120001',
  customerName: 'Nguyễn Văn A',
  status: 'COMPLETED',
  items: [
    {
      itemId: 'detail-1',
      productId: 'prod-ret-1',
      productName: 'Mì Hảo Hảo Tôm Chua Cay',
      sku: 'HH001',
      unitName: 'Gói',
      quantity: 3,
      unitPrice: 5000,
      actualPrice: 5000,
      discountAmount: 0,
      totalAmount: 15000,
    },
  ],
});

const availableProducts: Product[] = [
  {
    id: 'prod-new-1',
    sku: 'CC330',
    barcode: '8934563138165',
    name: 'Coca-Cola Lon 330ml',
    category: 'Đồ uống',
    baseUnit: 'Lon',
    basePrice: 10000,
    costPrice: 7000,
    quantityOnHand: 48,
    unitPrices: [
      { unitId: 'u-lon', unitName: 'Lon', conversionRate: 1, price: 10000, isBaseUnit: true },
      { unitId: 'u-thung', unitName: 'Thùng (24 Lon)', conversionRate: 24, price: 230000, isBaseUnit: false },
    ],
  },
  {
    id: 'prod-new-2',
    sku: 'PEP330',
    barcode: '8934588012345',
    name: 'Pepsi Lon 330ml',
    category: 'Đồ uống',
    baseUnit: 'Lon',
    basePrice: 10000,
    costPrice: 7000,
    quantityOnHand: 30,
  },
];

describe('ReturnExchangeModal new item barcode scan & search', () => {
  it('reduces debt without checking drawer cash for a credit sale return', async () => {
    const apiSpy = vi
      .spyOn(posOrderApi, 'returnExchangeOrder')
      .mockResolvedValue({ orderCode: 'DT2611120001' });
    const onSaved = vi.fn();
    const debtInvoice = new InvoiceDTO({
      ...invoice,
      paymentMethod: 'CREDIT',
      items: [{ ...invoice.items[0], batchId: 'lot-a' }],
    });
    render(
      <ReturnExchangeModal
        isOpen
        invoice={debtInvoice}
        availableProducts={availableProducts}
        currentDrawerCash={0}
        onClose={vi.fn()}
        onSaved={onSaved}
      />
    );

    fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '1' } });
    expect(screen.getByText(/Trừ công nợ khách hàng/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Xác Nhận Đổi \/ Trả Hàng/ }));

    await waitFor(() =>
      expect(apiSpy).toHaveBeenCalledWith(
        'order-1',
        expect.objectContaining({
          settlementMethod: 'REDUCE_DEBT',
          returnedItems: [expect.objectContaining({ quantity: 1, batchId: 'lot-a' })],
        }),
        expect.any(String)
      )
    );
    expect(onSaved).toHaveBeenCalledWith({
      invoiceId: 'HD2611120001',
      returnOrderCode: 'DT2611120001',
    });
  });

  it('allows choosing return condition before entering quantity', () => {
    render(
      <ReturnExchangeModal
        isOpen
        invoice={invoice}
        availableProducts={availableProducts}
        currentDrawerCash={500000}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />
    );
    const condition = screen.getByLabelText(
      'Tình trạng hàng trả Mì Hảo Hảo Tôm Chua Cay'
    ) as HTMLSelectElement;
    expect(condition.disabled).toBe(false);
    fireEvent.change(condition, { target: { value: 'Damaged' } });
    expect(condition.value).toBe('Damaged');
  });

  it('shows the backend reason inline when a return is rejected with 422', async () => {
    vi.spyOn(posOrderApi, 'returnExchangeOrder').mockRejectedValue({
      response: { status: 422, data: { code: 'RETURN_BATCH_EXPIRED', message: 'Lô đã hết hạn sử dụng.' } },
    });
    const onSaved = vi.fn();
    const tracedInvoice = new InvoiceDTO({
      ...invoice,
      items: [{ ...invoice.items[0], batchId: 'lot-a' }],
    });
    render(
      <ReturnExchangeModal
        isOpen
        invoice={tracedInvoice}
        availableProducts={availableProducts}
        currentDrawerCash={500000}
        onClose={vi.fn()}
        onSaved={onSaved}
      />
    );

    fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '1' } });
    fireEvent.click(screen.getByRole('button', { name: /Xác Nhận Đổi \/ Trả Hàng/ }));

    expect(
      await screen.findByText('Lỗi khi xử lý đổi/trả hàng: Lô đã hết hạn sử dụng.')
    ).toBeTruthy();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('requires damaged condition before returning an expired lot', async () => {
    const { httpClient } = await import('../../../api/httpClient');
    vi.spyOn(httpClient, 'get').mockResolvedValue({
      data: { data: [{ batchId: 'lot-expired', expiryDate: '2020-01-01T00:00:00' }] },
    });
    const apiSpy = vi.spyOn(posOrderApi, 'returnExchangeOrder').mockResolvedValue({});
    const onSaved = vi.fn();
    const tracedInvoice = new InvoiceDTO({
      ...invoice,
      branchId: 'BR-01',
      items: [
        {
          ...invoice.items[0],
          stockAllocations: [
            { branchStockId: 'lot-expired', batchCode: 'EXP', quantityBase: 3, returnedBase: 0 },
          ],
        },
      ],
    });
    render(
      <ReturnExchangeModal
        isOpen
        invoice={tracedInvoice}
        availableProducts={availableProducts}
        currentDrawerCash={500000}
        onClose={vi.fn()}
        onSaved={onSaved}
      />
    );
    await screen.findByText(/HSD: 01\/01\/2020/);
    fireEvent.change(screen.getByLabelText('Số lượng hoàn lô EXP'), { target: { value: '1' } });
    fireEvent.click(screen.getByRole('button', { name: /Xác Nhận Đổi \/ Trả Hàng/ }));

    expect(screen.getByRole('alert').textContent).toContain('không thể nhập lại kho bán');
    expect(apiSpy).not.toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('sends the selected sold lot and damaged condition for a returned item', async () => {
    const apiSpy = vi
      .spyOn(posOrderApi, 'returnExchangeOrder')
      .mockResolvedValue({ orderCode: 'DT2611120002' });
    const onSaved = vi.fn();
    const tracedInvoice = new InvoiceDTO({
      ...invoice,
      items: [
        {
          ...invoice.items[0],
          stockAllocations: [
            { branchStockId: 'lot-a', batchCode: 'A', quantityBase: 1, returnedBase: 0 },
            { branchStockId: 'lot-b', batchCode: 'B', quantityBase: 2, returnedBase: 0 },
          ],
        },
      ],
    });
    render(
      <ReturnExchangeModal
        isOpen
        invoice={tracedInvoice}
        availableProducts={availableProducts}
        currentDrawerCash={500000}
        onClose={vi.fn()}
        onSaved={onSaved}
      />
    );

    fireEvent.change(screen.getByLabelText('Số lượng hoàn lô B'), { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText('Tình trạng hàng trả Mì Hảo Hảo Tôm Chua Cay'), {
      target: { value: 'Damaged' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Xác Nhận Đổi \/ Trả Hàng/ }));

    await waitFor(() =>
      expect(apiSpy).toHaveBeenCalledWith(
        'order-1',
        expect.objectContaining({
          returnedItems: [
            expect.objectContaining({ batchId: 'lot-b', condition: 'Damaged', quantity: 1 }),
          ],
        }),
        expect.any(String)
      )
    );
    expect(onSaved).toHaveBeenCalled();
  });

  it('adds exchange product immediately on exact barcode scan and increments on second scan', () => {
    render(
      <ReturnExchangeModal
        isOpen
        invoice={invoice}
        availableProducts={availableProducts}
        currentDrawerCash={500000}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />
    );

    const searchInput = screen.getByLabelText('Quét Barcode hoặc tìm sản phẩm đổi mới');
    fireEvent.change(searchInput, { target: { value: '8934563138165' } });
    fireEvent.keyDown(searchInput, { key: 'Enter' });

    expect(screen.getByText('Coca-Cola Lon 330ml')).toBeTruthy();
    expect(screen.getAllByText('10.000 đ').length).toBeGreaterThanOrEqual(2);

    fireEvent.change(searchInput, { target: { value: '8934563138165' } });
    fireEvent.keyDown(searchInput, { key: 'Enter' });

    const qtyInput = screen.getByDisplayValue('2') as HTMLInputElement;
    expect(qtyInput.value).toBe('2');
    expect(screen.getAllByText('20.000 đ').length).toBeGreaterThanOrEqual(1);
  });

  it('shows dropdown results when typing partial name and adds clicked product', async () => {
    render(
      <ReturnExchangeModal
        isOpen
        invoice={invoice}
        availableProducts={availableProducts}
        currentDrawerCash={500000}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />
    );

    const searchInput = screen.getByLabelText('Quét Barcode hoặc tìm sản phẩm đổi mới');
    fireEvent.change(searchInput, { target: { value: 'Pepsi' } });

    const option = await screen.findByText('Pepsi Lon 330ml');
    fireEvent.click(option);

    expect(screen.getByText('Pepsi Lon 330ml')).toBeTruthy();
  });

  it('requires non-empty note when OTHER reason is selected', () => {
    const apiSpy = vi.spyOn(posOrderApi, 'returnExchangeOrder').mockResolvedValue({});
    const onSaved = vi.fn();

    render(
      <ReturnExchangeModal
        isOpen
        invoice={invoice}
        availableProducts={availableProducts}
        currentDrawerCash={500000}
        onClose={vi.fn()}
        onSaved={onSaved}
      />
    );

    const searchInput = screen.getByLabelText('Quét Barcode hoặc tìm sản phẩm đổi mới');
    fireEvent.change(searchInput, { target: { value: '8934563138165' } });
    fireEvent.keyDown(searchInput, { key: 'Enter' });

    const reasonSelect = screen.getByDisplayValue('Lỗi do nhà sản xuất');
    fireEvent.change(reasonSelect, { target: { value: 'OTHER' } });

    fireEvent.click(screen.getByRole('button', { name: /Xác Nhận Đổi \/ Trả Hàng/ }));
    expect(screen.getByRole('alert').textContent).toBe(
      'Vui lòng nhập chi tiết lý do đổi/trả hàng vào ô ghi chú!'
    );
    expect(apiSpy).not.toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('splits a return across sold lots and hides unrelated branch lots', async () => {
    const { httpClient } = await import('../../../api/httpClient');
    vi.spyOn(httpClient, 'get').mockResolvedValue({
      data: {
        data: [
          {
            batchId: 'lot-a',
            batchCode: 'BATCH-A',
            expiryDate: '2026-12-15T00:00:00',
            daysLeft: 2,
            availableQty: 2,
            status: 'Active',
          },
          { batchId: 'lot-c', batchCode: 'BATCH-C', daysLeft: 11, availableQty: 25, status: 'Active' },
          {
            batchId: 'lot-exp',
            batchCode: 'BATCH-EXP',
            daysLeft: -3,
            availableQty: 5,
            status: 'Active',
          },
        ],
      },
    });

    const apiSpy = vi
      .spyOn(posOrderApi, 'returnExchangeOrder')
      .mockResolvedValue({ orderCode: 'DT2611120003' });
    const onSaved = vi.fn();
    const fefoInvoice = new InvoiceDTO({
      ...invoice,
      branchId: 'BR-01',
      items: [
        {
          ...invoice.items[0],
          stockAllocations: [
            { branchStockId: 'lot-a', batchCode: 'BATCH-A', quantityBase: 1, returnedBase: 0 },
            { branchStockId: 'lot-b', batchCode: 'BATCH-B', quantityBase: 2, returnedBase: 0 },
          ],
        },
      ],
    });

    render(
      <ReturnExchangeModal
        isOpen
        invoice={fefoInvoice}
        availableProducts={availableProducts}
        currentDrawerCash={500000}
        onClose={vi.fn()}
        onSaved={onSaved}
      />
    );

    await waitFor(() => expect(screen.getByText(/HSD: 15\/12\/2026/)).toBeTruthy());
    expect(screen.queryByText(/BATCH-C/)).toBeNull();
    fireEvent.change(screen.getByLabelText('Số lượng hoàn lô BATCH-A'), { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText('Số lượng hoàn lô BATCH-B'), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: /Xác Nhận Đổi \/ Trả Hàng/ }));

    await waitFor(() =>
      expect(apiSpy).toHaveBeenCalledWith(
        'order-1',
        expect.objectContaining({
          returnedItems: [
            expect.objectContaining({ batchId: 'lot-a', condition: 'Restock', quantity: 1 }),
            expect.objectContaining({ batchId: 'lot-b', condition: 'Restock', quantity: 2 }),
          ],
        }),
        expect.any(String)
      )
    );
    expect(onSaved).toHaveBeenCalledWith({
      invoiceId: 'HD2611120001',
      returnOrderCode: 'DT2611120003',
    });
  });

  it('does not fabricate a fake pack unit for a single-unit exchange product', () => {
    render(
      <ReturnExchangeModal
        isOpen
        invoice={invoice}
        availableProducts={availableProducts}
        currentDrawerCash={500000}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />
    );

    const searchInput = screen.getByLabelText('Quét Barcode hoặc tìm sản phẩm đổi mới');
    fireEvent.change(searchInput, { target: { value: '8934588012345' } });
    fireEvent.keyDown(searchInput, { key: 'Enter' });

    expect(screen.getByText('Pepsi Lon 330ml')).toBeTruthy();
    expect(screen.queryByText(/Thùng \(x10/)).toBeNull();
  });

  it('loads bank accounts, renders VietQR preview, and submits chosen financeAccountId on extra transfer', async () => {
    vi.spyOn(posOrderApi, 'getPosBankAccounts').mockResolvedValue([
      {
        id: 'bank-branch-1',
        accountName: 'TK Ba Đình',
        bankCode: 'MB',
        bankName: 'MBBank',
        accountNumber: '0123456789',
        accountHolderName: 'NGUYEN VAN A',
        scope: 'Branch',
        isDefaultForVietQr: true,
      },
      {
        id: 'bank-shared-2',
        accountName: 'TK Dùng Chung',
        bankCode: 'VCB',
        bankName: 'Vietcombank',
        accountNumber: '0987654321',
        accountHolderName: 'CONG TY AN NHIEN',
        scope: 'Shared',
        isDefaultForVietQr: false,
      },
    ]);
    const apiSpy = vi
      .spyOn(posOrderApi, 'returnExchangeOrder')
      .mockResolvedValue({ orderCode: 'DT2612090001' });

    const branchInvoice = new InvoiceDTO({ ...invoice, branchId: 'BR-01' });
    render(
      <ReturnExchangeModal
        isOpen
        invoice={branchInvoice}
        availableProducts={availableProducts}
        currentDrawerCash={500000}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />
    );

    const searchInput = screen.getByLabelText('Quét Barcode hoặc tìm sản phẩm đổi mới');
    fireEvent.change(searchInput, { target: { value: '8934563138165' } });
    fireEvent.keyDown(searchInput, { key: 'Enter' });

    fireEvent.click(screen.getByLabelText('Chuyển khoản / VietQR'));

    const bankSelect = (await screen.findByLabelText('Tài khoản nhận chuyển khoản đổi trả')) as HTMLSelectElement;
    expect(bankSelect.value).toBe('bank-branch-1');
    fireEvent.change(bankSelect, { target: { value: 'bank-shared-2' } });

    const qrImg = screen.getByAltText('Mã VietQR thu thêm 10.000 đ') as HTMLImageElement;
    expect(qrImg.src).toContain('VCB-0987654321');
    expect(qrImg.src).toContain('amount=10000');

    fireEvent.click(screen.getByRole('button', { name: /Xác Nhận Đổi \/ Trả Hàng/ }));
    await waitFor(() =>
      expect(apiSpy).toHaveBeenCalledWith(
        'order-1',
        expect.objectContaining({
          settlementMethod: 'VIETQR',
          financeAccountId: 'bank-shared-2',
        }),
        expect.any(String)
      )
    );
  });

  it('displays branch safe balance for Store Owner and blocks refund when safe cash is insufficient', () => {
    render(
      <ReturnExchangeModal
        isOpen
        invoice={invoice}
        availableProducts={availableProducts}
        isStoreOwner
        cashFundSource="SAFE"
        currentDrawerCash={2000}
        refundSourceLabel="Két sắt của chi nhánh hóa đơn"
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />
    );

    fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '1' } });
    expect(screen.getAllByText(/Số dư két sắt:/).length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByText(/Tiền mặt két ca:/)).toBeNull();
    expect(screen.getByText(/Két sắt chi nhánh hiện có/)).toBeTruthy();
    const confirmBtn = screen.getByRole('button', { name: /Xác Nhận Đổi \/ Trả Hàng/ }) as HTMLButtonElement;
    expect(confirmBtn.disabled).toBe(true);
  });

  it('InvoiceListTab net revenue KPI includes new exchange goods from chained DT02 -> DT03 records', () => {
    const inv1 = new InvoiceDTO({
      orderUuid: 'ord-1',
      invoiceId: 'HD261209141840709',
      status: 'COMPLETED',
      finalPaidAmount: 20000,
      debtAmount: 0,
      items: [],
    });
    const inv2 = new InvoiceDTO({
      orderUuid: 'ord-2',
      invoiceId: 'HD261209142820330',
      status: 'COMPLETED',
      finalPaidAmount: 39000,
      debtAmount: 0,
      items: [],
    });
    const returnRecordsByOrder: Record<string, ReturnRecord[]> = {
      HD261209142820330: [
        {
          code: 'DT261209143014315',
          orderId: 'dt-2',
          sourceOrderCode: 'HD261209142820330',
          rootOrderCode: 'HD261209142820330',
          createdAt: '09/12 14:30',
          createdAtMs: 1,
          cashierName: 'Chủ cửa hàng',
          paymentMethod: 'VIETQR',
          paymentMethodLabel: 'Chuyển khoản',
          returnedAmount: 9750,
          newGoodsAmount: 20000,
          netAmount: 10250,
          returnedItems: [],
          reasonLabel: 'Lỗi',
          extraNote: '',
          newItems: [],
          canExchangeAgain: true,
          rawOrder: { id: 'dt-2', orderCode: 'DT261209143014315' },
        },
        {
          code: 'DT261209144017306',
          orderId: 'dt-3',
          sourceOrderCode: 'DT261209143014315',
          rootOrderCode: 'HD261209142820330',
          createdAt: '09/12 14:40',
          createdAtMs: 2,
          cashierName: 'Chủ cửa hàng',
          paymentMethod: 'CASH',
          paymentMethodLabel: 'Tiền mặt',
          returnedAmount: 10000,
          newGoodsAmount: 0,
          netAmount: -10000,
          returnedItems: [],
          reasonLabel: 'Đổi ý',
          extraNote: '',
          newItems: [],
          canExchangeAgain: false,
          rawOrder: { id: 'dt-3', orderCode: 'DT261209144017306' },
        },
      ],
    };

    render(
      <InvoiceListTab
        invoices={[inv1, inv2]}
        returnRecordsByOrder={returnRecordsByOrder}
        isLoading={false}
        loadError={null}
        isStoreOwner
        filterKey="test"
        onPrintInvoice={vi.fn()}
        onOpenReturnExchange={vi.fn()}
        onOpenCancelInvoice={vi.fn()}
        onOpenReturnDetail={vi.fn()}
      />
    );

    expect(screen.getByText('59.250 đ')).toBeTruthy();
  });
});
