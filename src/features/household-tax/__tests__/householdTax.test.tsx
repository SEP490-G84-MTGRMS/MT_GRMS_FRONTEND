import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { HouseholdTaxPage } from '../pages/HouseholdTaxPage';
import { householdTaxApi } from '../api/householdTaxApi';
import { financeHttpClient } from '../../../api/financeHttpClient';
import { useAuthStore } from '../../../stores/useAuthStore';
import type {
  EInvoiceDto,
  HouseholdTaxSummaryResponse,
  PagedResult,
  TaxProfileResponse,
  TaxRevenueBookRowDto,
} from '../types/householdTax';

function renderTaxPage(initialUrl = '/store-owner/tax?year=2026') {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialUrl]}>
        <HouseholdTaxPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function buildMockProfile(overrides: Partial<TaxProfileResponse> = {}): TaxProfileResponse {
  return {
    taxpayerName: 'Cửa hàng Tạp hóa Minh Tâm',
    taxCode: '0123456789',
    businessLocation: '123 Cầu Giấy, Hà Nội',
    phoneNumber: '0912345678',
    taxAuthorityName: 'Thuế cơ sở 1 TP Hà Nội',
    taxSignerName: 'Nguyễn Minh Tâm',
    defaultInvoiceSymbol: '2C26MMT',
    taxApprovedDate: '2026-01-05',
    isProfileComplete: true,
    missingFields: [],
    ...overrides,
  };
}

function buildMockSummary(
  overrides: Partial<HouseholdTaxSummaryResponse> = {},
): HouseholdTaxSummaryResponse {
  return {
    year: 2026,
    householdGroup: 'Group2_RevenuePercent',
    householdGroupLabel: 'Nhóm 2 — Kê khai theo tỷ lệ % doanh thu (1% GTGT + 0,5% TNCN vượt 1 tỷ)',
    declarationFormCode: '01/CNKD',
    accountingBookCode: 'S2a-HKD',
    exemptionThreshold: 1_000_000_000,
    consolidatedAnnualRevenue: 1_200_000_000,
    posNetRevenue: 1_100_000_000,
    offPosTaxableRevenue: 100_000_000,
    adjustmentNetDelta: 0,
    vatTaxableRevenue: 1_200_000_000,
    vatNonTaxableRevenue: 0,
    totalVatAmount: 12_000_000,
    pitExemptQuotaUsed: 1_000_000_000,
    pitTaxableRevenue: 200_000_000,
    totalPitAmount: 1_000_000,
    totalTaxAmount: 13_000_000,
    annualFiling: {
      year: 2026,
      quarter: 0,
      periodLabel: 'Cả năm 2026',
      status: 'Unsubmitted',
      filedAtUtc: null,
      deadlineLocal: '2027-01-31',
      isOverdue: false,
    },
    quarters: [
      {
        year: 2026,
        quarter: 1,
        quarterLabel: 'Quý 1/2026',
        posNetRevenue: 300_000_000,
        offPosTaxableRevenue: 0,
        adjustmentNetDelta: 0,
        adjustmentsCount: 0,
        totalRevenue: 300_000_000,
        vatTaxableRevenue: 300_000_000,
        vatNonTaxableRevenue: 0,
        vatAmount: 3_000_000,
        pitExemptQuotaUsed: 300_000_000,
        pitTaxableRevenue: 0,
        pitAmount: 0,
        totalTaxAmount: 3_000_000,
        filingStatus: 'Unsubmitted',
        filedAtUtc: null,
        filingDeadlineLocal: '2026-04-30',
        isOverdue: false,
      },
    ],
    branchBreakdowns: [
      {
        branchId: 'br-1',
        branchCode: 'CN1',
        branchName: 'Chi nhánh chính',
        vatTaxableRevenue: 1_200_000_000,
        vatNonTaxableRevenue: 0,
        totalRevenue: 1_200_000_000,
        estimatedVatAmount: 12_000_000,
        estimatedPitAmount: 1_000_000,
      },
    ],
    ...overrides,
  };
}

beforeEach(() => {
  localStorage.clear();
  useAuthStore.setState({
    user: {
      id: 'owner-1',
      email: 'owner@test.local',
      fullName: 'Chủ cửa hàng',
      role: 'STORE_OWNER',
      tenantId: 'tenant-1',
    } as never,
    isAuthenticated: true,
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('HouseholdTaxPage (Thuế Hộ kinh doanh tối giản & HĐĐT SePay)', () => {
  it('hiển thị đúng Nhóm 2, không có S3a-HKD hay thẻ thực nộp Sổ quỹ (Q6-C) và cho phép đánh dấu đã nộp quý', async () => {
    vi.spyOn(householdTaxApi, 'getProfile').mockResolvedValue(buildMockProfile());
    vi.spyOn(householdTaxApi, 'getSummary').mockResolvedValue(buildMockSummary());
    const updateFilingSpy = vi
      .spyOn(householdTaxApi, 'updatePeriodFilingStatus')
      .mockResolvedValue({
        year: 2026,
        quarter: 1,
        periodLabel: 'Quý 1/2026',
        status: 'Submitted',
        filedAtUtc: '2026-04-20T08:00:00Z',
        deadlineLocal: '2026-04-30',
        isOverdue: false,
      });

    renderTaxPage();

    await screen.findByText('Nhóm 2 — Kê khai %');
    expect(screen.getByText('Tổng thuế phải nộp')).toBeInTheDocument();
    expect(screen.getAllByText(/13\.000\.000/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/Đã thực nộp thuế/i)).toBeNull();
    expect(screen.queryByText(/Còn phải nộp/i)).toBeNull();
    expect(screen.queryByText(/S3a/i)).toBeNull();

    const markBtn = screen.getByRole('button', { name: 'Đã nộp' });
    fireEvent.click(markBtn);

    await waitFor(() => {
      expect(updateFilingSpy).toHaveBeenCalledWith({
        year: 2026,
        quarter: 1,
        status: 'Submitted',
      });
    });
  });

  it('ở tab Sổ doanh thu S1a/S2a cho phép loại trừ đơn nội bộ và khôi phục đơn đã loại', async () => {
    vi.spyOn(householdTaxApi, 'getProfile').mockResolvedValue(buildMockProfile());
    vi.spyOn(householdTaxApi, 'getSummary').mockResolvedValue(buildMockSummary());
    const bookRows: PagedResult<TaxRevenueBookRowDto> = {
      page: 1,
      pageSize: 50,
      totalItems: 2,
      items: [
        {
          sourceKind: 'POS_ORDER',
          sourceId: 'ord-1',
          documentCode: 'POS-001',
          documentDate: '2026-03-10',
          description: 'Bán lẻ POS',
          branchId: 'br-1',
          branchName: 'Chi nhánh chính',
          grossAmount: 200_000,
          discountAmount: 0,
          returnAmount: 0,
          netAmount: 200_000,
          vatTaxableAmount: 200_000,
          vatNonTaxableAmount: 0,
          paymentMethod: 'TM',
          isExcluded: false,
          excludeReason: null,
          eInvoiceId: null,
          eInvoiceReferenceCode: null,
          eInvoiceStatus: null,
        },
        {
          sourceKind: 'POS_ORDER',
          sourceId: 'ord-2',
          documentCode: 'POS-002',
          documentDate: '2026-03-11',
          description: 'Xuất thử nội bộ',
          branchId: 'br-1',
          branchName: 'Chi nhánh chính',
          grossAmount: 100_000,
          discountAmount: 0,
          returnAmount: 0,
          netAmount: 100_000,
          vatTaxableAmount: 100_000,
          vatNonTaxableAmount: 0,
          paymentMethod: 'TM',
          isExcluded: true,
          excludeReason: 'Xuất nội bộ chi nhánh',
          eInvoiceId: null,
          eInvoiceReferenceCode: null,
          eInvoiceStatus: null,
        },
      ],
    };
    vi.spyOn(householdTaxApi, 'getRevenueBookPage').mockResolvedValue(bookRows);
    const excludeSpy = vi.spyOn(householdTaxApi, 'excludeOrder').mockResolvedValue(undefined);
    const restoreSpy = vi.spyOn(householdTaxApi, 'restoreOrder').mockResolvedValue(undefined);

    renderTaxPage();
    await screen.findByText('Nhóm 2 — Kê khai %');

    fireEvent.click(screen.getByRole('tab', { name: /Sổ doanh thu \(S2a-HKD\)/i }));

    await screen.findByText('POS-001');
    expect(screen.getByText('POS-002')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Loại nội bộ' }));
    const reasonInput = await screen.findByPlaceholderText(/Ví dụ:/i);
    fireEvent.change(reasonInput, { target: { value: 'Đơn thử nghiệm nội bộ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận loại trừ' }));

    await waitFor(() => {
      expect(excludeSpy).toHaveBeenCalledWith('ord-1', 'Đơn thử nghiệm nội bộ');
    });

    fireEvent.click(screen.getByRole('button', { name: 'Khôi phục' }));
    await waitFor(() => {
      expect(restoreSpy).toHaveBeenCalledWith('ord-2');
    });
  });

  it('ở tab Hóa đơn điện tử hiển thị lỗi kiểm duyệt tiếng Việt, khóa nút xuất JSON và không rò rỉ từ kỹ thuật', async () => {
    vi.spyOn(householdTaxApi, 'getProfile').mockResolvedValue(buildMockProfile());
    vi.spyOn(householdTaxApi, 'getSummary').mockResolvedValue(buildMockSummary());
    const eInvoiceRows: PagedResult<EInvoiceDto> = {
      page: 1,
      pageSize: 50,
      totalItems: 2,
      items: [
        {
          id: 'inv-1',
          branchId: 'br-1',
          branchName: 'Chi nhánh chính',
          orderId: 'ord-1',
          orderCode: 'POS-001',
          originalInvoiceId: null,
          originalReferenceCode: null,
          referenceCode: 'REF-001',
          invoiceSymbol: '2C26MMT',
          invoiceNumber: null,
          invoiceDate: '2026-03-10',
          nature: 'Original',
          adjustmentType: null,
          amount: 200_000,
          vatTaxable: true,
          paymentMethod: 'CK',
          buyerType: 'Company',
          buyerName: null,
          buyerLegalName: 'Công ty ABC',
          buyerTaxCode: null,
          buyerNationalId: null,
          buyerAddress: 'Hà Nội',
          buyerEmail: null,
          buyerPhone: null,
          buyerCode: null,
          adjustmentReason: null,
          submissionStatus: 'Unsubmitted',
          submittedAtUtc: null,
          createdAt: '2026-03-10T10:00:00Z',
          isValidForSePay: false,
          validationErrors: ['Doanh nghiệp bắt buộc nhập mã số thuế (10 hoặc 13 chữ số).'],
        },
        {
          id: 'inv-2',
          branchId: 'br-1',
          branchName: 'Chi nhánh chính',
          orderId: 'ord-3',
          orderCode: 'POS-003',
          originalInvoiceId: null,
          originalReferenceCode: null,
          referenceCode: 'REF-002',
          invoiceSymbol: '2C26MMT',
          invoiceNumber: '00000018',
          invoiceDate: '2026-03-12',
          nature: 'Original',
          adjustmentType: null,
          amount: 500_000,
          vatTaxable: true,
          paymentMethod: 'TM',
          buyerType: 'Personal',
          buyerName: 'Nguyễn Văn B',
          buyerLegalName: null,
          buyerTaxCode: null,
          buyerNationalId: null,
          buyerAddress: null,
          buyerEmail: null,
          buyerPhone: null,
          buyerCode: null,
          adjustmentReason: null,
          submissionStatus: 'Submitted',
          submittedAtUtc: '2026-03-12T12:00:00Z',
          createdAt: '2026-03-12T10:00:00Z',
          isValidForSePay: true,
          validationErrors: [],
        },
      ],
    };
    vi.spyOn(householdTaxApi, 'getEInvoicePage').mockResolvedValue(eInvoiceRows);
    const adjustSpy = vi
      .spyOn(householdTaxApi, 'createAdjustmentEInvoice')
      .mockResolvedValue({
        ...eInvoiceRows.items[1],
        id: 'inv-adj-1',
        referenceCode: 'REF-ADJ-001',
        nature: 'Adjusted',
        adjustmentType: 'Increase',
        submissionStatus: 'Unsubmitted',
      });

    renderTaxPage();
    await screen.findByText('Nhóm 2 — Kê khai %');

    fireEvent.click(screen.getByRole('tab', { name: 'Hóa đơn điện tử' }));

    await screen.findByText('REF-001');
    expect(
      screen.getByText('Doanh nghiệp bắt buộc nhập mã số thuế (10 hoặc 13 chữ số).'),
    ).toBeInTheDocument();

    const exportJsonBtn = screen.getByRole('button', { name: 'Xuất gói Json' });
    expect(exportJsonBtn).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Điều chỉnh' }));
    const adjustDialog = await screen.findByRole('dialog', { name: 'Lập hóa đơn điều chỉnh' });
    const amountInput = adjustDialog.querySelector('#adjust-amount') as HTMLInputElement;
    fireEvent.change(amountInput, { target: { value: '50000' } });
    const reasonTextarea = adjustDialog.querySelector('textarea') as HTMLTextAreaElement;
    fireEvent.change(reasonTextarea, { target: { value: 'Điều chỉnh bổ sung phụ phí giao hàng' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tạo hóa đơn điều chỉnh' }));

    await waitFor(() => {
      expect(adjustSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          originalInvoiceId: 'inv-2',
          adjustmentType: 'Increase',
          amount: 50_000,
          adjustmentReason: 'Điều chỉnh bổ sung phụ phí giao hàng',
        }),
      );
    });

    const renderedText = document.body.textContent ?? '';
    expect(renderedText).not.toMatch(
      /\(personal\)|\(company\)|\(increase\)|\(decrease\)|\(info\)|line_type|taxsnapshot/i,
    );
  });

  it('truyền đầy đủ bộ lọc fromDate và keyword khi xuất gói JSON chuẩn SePay', async () => {
    vi.spyOn(householdTaxApi, 'getProfile').mockResolvedValue(buildMockProfile());
    vi.spyOn(householdTaxApi, 'getSummary').mockResolvedValue(buildMockSummary());
    const validRow: EInvoiceDto = {
      id: 'inv-ok-1',
      branchId: 'br-1',
      branchName: 'Chi nhánh chính',
      orderId: 'ord-ok-1',
      orderCode: 'POS-OK-1',
      originalInvoiceId: null,
      originalReferenceCode: null,
      referenceCode: 'REF-OK-1',
      invoiceSymbol: '2C26MMT',
      invoiceNumber: null,
      invoiceDate: '2026-03-15',
      nature: 'Original',
      adjustmentType: null,
      amount: 350_000,
      vatTaxable: true,
      paymentMethod: 'TM',
      buyerType: 'Personal',
      buyerName: 'Nguyễn Văn A',
      buyerLegalName: null,
      buyerTaxCode: null,
      buyerNationalId: null,
      buyerAddress: null,
      buyerEmail: null,
      buyerPhone: null,
      buyerCode: null,
      adjustmentReason: null,
      submissionStatus: 'Unsubmitted',
      submittedAtUtc: null,
      createdAt: '2026-03-15T10:00:00Z',
      isValidForSePay: true,
      validationErrors: [],
    };
    vi.spyOn(householdTaxApi, 'getEInvoicePage').mockResolvedValue({
      page: 1,
      pageSize: 50,
      totalItems: 1,
      items: [validRow],
    });
    const exportSpy = vi.spyOn(householdTaxApi, 'exportSePayJson').mockResolvedValue({
      exportedAtUtc: '2026-03-15T10:05:00Z',
      totalInvoices: 1,
      createPayloads: [{}],
      adjustPayloads: [],
    });
    const exportExcelSpy = vi
      .spyOn(householdTaxApi, 'exportEInvoicesExcel')
      .mockResolvedValue(new Blob(['xlsx-bytes'], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-sepay');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

    renderTaxPage();
    await screen.findByText('Nhóm 2 — Kê khai %');
    fireEvent.click(screen.getByRole('tab', { name: 'Hóa đơn điện tử' }));
    await screen.findByText('REF-OK-1');

    const keywordInput = screen.getByPlaceholderText(/Tìm theo mã tham chiếu/i);
    fireEvent.change(keywordInput, { target: { value: 'REF-OK-1' } });
    const fromDateInput = screen.getByLabelText('Từ ngày hóa đơn') as HTMLInputElement;
    fireEvent.click(fromDateInput);
    expect(screen.getByRole('dialog', { name: /bảng chọn từ ngày hóa đơn/i })).toBeInTheDocument();
    fireEvent.change(fromDateInput, { target: { value: '2026-03-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tìm kiếm' }));

    const exportExcelBtn = screen.getByRole('button', { name: 'Xuất Excel' });
    fireEvent.click(exportExcelBtn);

    await waitFor(() => {
      expect(exportExcelSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          year: 2026,
          fromDate: '2026-03-01',
          keyword: 'REF-OK-1',
        }),
      );
    });

    const exportBtn = screen.getByRole('button', { name: 'Xuất gói Json' });
    fireEvent.click(exportBtn);

    await waitFor(() => {
      expect(exportSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          year: 2026,
          fromDate: '2026-03-01',
          keyword: 'REF-OK-1',
        }),
      );
    });

    // Bấm nút Đặt lại phải xóa sạch bộ lọc ngày & từ khóa
    const resetBtn = screen.getByRole('button', { name: 'Đặt lại' });
    fireEvent.click(resetBtn);
    expect(fromDateInput.value).toBe('');
    expect((keywordInput as HTMLInputElement).value).toBe('');
  });

  it('hiển thị gọn đúng 1 dòng kỳ kê khai Cả năm cho Nhóm 1 (<= 1 tỷ) và cho phép bung đối chiếu 4 quý', async () => {
    vi.spyOn(householdTaxApi, 'getProfile').mockResolvedValue(buildMockProfile());
    vi.spyOn(householdTaxApi, 'getSummary').mockResolvedValue(
      buildMockSummary({
        householdGroup: 'Group1_Exempt',
        householdGroupLabel: 'Nhóm 1: Doanh thu từ 1 tỷ/năm trở xuống — Miễn thuế GTGT và TNCN',
        declarationFormCode: '01/TKN-CNKD',
        accountingBookCode: 'S1a-HKD',
        consolidatedAnnualRevenue: 350_000_000,
        posNetRevenue: 300_000_000,
        offPosTaxableRevenue: 50_000_000,
        totalVatAmount: 0,
        totalPitAmount: 0,
        totalTaxAmount: 0,
      }),
    );

    renderTaxPage();

    await screen.findByText('Nhóm 1 — Miễn thuế');
    expect(screen.getByText('Cả năm 2026')).toBeInTheDocument();
    expect(screen.getByText('Mẫu 01/TKN-CNKD')).toBeInTheDocument();
    expect(screen.queryByText('Quý 1/2026')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Xem đối chiếu 4 quý/i }));
    expect(screen.getByText('Quý 1/2026')).toBeInTheDocument();
  });

  it('cho phép nhập Mã số thuế trực tiếp trong TaxProfileModal khi bấm Cập nhật ngay và giữ giá trị mới khi mở lại', async () => {
    const updatedProfile = buildMockProfile({ taxCode: '0109887766', isProfileComplete: true, missingFields: [] });
    vi.spyOn(householdTaxApi, 'getProfile')
      .mockResolvedValueOnce(
        buildMockProfile({
          taxCode: '',
          isProfileComplete: false,
          missingFields: ['Mã số thuế'],
        }),
      )
      .mockResolvedValue(updatedProfile);
    vi.spyOn(householdTaxApi, 'getSummary').mockResolvedValue(buildMockSummary());
    const updateProfileSpy = vi
      .spyOn(householdTaxApi, 'updateProfile')
      .mockResolvedValue(updatedProfile);

    renderTaxPage();
    await screen.findByText(/Hồ sơ khai thuế còn thiếu/i);

    fireEvent.click(screen.getByRole('button', { name: 'Cập nhật ngay' }));
    const taxCodeInput = await screen.findByLabelText(/Mã số thuế \(MST \/ CCCD\)/i);
    fireEvent.change(taxCodeInput, { target: { value: '0109887766' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu hồ sơ thuế' }));

    await waitFor(() => {
      expect(updateProfileSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          taxCode: '0109887766',
        }),
      );
    });

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(screen.queryByText(/Hồ sơ khai thuế còn thiếu/i)).toBeNull();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Hồ sơ thuế' }));
    const reopenedInput = (await screen.findByLabelText(/Mã số thuế \(MST \/ CCCD\)/i)) as HTMLInputElement;
    expect(reopenedInput.value).toBe('0109887766');
  });

  it('hiển thị banner lỗi trung thực với nút Thử lại khi API tổng hợp thuế thất bại và phục hồi khi bấm Thử lại', async () => {
    vi.spyOn(householdTaxApi, 'getProfile').mockResolvedValue(buildMockProfile());
    const getSummarySpy = vi
      .spyOn(householdTaxApi, 'getSummary')
      .mockRejectedValueOnce(new Error('Mất kết nối máy chủ tạm thời'))
      .mockResolvedValueOnce(buildMockSummary());

    renderTaxPage();

    const retryBtn = await screen.findByRole('button', { name: 'Thử lại' });
    expect(document.querySelector('.tax-error-banner')).not.toBeNull();

    fireEvent.click(retryBtn);

    await screen.findByText('Nhóm 2 — Kê khai %');
    expect(getSummarySpy).toHaveBeenCalledTimes(2);
    expect(document.querySelector('.tax-error-banner')).toBeNull();
  });

  it('mở ConfirmModal xác nhận trước khi xóa bản nháp hóa đơn điện tử', async () => {
    vi.spyOn(householdTaxApi, 'getProfile').mockResolvedValue(buildMockProfile());
    vi.spyOn(householdTaxApi, 'getSummary').mockResolvedValue(buildMockSummary());
    const draftRow: EInvoiceDto = {
      id: 'inv-draft-1',
      branchId: 'br-1',
      branchName: 'Chi nhánh chính',
      orderId: 'ord-draft-1',
      orderCode: 'POS-DRAFT-1',
      originalInvoiceId: null,
      originalReferenceCode: null,
      referenceCode: 'REF-DRAFT-1',
      invoiceSymbol: '2C26MMT',
      invoiceNumber: null,
      invoiceDate: '2026-03-16',
      nature: 'Original',
      adjustmentType: null,
      amount: 120_000,
      vatTaxable: true,
      paymentMethod: 'TM',
      buyerType: 'Personal',
      buyerName: 'Khách lẻ',
      buyerLegalName: null,
      buyerTaxCode: null,
      buyerNationalId: null,
      buyerAddress: null,
      buyerEmail: null,
      buyerPhone: null,
      buyerCode: null,
      adjustmentReason: null,
      submissionStatus: 'Unsubmitted',
      submittedAtUtc: null,
      createdAt: '2026-03-16T10:00:00Z',
      isValidForSePay: true,
      validationErrors: [],
    };
    vi.spyOn(householdTaxApi, 'getEInvoicePage').mockResolvedValue({
      page: 1,
      pageSize: 50,
      totalItems: 1,
      items: [draftRow],
    });
    const deleteSpy = vi.spyOn(householdTaxApi, 'deleteDraftEInvoice').mockResolvedValue(undefined);

    renderTaxPage();
    await screen.findByText('Nhóm 2 — Kê khai %');
    fireEvent.click(screen.getByRole('tab', { name: 'Hóa đơn điện tử' }));
    await screen.findByText('REF-DRAFT-1');

    fireEvent.click(screen.getByRole('button', { name: 'Xóa' }));

    expect(deleteSpy).not.toHaveBeenCalled();
    expect(await screen.findByText('Xóa bản nháp hóa đơn điện tử')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Xóa bản nháp' }));

    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith('inv-draft-1');
    });
  });

  it('giải mã ProblemDetails JSON bên trong Blob lỗi 422 từ financeHttpClient', async () => {
    const originalAdapter = financeHttpClient.defaults.adapter;
    const errorBlob = new Blob(
      [JSON.stringify({ errorCode: 'ORDER_HAS_EINVOICE', detail: 'Đơn hàng đã có hóa đơn' })],
      { type: 'application/problem+json' },
    );

    financeHttpClient.defaults.adapter = async (config) => {
      const error = Object.assign(new Error('Request failed with status code 422'), {
        config,
        isAxiosError: true,
        response: {
          status: 422,
          statusText: 'Unprocessable Entity',
          headers: {},
          config,
          data: errorBlob,
        },
      });
      throw error;
    };

    try {
      await expect(householdTaxApi.exportTaxExcel(2026)).rejects.toThrow(
        'Đơn hàng đã có hóa đơn',
      );
    } finally {
      financeHttpClient.defaults.adapter = originalAdapter;
    }
  });
});
