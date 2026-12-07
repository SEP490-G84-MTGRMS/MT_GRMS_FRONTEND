import { describe, it, expect, vi, beforeEach } from 'vitest';
import { customerApi } from '../api/customerApi';
import { financeHttpClient } from '../../../api/financeHttpClient';

vi.mock('../../../api/financeHttpClient', () => ({
  financeHttpClient: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
  },
}));

describe('customerApi Live Neon Integration Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('getCustomers', () => {
    it('should query /customers with sanitized filter params', async () => {
      const mockList = [
        {
          id: '11111111-aaaa-aaaa-aaaa-111111111111',
          customerCode: 'KH001',
          fullName: 'Nguyễn Văn An',
          phoneNumber: '0901234567',
          currentDebtAR: 3000000,
          membershipTier: 'Gold',
        },
      ];

      vi.mocked(financeHttpClient.get).mockResolvedValueOnce({
        data: { success: true, data: mockList },
      } as any);

      const result = await customerApi.getCustomers({
        search: 'Nguyễn',
        debtStatus: 'DEBT',
      });

      expect(financeHttpClient.get).toHaveBeenCalledWith('/customers', {
        params: {
          search: 'Nguyễn',
          debtStatus: 'DEBT',
        },
      });
      expect(result).toEqual(mockList);
    });

    it('should forward debtStatus=DEBT param to backend for server-side filtering', async () => {
      vi.mocked(financeHttpClient.get).mockResolvedValueOnce({
        data: { success: true, data: [] },
      } as any);

      await customerApi.getCustomers({
        debtStatus: 'DEBT',
      });

      expect(financeHttpClient.get).toHaveBeenCalledWith('/customers', {
        params: {
          search: undefined,
          debtStatus: 'DEBT',
        },
      });
    });

    it('should throw error when server returns success = false', async () => {
      vi.mocked(financeHttpClient.get).mockResolvedValueOnce({
        data: { success: false, message: 'Server database error' },
      } as any);

      await expect(customerApi.getCustomers()).rejects.toThrow('Server database error');
    });
  });

  describe('createCustomer', () => {
    it('should post new customer payload and return created record', async () => {
      const newCust = {
        id: '99999999-aaaa-aaaa-aaaa-999999999999',
        customerCode: 'KH005',
        fullName: 'Trương Hoàng',
        phoneNumber: '0988776655',
        currentDebtAR: 0,
        membershipTier: 'Standard',
      };

      vi.mocked(financeHttpClient.post).mockResolvedValueOnce({
        data: { success: true, data: newCust },
      } as any);

      const res = await customerApi.createCustomer({
        fullName: 'Trương Hoàng',
        phoneNumber: '0988776655',
      });

      expect(financeHttpClient.post).toHaveBeenCalledWith('/customers', {
        fullName: 'Trương Hoàng',
        phoneNumber: '0988776655',
        email: null,
        address: null,
        membershipTier: 'Standard',
      });
      expect(res).toEqual(newCust);
    });
  });

  describe('updateCustomer', () => {
    it('should omit removed ghost fields (taxCode, status) when updating customer', async () => {
      const updated = {
        id: 'cust-1',
        customerCode: 'KH001',
        fullName: 'Nguyễn Văn B',
        phoneNumber: '0988776655',
        currentDebtAR: 0,
        membershipTier: 'Gold',
      };
      vi.mocked(financeHttpClient.put).mockResolvedValueOnce({
        data: { success: true, data: updated },
      } as any);

      await customerApi.updateCustomer('cust-1', {
        fullName: ' Nguyễn Văn B ',
        email: ' b@example.com ',
        address: ' Hà Nội ',
      });

      const [, sentPayload] = vi.mocked(financeHttpClient.put).mock.calls[0];
      expect(sentPayload).toEqual({
        fullName: 'Nguyễn Văn B',
        email: 'b@example.com',
        address: 'Hà Nội',
      });
      expect(sentPayload).not.toHaveProperty('status');
      expect(sentPayload).not.toHaveProperty('taxCode');
      expect(sentPayload).not.toHaveProperty('membershipTier');
    });
  });

  describe('collectDebt', () => {
    const input = {
      customerId: 'customer-1',
      amount: 500000,
      method: 'Cash' as const,
      targetAccountId: 'safe-1',
    };
    const getKey = () => 'repayment-key';

    it('rejects a non-positive amount before posting', async () => {
      await expect(customerApi.collectDebt({ ...input, amount: 0 }, getKey))
        .rejects.toThrow('Số tiền thu nợ phải lớn hơn 0 VNĐ');
      expect(financeHttpClient.post).not.toHaveBeenCalled();
    });

    it('completes from the repayment receipt without sending dead paymentSourceType field', async () => {
      const receipt = { cashbookEntryId: 'receipt-1', entryCode: 'CB-1', repaidAmount: 500000, balanceBefore: 500000, remainingDebt: 0 };
      vi.mocked(financeHttpClient.post).mockResolvedValueOnce({ data: { success: true, data: receipt } });

      await expect(customerApi.collectDebt(input, getKey)).resolves.toEqual(receipt);
      expect(financeHttpClient.get).not.toHaveBeenCalled();
      expect(financeHttpClient.post).toHaveBeenCalledWith('/customers/debt/repay',
        expect.objectContaining({ paymentSourceAccountId: 'safe-1', customerId: 'customer-1', amount: 500000 }),
        { headers: { 'Idempotency-Key': 'repayment-key' } },
      );
      const postedPayload = vi.mocked(financeHttpClient.post).mock.calls[0][1] as Record<string, unknown>;
      expect(postedPayload).not.toHaveProperty('paymentSourceType');
    });

    it('reuses the exact repayment payload and key after an ambiguous failure', async () => {
      vi.mocked(financeHttpClient.post)
        .mockRejectedValueOnce(new Error('Connection lost'))
        .mockResolvedValueOnce({ data: { success: true, data: { remainingDebt: 1000000 } } });

      await expect(customerApi.collectDebt(input, getKey)).rejects.toThrow('Connection lost');
      await expect(customerApi.collectDebt(input, getKey)).resolves.toEqual({ remainingDebt: 1000000 });
      expect(financeHttpClient.post).toHaveBeenCalledTimes(2);
      expect(vi.mocked(financeHttpClient.post).mock.calls[1])
        .toEqual(vi.mocked(financeHttpClient.post).mock.calls[0]);
    });

    it('sends the confirmed bank reference for a VietQR repayment', async () => {
      vi.mocked(financeHttpClient.post).mockResolvedValueOnce({ data: { success: true, data: { remainingDebt: 1 } } });
      await customerApi.collectDebt({ ...input, method: 'VietQR', targetAccountId: 'bank-1', transactionRef: '  FT-01 ' }, getKey);
      expect(financeHttpClient.post).toHaveBeenCalledWith('/customers/debt/repay',
        expect.objectContaining({ paymentSourceAccountId: 'bank-1', referenceCode: 'FT-01' }),
        expect.anything(),
      );
    });

    it('reports rejection by the repayment endpoint', async () => {
      vi.mocked(financeHttpClient.post).mockResolvedValueOnce({
        data: { success: false, message: 'Số tiền thu vượt quá dư nợ.' },
      });
      await expect(customerApi.collectDebt(input, getKey)).rejects.toThrow('Số tiền thu vượt quá dư nợ.');
    });

    it('does not post a repayment without a selected account', async () => {
      await expect(customerApi.collectDebt({ ...input, targetAccountId: undefined }, getKey))
        .rejects.toThrow('Vui lòng chọn tài khoản nhận tiền đang hoạt động.');
      expect(financeHttpClient.post).not.toHaveBeenCalled();
    });
  });
});

