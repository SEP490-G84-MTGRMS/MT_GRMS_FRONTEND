import { supplierApi } from '../api/supplierApi';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { SupplierGeneralProfileTab } from '../components/detail/SupplierGeneralProfileTab';
import { EditSupplierModal } from '../components/EditSupplierModal';
import { SupplierPayablesTab } from '../components/detail/SupplierPayablesTab';
import { SupplierHistoryTab } from '../components/detail/SupplierHistoryTab';
import type { SupplierSummary, APLedgerEntry, PurchaseOrderItem } from '../types/supplier.types';

vi.mock('../api/supplierApi', () => ({ supplierApi: {
  updateBasicSupplier: vi.fn(async (id, input) => ({ id, ...input })),
} }));

// Fixture: Standard supplier
const baseSupplier: SupplierSummary = {
  id: 'sup-guid-001',
  code: 'SUP-20261101-0001',
  name: 'Công ty Cổ phần Nông sản Long Nhật',
  contactPerson: 'Nguyễn Minh Đức',
  phone: '0986312587',
  email: 'longnhat@mtgrms.vn',
  address: 'Số 124 Đường 3/2, Phường 12, Quận 10, TP.HCM',
  taxCode: '0312345678-001',
  companyName: 'Công ty CP Nông sản Long Nhật Miền Nam',
  invoiceAddress: 'Tòa nhà Bitexco, Q1, TP.HCM',
  bankName: 'Vietcombank',
  bankAccount: '007100888999',
  accountHolder: 'NGUYEN MINH DUC',
  note: 'Giao hàng trước 10h sáng hàng ngày',

  currentDebt: 12500000,
  overdueDebt: 0,

  status: 'Active',
  createdAt: '2026-11-01T08:00:00Z',
};

// Fixture: Delivery Config
// Fixture: AP Ledgers
const baseApLedgers: APLedgerEntry[] = [
  {
    id: 'ledger-01',
    supplierId: 'sup-guid-001',
    transactionDate: '2026-10-20',
    docType: 'PurchaseInvoice',
    docNo: 'PINV-202610-001',
    description: 'Nhập lô hàng nông sản tươi',
    amount: 12500000,
    direction: 1,
    balanceAfter: 12500000,
    createdByName: 'Kế toán trưởng',
  },
];

// Fixture: Purchase Orders
const basePurchaseOrders: PurchaseOrderItem[] = [
  {
    id: 'po-01',
    code: 'PO-20261020-0001',
    branchName: 'Chi nhánh Quận 10',
    orderDate: '2026-10-20',
    deliveryDate: '2026-10-22',
    totalAmount: 12500000,
    status: 'COMPLETED',
  },
];

describe('MASTER AUDIT SUITE – Supplier Detail Management', () => {
  // =========================================================================
  // SECTION 3: GENERAL INFORMATION (TC-GEN-001 to TC-GEN-012)
  // =========================================================================
  describe('3. General Information Section & Modal (TC-GEN-001..012)', () => {
    it('TC-GEN-001: Open edit modal and verify populated values; Supplier Code is read-only', () => {
      render(
        <EditSupplierModal
          isOpen={true}
          supplier={baseSupplier}
          onClose={vi.fn()}
          onSaved={vi.fn()}
        />
      );

      // Verify code is read-only with disabled attribute
      const codeInput = screen.getByTestId('input-supplier-code') as HTMLInputElement;
      expect(codeInput.value).toBe('SUP-20261101-0001');
      expect(codeInput.disabled).toBe(true);

      // Verify populated fields
      expect((screen.getByTestId('input-supplier-name') as HTMLInputElement).value).toBe(baseSupplier.name);
      expect((screen.getByTestId('input-supplier-phone') as HTMLInputElement).value).toBe(baseSupplier.phone);
      expect((screen.getByTestId('input-supplier-contact') as HTMLInputElement).value).toBe(baseSupplier.contactPerson);
      expect((screen.getByTestId('input-supplier-email') as HTMLInputElement).value).toBe(baseSupplier.email);
      expect((screen.getByTestId('input-supplier-tax-code') as HTMLInputElement).value).toBe(baseSupplier.taxCode);
      expect((screen.getByTestId('input-supplier-address') as HTMLInputElement).value).toBe(baseSupplier.address);
      expect((screen.getByTestId('input-supplier-notes') as HTMLInputElement).value).toBe(baseSupplier.note);
    });

    it('TC-GEN-002: Update supplier name and verify submit payload', async () => {
      const onSubmitMock = vi.fn().mockResolvedValue(undefined);
      render(
        <EditSupplierModal
          isOpen={true}
          supplier={baseSupplier}
          onClose={vi.fn()}
          onSaved={onSubmitMock}
        />
      );

      const nameInput = screen.getByTestId('input-supplier-name');
      fireEvent.change(nameInput, { target: { value: 'Công ty Long Nhật Mới' } });

      const submitBtn = screen.getByTestId('btn-save-general-info');
      fireEvent.click(submitBtn);

      await waitFor(() => {
        expect(onSubmitMock).toHaveBeenCalledWith(
          expect.objectContaining({
            id: 'sup-guid-001',
            name: 'Công ty Long Nhật Mới',
          })
        );
      });
    });

    it('TC-GEN-003: Phone number validation (valid, empty, alpha characters, length bounds)', async () => {
      const onSubmitMock = vi.fn().mockResolvedValue(undefined);
      render(
        <EditSupplierModal
          isOpen={true}
          supplier={baseSupplier}
          onClose={vi.fn()}
          onSaved={onSubmitMock}
        />
      );

      const phoneInput = screen.getByTestId('input-supplier-phone');
      const submitBtn = screen.getByTestId('btn-save-general-info');

      // Empty phone
      fireEvent.change(phoneInput, { target: { value: '   ' } });
      fireEvent.click(submitBtn);
      expect(screen.getByText('Vui lòng nhập số điện thoại.')).toBeDefined();
      expect(onSubmitMock).not.toHaveBeenCalled();

      // Letters in phone
      fireEvent.change(phoneInput, { target: { value: '0986ABC587' } });
      fireEvent.click(submitBtn);
      expect(screen.getByText(/Số điện thoại không hợp lệ/i)).toBeDefined();

      // Too short (< 8 digits)
      fireEvent.change(phoneInput, { target: { value: '12345' } });
      fireEvent.click(submitBtn);
      expect(screen.getByText(/Số điện thoại không hợp lệ/i)).toBeDefined();

      // Valid phone with optional leading '+'
      fireEvent.change(phoneInput, { target: { value: '+84986312587' } });
      fireEvent.click(submitBtn);
      await waitFor(() => {
        expect(onSubmitMock).toHaveBeenCalledWith(
          expect.objectContaining({ phone: '+84986312587' })
        );
      });
    });

    it('TC-GEN-004: Contact person handles Vietnamese Unicode and long strings', async () => {
      const onSubmitMock = vi.fn().mockResolvedValue(undefined);
      render(
        <EditSupplierModal
          isOpen={true}
          supplier={baseSupplier}
          onClose={vi.fn()}
          onSaved={onSubmitMock}
        />
      );

      const contactInput = screen.getByTestId('input-supplier-contact');
      const submitBtn = screen.getByTestId('btn-save-general-info');

      fireEvent.change(contactInput, { target: { value: 'Ông Hoàng Văn Khánh (Trưởng Vùng Tây Nguyên)' } });
      fireEvent.click(submitBtn);

      await waitFor(() => {
        expect(onSubmitMock).toHaveBeenCalledWith(
          expect.objectContaining({
            contactPerson: 'Ông Hoàng Văn Khánh (Trưởng Vùng Tây Nguyên)',
          })
        );
      });
    });

    it('TC-GEN-005: Contact email validation (valid, invalid, leading/trailing spaces)', async () => {
      const onSubmitMock = vi.fn().mockResolvedValue(undefined);
      render(
        <EditSupplierModal
          isOpen={true}
          supplier={baseSupplier}
          onClose={vi.fn()}
          onSaved={onSubmitMock}
        />
      );

      const emailInput = screen.getByTestId('input-supplier-email');
      const submitBtn = screen.getByTestId('btn-save-general-info');

      // Empty email clears the saved value; it is optional.
      fireEvent.change(emailInput, { target: { value: '   ' } });
      fireEvent.click(submitBtn);
      await waitFor(() => expect(onSubmitMock).toHaveBeenCalledWith(expect.objectContaining({ email: '' })));
      await waitFor(() => expect((submitBtn as HTMLButtonElement).disabled).toBe(false));
      onSubmitMock.mockClear();

      // Invalid format (missing domain)
      fireEvent.change(emailInput, { target: { value: 'invalid-email-address' } });
      fireEvent.click(submitBtn);
      expect(screen.getByText(/Địa chỉ email không đúng định dạng/i)).toBeDefined();
      expect(onSubmitMock).not.toHaveBeenCalled();

      // Valid email with trimming
      fireEvent.change(emailInput, { target: { value: '  ncc_sales@domain.vn  ' } });
      fireEvent.click(submitBtn);
      await waitFor(() => {
        expect(onSubmitMock).toHaveBeenCalledWith(
          expect.objectContaining({ email: 'ncc_sales@domain.vn' })
        );
      });
    });

    it('TC-GEN-006: Tax ID validation follows Vietnamese format (10-digit, 13-digit, branch suffix)', async () => {
      const onSubmitMock = vi.fn().mockResolvedValue(undefined);
      render(
        <EditSupplierModal
          isOpen={true}
          supplier={baseSupplier}
          onClose={vi.fn()}
          onSaved={onSubmitMock}
        />
      );

      const taxInput = screen.getByTestId('input-supplier-tax-code');
      const submitBtn = screen.getByTestId('btn-save-general-info');

      // Invalid format (letters)
      fireEvent.change(taxInput, { target: { value: 'MST-ABC-123' } });
      fireEvent.click(submitBtn);
      expect(screen.getByText(/Mã số thuế phải đúng định dạng 10 hoặc 13 chữ số/i)).toBeDefined();
      expect(onSubmitMock).not.toHaveBeenCalled();

      // Valid 10-digit
      fireEvent.change(taxInput, { target: { value: '0101234567' } });
      fireEvent.click(submitBtn);
      await waitFor(() => {
        expect(onSubmitMock).toHaveBeenCalledWith(
          expect.objectContaining({ taxCode: '0101234567' })
        );
      });

      // Valid 13-digit branch format (0312345678-001)
      fireEvent.change(taxInput, { target: { value: '0312345678-001' } });
      fireEvent.click(submitBtn);
      await waitFor(() => {
        expect(onSubmitMock).toHaveBeenCalledWith(
          expect.objectContaining({ taxCode: '0312345678-001' })
        );
      });
    });

    it('TC-GEN-007: Update supplier status (Active vs Inactive)', async () => {
      const onSubmitMock = vi.fn().mockResolvedValue(undefined);
      render(
        <EditSupplierModal
          isOpen={true}
          supplier={baseSupplier}
          onClose={vi.fn()}
          onSaved={onSubmitMock}
        />
      );

      const statusSwitch = screen.queryByTestId('radio-status-inactive') || screen.getByRole('switch');
      fireEvent.click(statusSwitch);

      const submitBtn = screen.getByTestId('btn-save-general-info');
      fireEvent.click(submitBtn);

      await waitFor(() => {
        expect(onSubmitMock).toHaveBeenCalledWith(
          expect.objectContaining({ status: 'Inactive' })
        );
      });
    });

    it('TC-GEN-008 & TC-GEN-009: Address and Quick Notes multiline/special character support', async () => {
      const onSubmitMock = vi.fn().mockResolvedValue(undefined);
      render(
        <EditSupplierModal
          isOpen={true}
          supplier={baseSupplier}
          onClose={vi.fn()}
          onSaved={onSubmitMock}
        />
      );

      const addressInput = screen.getByTestId('input-supplier-address');
      const notesInput = screen.getByTestId('input-supplier-notes');
      const submitBtn = screen.getByTestId('btn-save-general-info');

      const specialAddress = 'Thôn 4, Xã Vạn Hòa, Huyện Nông Cống, Tỉnh Thanh Hóa (Gần ngã 3 chợ Đình #02)';
      const specialNote = 'Lưu ý: Chỉ nhận đơn trước 16h; Chiết khấu 2% cho đơn thanh toán ngay!';

      fireEvent.change(addressInput, { target: { value: specialAddress } });
      fireEvent.change(notesInput, { target: { value: specialNote } });
      fireEvent.click(submitBtn);

      await waitFor(() => {
        expect(onSubmitMock).toHaveBeenCalledWith(
          expect.objectContaining({
            address: specialAddress,
            note: specialNote,
          })
        );
      });
    });

    it('TC-GEN-010 & TC-GEN-011: Cancel & Close behavior with unsaved confirmation', () => {
      const onCloseMock = vi.fn();
      render(
        <EditSupplierModal
          isOpen={true}
          supplier={baseSupplier}
          onClose={onCloseMock}
          onSaved={vi.fn()}
        />
      );

      // Modify a field to mark form dirty
      const nameInput = screen.getByTestId('input-supplier-name');
      fireEvent.change(nameInput, { target: { value: 'Tên thay đổi nhưng bấm Hủy' } });

      // Click Cancel
      const cancelBtn = screen.getByTestId('btn-cancel-general-info');
      fireEvent.click(cancelBtn);

      // Verify unsaved confirmation dialog appears
      expect(screen.getByText('Thay đổi chưa được lưu')).toBeDefined();
    });

    it('TC-GEN-012: Prevents double submission when saving', async () => {
      let resolvePromise: (value: SupplierSummary) => void = () => {};
      const pendingPromise = new Promise<SupplierSummary>((resolve) => {
        resolvePromise = resolve;
      });
      const onSubmitMock = vi.fn();
      vi.mocked(supplierApi.updateBasicSupplier).mockClear().mockReturnValueOnce(pendingPromise);

      render(
        <EditSupplierModal
          isOpen={true}
          supplier={baseSupplier}
          onClose={vi.fn()}
          onSaved={onSubmitMock}
        />
      );

      const submitBtn = screen.getByTestId('btn-save-general-info');
      fireEvent.click(submitBtn);
      fireEvent.click(submitBtn);

      expect(supplierApi.updateBasicSupplier).toHaveBeenCalledTimes(1);
      resolvePromise(baseSupplier);
    });
  });

  // =========================================================================
  // SUPPLIER DETAIL TABS (Payables, History)
  // =========================================================================
  describe('Supplier Detail Tabs Functionality', () => {
    it('Tab 4: Debt & Payment Tab renders aging buckets and financial ledgers', () => {
      render(
        <SupplierPayablesTab
          supplier={baseSupplier}
          apLedgers={baseApLedgers}
        />
      );

      expect(screen.getByText(/Phân Tích Tuổi Nợ/i)).toBeDefined();
      expect(screen.getByText('PINV-202610-001')).toBeDefined();
    });

    it('Tab 5: Transaction History Tab renders purchase orders with status badges', () => {
      render(
        <SupplierHistoryTab
          supplier={baseSupplier}
          purchaseOrders={basePurchaseOrders}
        />
      );

      expect(screen.getByText('PO-20261020-0001')).toBeDefined();
      expect(screen.getByText('Hoàn tất')).toBeDefined();
    });
  });

  // =========================================================================
  // SECTION 13: SECURITY & RBAC
  // =========================================================================
  describe('13. Security and RBAC Permissions', () => {
    it('Hides all editing actions when canEdit is false (Employee role)', () => {
      render(
        <SupplierGeneralProfileTab
          supplier={baseSupplier}
          canEdit={false}
        />
      );

      // Edit General button is hidden
      expect(screen.queryByTestId('btn-edit-general-info')).toBeNull();
      // Edit Bank button is hidden
      expect(screen.queryByTestId('btn-edit-bank-header')).toBeNull();
      expect(screen.queryByTestId('btn-add-bank-header')).toBeNull();
      expect(screen.queryByTestId('btn-add-bank-empty')).toBeNull();
    });
  });
});
