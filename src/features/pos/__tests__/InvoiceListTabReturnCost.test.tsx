import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { InvoiceListTab } from '../components/orders/InvoiceListTab';
import { InvoiceDTO, InvoiceItemDTO } from '../types/inventory.types';
import type { ReturnRecord } from '../api/posOrderApi';

describe('InvoiceListTab - return cost and gross profit for multi-unit sales', () => {
  it('computes 1 returned carton (not 6) when selling 2 cartons x 12 and returning 12 base units', () => {
    const invoice = new InvoiceDTO({
      orderUuid: 'ord-001',
      invoiceId: 'HD261210001',
      branchId: 'br-01',
      branchName: 'Chi nhánh 1',
      cashierId: 'u-01',
      cashierName: 'Chủ cửa hàng',
      customerId: 'cus-01',
      customerName: 'Khách lẻ',
      customerPhone: '',
      createdAt: '10/12/2026 10:00',
      createdAtIso: '2026-12-10T03:00:00Z',
      paymentMethod: 'CASH',
      paymentMethodLabel: 'Tiền mặt',
      status: 'COMPLETED',
      statusLabel: 'Hoàn thành',
      totalMerchandiseAmount: 600000,
      totalDiscount: 0,
      finalPaidAmount: 600000,
      cashTendered: 600000,
      changeAmount: 0,
      debtAmount: 0,
      paidDebtAmount: 0,
      items: [
        new InvoiceItemDTO({
          itemId: 'line-01',
          productId: 'prod-01',
          sku: 'SP01',
          productName: 'Sữa tươi thùng 12 hộp',
          unitName: 'Thùng',
          conversionRate: 12,
          quantity: 2,
          unitPrice: 300000,
          discountAmount: 0,
          totalAmount: 600000,
          costPriceAtSale: 240000,
          stockAllocations: [
            {
              branchStockId: 'bs-01',
              batchCode: 'LOT-01',
              quantityBase: 24,
              returnedBase: 12,
              costPerBase: 20000,
            },
          ],
        }),
      ],
    });

    const returnRecord: ReturnRecord = {
      code: 'DT261210001',
      orderId: 'ret-01',
      sourceOrderCode: 'HD261210001',
      rootOrderCode: 'HD261210001',
      createdAt: '10/12/2026 11:00',
      createdAtMs: Date.parse('2026-12-10T04:00:00Z'),
      cashierName: 'Chủ cửa hàng',
      paymentMethod: 'CASH',
      paymentMethodLabel: 'Tiền mặt',
      returnedAmount: 300000,
      newGoodsAmount: 0,
      netAmount: -300000,
      returnedItems: [
        {
          productName: 'Sữa tươi thùng 12 hộp',
          qtyText: '1 Thùng',
          conditionLabel: 'Nhập lại kho',
          amountText: '300.000 đ',
        },
      ],
      reasonLabel: 'Khách đổi ý',
      extraNote: null,
      newItems: [],
      canExchangeAgain: false,
      rawOrder: { id: 'ret-01', orderCode: 'DT261210001' } as ReturnRecord['rawOrder'],
    };

    render(
      <InvoiceListTab
        invoices={[invoice]}
        returnRecordsByOrder={{ HD261210001: [returnRecord] }}
        isLoading={false}
        loadError={null}
        isStoreOwner={true}
        filterKey="all"
        onPrintInvoice={vi.fn()}
        onOpenReturnExchange={vi.fn()}
        onOpenCancelInvoice={vi.fn()}
        onOpenReturnDetail={vi.fn()}
      />
    );

    // Expand invoice row to inspect cost and gross profit summary
    fireEvent.click(screen.getByText('HD261210001'));

    // 2 cartons sold (480.000đ cost), 1 carton returned (240.000đ cost) -> remaining cost = 240.000đ
    const remainingCostLabel = screen.getByText('Giá vốn còn lại');
    expect(remainingCostLabel.parentElement?.textContent).toContain('240.000');

    // Remaining revenue 300.000đ - remaining cost 240.000đ = 60.000đ gross profit
    const grossProfitLabel = screen.getByText('Lãi gộp sau trả');
    expect(grossProfitLabel.parentElement?.textContent).toContain('60.000');
  });
});
