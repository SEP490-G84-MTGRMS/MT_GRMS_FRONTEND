import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SupplierResponseDto } from '../types/supplierApi.types';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() }));
vi.mock('../../../api/httpClient', () => ({ httpClient: http }));

import { mapBackendSupplierToFrontend, supplierApi } from '../api/supplierApi';

const response: SupplierResponseDto = {
  id: 'supplier-id', code: 'NCC001', name: 'Supplier', tradeName: 'Trade',
  status: 2, phone: '0901234567', contactPerson: 'Contact',
  email: 'contact@example.com', notes: 'Note', bankAccountNumber: '123456',
  bankAccountHolder: 'HOLDER', currentDebt: 700, overdueDebt: 200,
  createdAt: '2026-12-04T00:00:00Z',
};

describe('Supplier v1 API contract', () => {
  beforeEach(() => vi.clearAllMocks());

  it('maps canonical backend names and enums without retired defaults', () => {
    const supplier = mapBackendSupplierToFrontend(response);
    expect(supplier).toMatchObject({ tradeName: 'Trade', status: 'Inactive',
      note: 'Note', bankAccount: '123456', accountHolder: 'HOLDER', currentDebt: 700, overdueDebt: 200 });
    for (const field of ['paymentTermDays', 'creditLimit', 'rating', 'linkedCustomerId', 'supplierType', 'supplierTypeName'])
      expect(supplier).not.toHaveProperty(field);
  });

  it('loads the v1 list with repeated filter keys and preserves an empty total', async () => {
    http.get.mockResolvedValue({ data: { success: true, data: { items: [], totalItems: 0, page: 2, pageSize: 15 } } });
    const result = await supplierApi.getSuppliers({ branchId: 'branch-a', codes: ['NCC001', 'NCC002'], status: 'Inactive', pageIndex: 2 });
    expect(result).toEqual({ items: [], total: 0, page: 2, pageSize: 15 });
    const [url, options] = http.get.mock.calls[0];
    expect(url).toBe('/v1/suppliers');
    const query = new URLSearchParams(options.paramsSerializer(options.params));
    expect(query.getAll('codes')).toEqual(['NCC001', 'NCC002']);
    expect(query.get('status')).toBe('2');
    expect(query.get('branchId')).toBe('branch-a');
  });

  it('posts the create DTO and maps the returned supplier', async () => {
    http.post.mockResolvedValue({ data: { success: true, data: response } });
    const result = await supplierApi.createSupplier({ branchId: 'branch-a', name: ' Supplier ', phone: '0901234567',
      contactPerson: 'Contact', status: 'Inactive', email: 'contact@example.com',
      bankAccount: '123456', accountHolder: 'HOLDER', note: 'Note' });
    expect(http.post).toHaveBeenCalledWith('/v1/suppliers', expect.objectContaining({
      name: 'Supplier', status: 2, bankAccountNumber: '123456', bankAccountHolder: 'HOLDER', notes: 'Note',
      branchId: 'branch-a',
    }));
    expect(http.post.mock.calls[0][1]).not.toHaveProperty('paymentTermDays');
    expect(http.post.mock.calls[0][1]).not.toHaveProperty('creditLimit');
    expect(http.post.mock.calls[0][1]).not.toHaveProperty('supplierType');
    expect(result.id).toBe(response.id);
  });

  it('surfaces a failed list response', async () => {
    http.get.mockRejectedValue({ response: { data: { message: 'Forbidden' } } });
    await expect(supplierApi.getSuppliers()).rejects.toThrow('Forbidden');
  });

  it('uses v1 for all other supplier endpoints', async () => {
    for (const method of Object.values(http))
      method.mockResolvedValue({ data: { success: true, data: response } });
    const id = response.id;
    await supplierApi.getSearchSuggestions('Supplier');
    await supplierApi.getSupplierTransactions(id);
    await supplierApi.getSupplierById(id);
    await supplierApi.updateBasicSupplier(id, { id, name: 'Supplier', phone: '0901234567', status: 'Active' });
    await supplierApi.updateSupplierBank(id, { bankName: 'Bank', bankAccount: '123456', accountHolder: 'Holder' });
    await supplierApi.updateSupplierVat(id, { taxCode: '0312345678' });
    await supplierApi.updateSupplier(id, { id, name: 'Supplier', phone: '0901234567', });
    await supplierApi.updateSupplierStatus(id, 'Active');
    await supplierApi.deleteSupplier(id);
    await supplierApi.getAPSummary(id);
    await supplierApi.getAPLedger(id);
    await supplierApi.recordAPTransaction(id, { supplierId: id, idempotencyKey: 'GRN-1', docType: 'PurchaseInvoice', docNo: 'GRN-1', amount: 100, direction: 1, description: 'Invoice' });
    const urls = Object.values(http).flatMap(method => method.mock.calls.map(call => call[0]));
    expect(urls).toHaveLength(12);
    for (const url of urls) expect(url).toMatch(/^\/v1\/suppliers\//);
  });
});


describe('Supplier request errors', () => {
  it('shows the backend business reason when creating fails with 422', async () => {
    const message = 'Số điện thoại đã tồn tại trong chi nhánh này.';
    http.post.mockRejectedValue({ message: 'Request failed with status code 422',
      response: { status: 422, data: { message, errorCode: 'DUPLICATE_SUPPLIER_PHONE' } } });
    await expect(supplierApi.createSupplier({ branchId: 'branch-a', name: 'Supplier',
      phone: '0901234567', status: 'Active', contactPerson: 'Contact' }))
      .rejects.toThrow(message);
  });

  it('shows validation details when editing fails', async () => {
    http.put.mockRejectedValue({ response: { status: 400, data: {
      errors: { Phone: ['Số điện thoại Việt Nam không hợp lệ.'] },
    } } });
    await expect(supplierApi.updateBasicSupplier('id', { id: 'id', name: 'Supplier',
      phone: '123', status: 'Active' })).rejects.toThrow('Số điện thoại Việt Nam không hợp lệ.');
  });

  it('shows why a supplier with history cannot be deleted', async () => {
    const message = 'Nhà cung cấp đã có lịch sử nhập hàng, không thể xóa.';
    http.delete.mockRejectedValue({ response: { status: 422, data: { message } } });
    await expect(supplierApi.deleteSupplier('id')).rejects.toThrow(message);
  });

  it('shows a useful message when the network is unavailable', async () => {
    http.patch.mockRejectedValue({ code: 'ERR_NETWORK', message: 'Network Error' });
    await expect(supplierApi.updateSupplierStatus('id', 'Inactive'))
      .rejects.toThrow('Không thể kết nối đến máy chủ');
  });
});


describe('Supplier detail and history load errors', () => {
  it('propagates a failed history request instead of returning empty data', async () => {
    http.get.mockRejectedValueOnce({ response: { status: 403, data: { message: 'Không có quyền xem lịch sử.' } } });
    await expect(supplierApi.getSupplierTransactions('id')).rejects.toThrow('Không có quyền xem lịch sử.');
  });

  it('propagates a missing or deleted supplier', async () => {
    http.get.mockRejectedValueOnce({ response: { status: 404, data: { message: 'Nhà cung cấp đã bị xóa.' } } });
    await expect(supplierApi.getSupplierById('id')).rejects.toThrow('Nhà cung cấp đã bị xóa.');
  });

  it('sends a blank email to clear it when editing', async () => {
    http.put.mockResolvedValueOnce({ data: { success: true, data: response } });
    await supplierApi.updateBasicSupplier('id', { id: 'id', name: 'Supplier', phone: '0912345678', status: 'Active', email: '   ' });
    expect(http.put).toHaveBeenLastCalledWith('/v1/suppliers/id/basic', expect.objectContaining({ email: '' }));
  });
});
