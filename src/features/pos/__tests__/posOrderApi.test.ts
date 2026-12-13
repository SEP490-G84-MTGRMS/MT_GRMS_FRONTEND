import { describe, it, expect, vi, beforeEach } from 'vitest';
import { posOrderApi } from '../api/posOrderApi';
import { httpClient } from '../../../api/httpClient';

vi.mock('../../../api/httpClient', () => ({
  httpClient: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
}));

describe('posOrderApi Integration Tests', () => {
  it('does not expose removed preorder operations', () => {
    expect(posOrderApi).not.toHaveProperty('createPreOrder');
    expect(posOrderApi).not.toHaveProperty('fulfillPreOrder');
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('createOrder', () => {
    it('should send Cash POS order with Idempotency header', async () => {
      const mockResponse = {
        id: 'ord-123',
        orderCode: 'HD-20261102-001',
        branchId: 'branch-1',
        totalAmount: 130000,
        discountAmount: 0,
        finalAmount: 130000,
        paymentMethod: 'CASH',
        paymentStatus: 'PAID',
        status: 'Completed',
        orderDate: '2026-11-02T12:00:00Z',
        items: [],
      };

      vi.mocked(httpClient.post).mockResolvedValueOnce({
        data: { data: mockResponse },
      } as never);

      const result = await posOrderApi.createOrder({
        branchId: 'branch-1',
        paymentMethod: 'CASH',
        items: [
          {
            productId: 'aaaaaaaa-1111-1111-1111-111111111111',
            productName: 'Bánh Chocopie',
            unitPrice: 65000,
            quantity: 2,
          },
        ],
      });

      expect(httpClient.post).toHaveBeenCalledWith(
        '/v1/pos/orders',
        expect.objectContaining({
          branchId: 'branch-1',
          paymentMethod: 'CASH',
          items: expect.arrayContaining([
            expect.objectContaining({
              productName: 'Bánh Chocopie',
              unitPrice: 65000,
              quantity: 2,
            }),
          ]),
        }),
        expect.objectContaining({
          headers: expect.objectContaining({
            'Idempotency-Key': expect.any(String),
          }),
        })
      );

      expect(result).toEqual(mockResponse);
    });

    it('should forward caller-supplied Idempotency-Key unchanged for safe retries', async () => {
      vi.mocked(httpClient.post).mockResolvedValueOnce({
        data: { data: { id: 'ord-idem-1', orderCode: 'HD-IDEM-001' } },
      } as never);

      const fixedKey = '0193a8f0-1234-7abc-8def-111122223333';
      await posOrderApi.createOrder(
        {
          branchId: 'branch-1',
          paymentMethod: 'CASH',
          items: [{ productId: 'p-1', productName: 'Nước suối', unitPrice: 10000, quantity: 1 }],
        },
        fixedKey
      );

      expect(httpClient.post).toHaveBeenCalledWith(
        '/v1/pos/orders',
        expect.any(Object),
        expect.objectContaining({
          headers: expect.objectContaining({
            'Idempotency-Key': fixedKey,
          }),
        })
      );
    });

    it('should send a credit sale for the store owner', async () => {
      const mockResponse = {
        id: 'ord-credit-456',
        orderCode: 'HD-CREDIT-002',
        branchId: 'branch-1',
        totalAmount: 500000,
        discountAmount: 0,
        finalAmount: 500000,
        paymentMethod: 'CREDIT',
        paymentStatus: 'DEBT',
        status: 'Completed',
        orderDate: '2026-11-02T12:00:00Z',
        items: [],
      };

      vi.mocked(httpClient.post).mockResolvedValueOnce({
        data: { data: mockResponse },
      } as never);

      const result = await posOrderApi.createOrder({
        branchId: 'branch-1',
        customerId: '11111111-aaaa-aaaa-aaaa-111111111111',
        paymentMethod: 'CREDIT',
        items: [
          {
            productId: 'prod-1',
            productName: 'Thùng bia Tiger',
            unitPrice: 500000,
            quantity: 1,
          },
        ],
        note: 'Duyệt nợ ngoại lệ',
      });

      expect(httpClient.post).toHaveBeenCalledWith(
        '/v1/pos/orders',
        expect.objectContaining({
          customerId: '11111111-aaaa-aaaa-aaaa-111111111111',
          paymentMethod: 'CREDIT',
          note: 'Duyệt nợ ngoại lệ',
        }),
        expect.anything()
      );

      expect(result.paymentStatus).toBe('DEBT');
    });

    it('should reject when server returns error', async () => {
      vi.mocked(httpClient.post).mockRejectedValueOnce(
        new Error('CREDIT_LIMIT_EXCEEDED: Hạn mức không đủ')
      );

      await expect(
        posOrderApi.createOrder({
          branchId: 'branch-1',
          paymentMethod: 'CREDIT',
          items: [],
        })
      ).rejects.toThrow('CREDIT_LIMIT_EXCEEDED: Hạn mức không đủ');
    });
  });

  describe('confirmOrderPayment & refundOverpayment (R18-BUG-01)', () => {
    it('confirmOrderPayment sends Idempotency-Key header', async () => {
      vi.mocked(httpClient.post).mockResolvedValueOnce({
        data: { data: { id: 'ord-qr-1', status: 'Completed' } },
      } as never);

      await posOrderApi.confirmOrderPayment('ord-qr-1', { remainingSettlementMethod: 'CASH' });

      expect(httpClient.post).toHaveBeenCalledWith(
        '/v1/pos/orders/ord-qr-1/confirm-payment',
        { remainingSettlementMethod: 'CASH' },
        expect.objectContaining({
          headers: expect.objectContaining({
            'Idempotency-Key': expect.any(String),
          }),
        })
      );
    });

    it('refundOverpayment sends Idempotency-Key header', async () => {
      vi.mocked(httpClient.post).mockResolvedValueOnce({
        data: { data: { id: 'ord-qr-2', overpaidRefunded: true } },
      } as never);

      await posOrderApi.refundOverpayment('ord-qr-2', '  Thối tiền dư  ');

      expect(httpClient.post).toHaveBeenCalledWith(
        '/v1/pos/orders/ord-qr-2/refund-overpayment',
        { note: 'Thối tiền dư' },
        expect.objectContaining({
          headers: expect.objectContaining({
            'Idempotency-Key': expect.any(String),
          }),
        })
      );
    });
  });
});
