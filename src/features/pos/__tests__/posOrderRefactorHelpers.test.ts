import { describe, expect, it } from 'vitest';
import {
  collectReturnRecords,
  isPreOrderRecord,
  isRetailInvoiceOrder,
  mapBackendOrderToInvoice,
  parsePreOrderPickupAndNotes,
  type RawOrderDto,
} from '../api/posOrderApi';
import { parseCancelOrderNote } from '../components/orders/InvoiceListTab';
import {
  computeNormalizedSplitPayments,
  upsertCartItem,
} from '../pages/PosCheckoutPage';
import type { Product } from '../types/pos.types';

describe('invoiceOrderHelpers', () => {
  it('chains multi-hop return orders (HD -> DT1 -> DT2) under the root invoice', () => {
    const orders: RawOrderDto[] = [
      { id: '1', orderCode: 'HD001', orderDate: '2026-12-01T08:00:00Z', totalAmount: 100000, finalAmount: 100000, status: 'Completed', items: [] },
      {
        id: '2',
        orderCode: 'DT001',
        orderDate: '2026-12-01T09:00:00Z',
        totalAmount: 50000,
        note: "Đổi/Trả từ đơn 'HD001'. Tiền hàng trả: 40.000 đ. [HÀNG TRẢ: Sữa tươi x 2 Hộp (Nguyên vẹn) - 40.000 đ] [LÝ DO: DEFECTIVE]",
        items: [{ id: 'it-dt1', productId: 'p1', productName: 'Bánh quy', quantity: 1, unitPrice: 50000, totalLineAmount: 50000 }],
      },
      {
        id: '3',
        orderCode: 'DT002',
        orderDate: '2026-12-01T10:00:00Z',
        totalAmount: 0,
        note: "Đổi/Trả từ đơn 'DT001'. Tiền hàng trả: 50.000 đ. [LÝ DO: CHANGE_MIND]",
        items: [],
      },
    ];

    const grouped = collectReturnRecords(orders);
    expect(grouped['HD001']).toHaveLength(2);
    expect(grouped['HD001'][0].code).toBe('DT001');
    expect(grouped['HD001'][0].returnedItems[0].productName).toBe('Sữa tươi');
    expect(grouped['HD001'][1].code).toBe('DT002');
    expect(grouped['HD001'][1].rootOrderCode).toBe('HD001');
  });

  it('parses cancel note and strips internal system tags', () => {
    const parsed = parseCancelOrderNote(
      'Đã hủy: Khách đổi ý. Hoàn tiền mặt [ĐÃ VÀO KÉT SẮT] | Trước đó: Giao gấp [CHỐT CUỐI NGÀY: EOD-01]'
    );
    expect(parsed.reason).toBe('Khách đổi ý');
    expect(parsed.detailNote).toBe('Hoàn tiền mặt');
    expect(parsed.previousNote).toBe('Giao gấp');
  });

  it('parses pre-order pickup appointment and separates fulfillment note', () => {
    const parsed = parsePreOrderPickupAndNotes(
      'Hẹn nhận: 18:00 05/12/2026 | Xuất hàng: Giao đủ 2 thùng | Ghi chú riêng [ĐÃ VÀO KÉT SẮT]',
      null
    );
    expect(parsed.pickupAppointment).toBe('18:00 05/12/2026');
    expect(parsed.fulfillmentNote).toBe('Giao đủ 2 thùng');
    expect(parsed.notes).toBe('Ghi chú riêng');
  });

  it('classifies retail invoices vs pre-orders without overlap and maps mixed splits', () => {
    const retail: RawOrderDto = {
      id: 'o-1',
      orderCode: 'HD0002',
      paymentMethod: 'MIXED',
      paymentSplits: [
        { method: 'CASH', amount: 60000 },
        { method: 'CREDIT', amount: 40000 },
      ],
      totalAmount: 100000,
      finalAmount: 100000,
      status: 'Completed',
      items: [],
    };
    const pre: RawOrderDto = { id: 'o-2', orderCode: 'PO0001', status: 'PendingPickup', items: [] };

    expect(isRetailInvoiceOrder(retail)).toBe(true);
    expect(isPreOrderRecord(retail)).toBe(false);
    expect(isRetailInvoiceOrder(pre)).toBe(false);
    expect(isPreOrderRecord(pre)).toBe(true);

    const mapped = mapBackendOrderToInvoice(retail);
    expect(mapped.finalPaidAmount).toBe(60000);
    expect(mapped.debtAmount).toBe(40000);
  });
});

describe('posCheckoutHelpers', () => {
  const sampleProduct: Product = {
    id: 'prod-1',
    sku: 'SP01',
    barcode: '8930001',
    name: 'Nước khoáng 500ml',
    category: 'Đồ uống',
    baseUnit: 'Chai',
    basePrice: 5000,
    costPrice: 3000,
    quantityOnHand: 50,
  };

  it('upserts and increments matching cart line', () => {
    const first = upsertCartItem([], sampleProduct, 2);
    expect(first.nextCart).toHaveLength(1);
    expect(first.nextCart[0].quantity).toBe(2);

    const second = upsertCartItem(first.nextCart, sampleProduct, 3);
    expect(second.nextCart).toHaveLength(1);
    expect(second.nextCart[0].quantity).toBe(5);
    expect(second.nextCart[0].totalAmount).toBe(25000);
  });

  it('normalizes split payment and strips debt for non-owner cashiers', () => {
    const cashierSplit = computeNormalizedSplitPayments(
      { cashAmount: 100000, bankAmount: 40000, debtAmount: 30000 },
      100000,
      false
    );
    expect(cashierSplit.debtAmount).toBe(0);
    expect(cashierSplit.splits).toEqual([
      { method: 'CASH', amount: 60000 },
      { method: 'BANK', amount: 40000 },
    ]);
  });
});
