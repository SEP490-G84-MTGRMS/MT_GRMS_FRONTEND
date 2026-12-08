import '@testing-library/jest-dom/vitest';
import type { ComponentProps } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TaxDeclarationTab } from '../components/TaxDeclarationTab';
import { TaxEInvoiceTab } from '../components/TaxEInvoiceTab';
import { EInvoiceBuyerModal } from '../components/modals/EInvoiceBuyerModal';
import { EInvoiceAdjustmentModal } from '../components/modals/EInvoiceAdjustmentModal';
import { useTaxSummary } from '../hooks/useHouseholdTax';
import { householdTaxApi } from '../api/householdTaxApi';
import type {
  EInvoiceDto,
  EInvoiceQuery,
  HouseholdTaxSummaryResponse,
} from '../types/householdTax';

function buildSummaryFixture(): HouseholdTaxSummaryResponse {
  const raw = {
    year: 2026,
    householdGroup: 'Group2_RevenuePercent',
    householdGroupLabel: 'Nhóm 2 — Kê khai theo tỷ lệ % doanh thu',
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
    totalTaxPaidFromCashbook: 5_000_000,
    estimatedRemainingTax: 8_000_000,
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
    branchBreakdowns: [],
  };
  return raw as unknown as HouseholdTaxSummaryResponse;
}

function buildInvoiceDto(overrides: Partial<EInvoiceDto> = {}): EInvoiceDto {
  return {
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
    invoiceDate: '2026-06-15',
    nature: 'Original',
    adjustmentType: null,
    amount: 500_000,
    vatTaxable: true,
    paymentMethod: 'TM',
    buyerType: 'Personal',
    buyerName: 'Nguyễn Văn A',
    buyerLegalName: null,
    buyerTaxCode: null,
    buyerNationalId: '001099000111',
    buyerAddress: 'Hà Nội',
    buyerEmail: 'a@test.local',
    buyerPhone: '0912345678',
    buyerCode: 'KH-0099',
    adjustmentReason: null,
    submissionStatus: 'Unsubmitted',
    submittedAtUtc: null,
    createdAt: '2026-06-15T10:00:00Z',
    isValidForSePay: true,
    validationErrors: [],
    ...overrides,
  };
}

function TaxSummaryProbe({ year }: { year: number }) {
  const { data } = useTaxSummary(year);
  return <div>{data ? `year-${data.year}` : 'loading'}</div>;
}

describe('Wave0TaxAuditProbe (Red tests for Tax, E-Invoice & Cache Invalidation)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('TaxDeclarationTab does NOT render totalTaxPaidFromCashbook or estimatedRemainingTax (Q6-C)', () => {
    render(
      <TaxDeclarationTab
        summary={buildSummaryFixture()}
        isLoading={false}
        isError={false}
        errorMessage=""
        isBusy={false}
        canManageTax={true}
        onRetry={vi.fn()}
        onToggleFiling={vi.fn().mockResolvedValue(undefined)}
        onExportExcel={vi.fn().mockResolvedValue(undefined)}
      />,
    );

    expect(screen.getByText('Tổng thuế phải nộp')).toBeInTheDocument();
    expect(screen.queryByText(/Đã thực nộp thuế/i)).toBeNull();
    expect(screen.queryByText(/Còn phải nộp/i)).toBeNull();
  });

  it('EInvoiceBuyerModal preserves buyerCode on draft update and auto-syncs YY in invoiceSymbol when invoiceDate changes year', async () => {
    const onUpdate = vi.fn().mockResolvedValue(undefined);
    const draft = buildInvoiceDto({
      id: 'inv-draft-99',
      buyerCode: 'KH-0099',
      invoiceSymbol: '2C26MMT',
      invoiceDate: '2026-06-15',
      submissionStatus: 'Unsubmitted',
    });

    render(
      <EInvoiceBuyerModal
        open={true}
        mode="edit"
        invoice={draft}
        defaultSymbol="2C26MMT"
        isSaving={false}
        onClose={vi.fn()}
        onCreate={vi.fn().mockResolvedValue(undefined)}
        onUpdate={onUpdate}
      />,
    );

    const dateInput = screen.getByLabelText(/Ngày lập hóa đơn/i) as HTMLInputElement;
    const symbolInput = screen.getByLabelText(/Ký hiệu hóa đơn/i) as HTMLInputElement;

    expect(symbolInput.value).toBe('2C26MMT');

    // Change invoiceDate from 2026 to 2025 -> symbol must auto-sync YY to 2C25MMT
    fireEvent.change(dateInput, { target: { value: '2025-12-20' } });
    expect(symbolInput.value).toBe('2C25MMT');

    fireEvent.click(screen.getByRole('button', { name: /Lưu thay đổi/i }));

    await waitFor(() => {
      expect(onUpdate).toHaveBeenCalledWith(
        'inv-draft-99',
        expect.objectContaining({
          invoiceSymbol: '2C25MMT',
          invoiceDate: '2025-12-20',
          buyerCode: 'KH-0099',
        }),
      );
    });
  });

  it('EInvoiceAdjustmentModal validates invoiceDate required and invoiceDate >= origin.invoiceDate', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const origin = buildInvoiceDto({
      id: 'inv-orig-1',
      invoiceDate: '2026-05-15',
      submissionStatus: 'Submitted',
      invoiceNumber: '0000012',
    });

    render(
      <EInvoiceAdjustmentModal
        originInvoice={origin}
        isSaving={false}
        onClose={vi.fn()}
        onSubmit={onSubmit}
      />,
    );

    fireEvent.click(screen.getByLabelText(/Điều chỉnh thông tin/i));
    fireEvent.change(screen.getByLabelText(/Lý do \/ Nội dung điều chỉnh/i), {
      target: { value: 'Cập nhật địa chỉ' },
    });

    const dateInput = screen.getByLabelText(/Ngày lập hóa đơn điều chỉnh/i) as HTMLInputElement;

    // Case 1: Empty invoiceDate
    fireEvent.change(dateInput, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: /Tạo hóa đơn điều chỉnh/i }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();

    // Case 2: invoiceDate earlier than origin.invoiceDate (2026-05-10 < 2026-05-15)
    fireEvent.change(dateInput, { target: { value: '2026-05-10' } });
    fireEvent.click(screen.getByRole('button', { name: /Tạo hóa đơn điều chỉnh/i }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();

    // Case 3: Huge 30-digit paste into MoneyInput must clamp safely without rendering "undefined"
    fireEvent.click(screen.getByLabelText(/Điều chỉnh tăng/i));
    const amountInput = document.querySelector('#adjust-amount') as HTMLInputElement;
    fireEvent.change(amountInput, { target: { value: '389252599999090900000000000000' } });
    expect(amountInput.value).toBe('9.999.999.999.999');
    expect(document.body.textContent ?? '').not.toContain('undefined');
  });

  it('TaxEInvoiceTab displays global totalInvalidCount from paged response even when page 1 items has 0 invalid items', () => {
    const query: EInvoiceQuery = { year: 2026, page: 1, pageSize: 50 };
    const pagedData = {
      items: [buildInvoiceDto({ id: 'inv-valid-1', isValidForSePay: true, validationErrors: [] })],
      page: 1,
      pageSize: 50,
      totalItems: 60,
      totalInvalidCount: 4,
    } as unknown as ComponentProps<typeof TaxEInvoiceTab>['data'];

    render(
      <TaxEInvoiceTab
        query={query}
        data={pagedData}
        isLoading={false}
        isError={false}
        errorMessage=""
        isExporting={false}
        isBusy={false}
        canManageTax={true}
        onRetry={vi.fn()}
        onQueryChange={vi.fn()}
        onViewDetail={vi.fn()}
        onEditBuyer={vi.fn()}
        onCreateAdjustment={vi.fn()}
        onMarkSubmitted={vi.fn()}
        onRequestDelete={vi.fn()}
        onExportJson={vi.fn().mockResolvedValue(undefined)}
        onExportExcel={vi.fn().mockResolvedValue(undefined)}
      />,
    );

    const warningBanner = screen.getByRole('alert');
    expect(warningBanner).toBeInTheDocument();
    expect(warningBanner.textContent).toContain('4');
    expect(screen.getByRole('button', { name: /Xuất Excel bảng kê/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Xuất gói Json/i })).toBeDisabled();
  });

  it('useTaxSummary uses staleTime: 0 / refetchOnMount: always so remounting within <30s refetches fresh data', async () => {
    const getSummarySpy = vi
      .spyOn(householdTaxApi, 'getSummary')
      .mockResolvedValue(buildSummaryFixture());

    const qc = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
      },
    });

    const firstRender = render(
      <QueryClientProvider client={qc}>
        <TaxSummaryProbe year={2026} />
      </QueryClientProvider>,
    );

    await screen.findByText('year-2026');
    expect(getSummarySpy).toHaveBeenCalledTimes(1);

    firstRender.unmount();

    // Immediately remount on same QueryClient (inside old 30s staleTime window)
    render(
      <QueryClientProvider client={qc}>
        <TaxSummaryProbe year={2026} />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(getSummarySpy).toHaveBeenCalledTimes(2);
    });
  });
});
