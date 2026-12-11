import { useCallback, useEffect, useMemo, useState, type FC } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Landmark,
  RefreshCw,
  Settings2,
} from 'lucide-react';
import { AppToast, ConfirmModal, SelectDropdown, type ToastState } from '../../../components/common';
import { useAuthStore } from '../../../stores/useAuthStore';
import { householdTaxApi } from '../api/householdTaxApi';
import {
  useEInvoices,
  useHouseholdTaxMutations,
  useTaxProfile,
  useTaxRevenueBook,
  useTaxSummary,
} from '../hooks/useHouseholdTax';
import { TaxDeclarationTab } from '../components/TaxDeclarationTab';
import { TaxRevenueBookTab } from '../components/TaxRevenueBookTab';
import { TaxEInvoiceTab } from '../components/TaxEInvoiceTab';
import {
  EInvoiceAdjustmentModal,
  EInvoiceBuyerModal,
  EInvoiceDetailModal,
  ExcludeOrderModal,
  MarkSubmittedModal,
  TaxProfileModal,
} from '../components/modals';
import { getFallbackInvoiceSymbol } from '../components/modals/taxModalConstants';
import type {
  CreateAdjustmentEInvoiceRequest,
  CreateEInvoiceFromOrderRequest,
  EInvoiceDetailDto,
  EInvoiceDto,
  EInvoiceQuery,
  TaxFilingStatus,
  TaxRevenueBookQuery,
  TaxRevenueBookRowDto,
  UpdateEInvoiceBuyerRequest,
  UpdateTaxProfileRequest,
} from '../types/householdTax';
import '../household-tax.css';

type TaxTabKey = 'declaration' | 'revenue-book' | 'einvoices';

const DEFAULT_CURRENT_YEAR = new Date().getFullYear();

function downloadBlobFile(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function downloadJsonFile(data: unknown, filename: string): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
  downloadBlobFile(blob, filename);
}

function parseTab(raw: string | null): TaxTabKey {
  if (raw === 'revenue-book' || raw === 'einvoices') return raw;
  return 'declaration';
}

function toErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

export const HouseholdTaxPage: FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuthStore();
  const canManageTax = user?.role?.toUpperCase() === 'STORE_OWNER';

  const urlYear = Number(searchParams.get('year')) || DEFAULT_CURRENT_YEAR;
  const rawQuarter = Number(searchParams.get('quarter'));
  const initialQuarter = rawQuarter >= 1 && rawQuarter <= 4 ? rawQuarter : undefined;
  const activeTab = parseTab(searchParams.get('tab'));

  const [selectedYear, setSelectedYear] = useState<number>(urlYear);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  const [revenueBookQuery, setRevenueBookQuery] = useState<TaxRevenueBookQuery>({
    year: urlYear,
    quarter: initialQuarter,
    includeExcluded: false,
    page: 1,
    pageSize: 50,
  });

  const [eInvoiceQuery, setEInvoiceQuery] = useState<EInvoiceQuery>({
    year: urlYear,
    quarter: initialQuarter,
    page: 1,
    pageSize: 50,
  });

  useEffect(() => {
    const paramYear = Number(searchParams.get('year'));
    if (paramYear >= 2020 && paramYear <= 2100 && paramYear !== selectedYear) {
      setSelectedYear(paramYear);
      setRevenueBookQuery((prev) => ({ ...prev, year: paramYear, page: 1 }));
      setEInvoiceQuery((prev) => ({ ...prev, year: paramYear, fromDate: undefined, toDate: undefined, page: 1 }));
    }
  }, [searchParams, selectedYear]);

  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [excludingRow, setExcludingRow] = useState<TaxRevenueBookRowDto | null>(null);
  const [deletingInvoice, setDeletingInvoice] = useState<EInvoiceDto | null>(null);
  const [buyerModalState, setBuyerModalState] = useState<{
    open: boolean;
    mode: 'create' | 'edit';
    orderRow?: TaxRevenueBookRowDto | null;
    invoice?: EInvoiceDto | null;
  }>({ open: false, mode: 'create' });
  const [adjustingInvoice, setAdjustingInvoice] = useState<EInvoiceDto | null>(null);
  const [submittingInvoice, setSubmittingInvoice] = useState<EInvoiceDto | null>(null);
  const [detailState, setDetailState] = useState<{
    open: boolean;
    isLoading: boolean;
    detail: EInvoiceDetailDto | null;
  }>({ open: false, isLoading: false, detail: null });

  const showToast = useCallback((message: string, type: ToastState['type'] = 'success') => {
    setToast({ id: `${Date.now()}-${Math.random()}`, message, type });
  }, []);

  const profileQuery = useTaxProfile();
  const summaryQuery = useTaxSummary(selectedYear);
  const revenueBookQueryResult = useTaxRevenueBook(revenueBookQuery, activeTab === 'revenue-book');
  const eInvoicesQueryResult = useEInvoices(eInvoiceQuery, activeTab === 'einvoices');
  const mutations = useHouseholdTaxMutations(selectedYear);

  const yearOptions = useMemo(() => {
    const base = new Set([DEFAULT_CURRENT_YEAR - 1, DEFAULT_CURRENT_YEAR, DEFAULT_CURRENT_YEAR + 1, selectedYear]);
    return Array.from(base)
      .sort((a, b) => b - a)
      .map((y) => ({ value: String(y), label: `Năm ${y}` }));
  }, [selectedYear]);

  const handleRevenueBookQueryChange = useCallback(
    (patch: Partial<TaxRevenueBookQuery>) => {
      setRevenueBookQuery((prev) => ({ ...prev, ...patch }));
      if ('quarter' in patch) {
        setSearchParams(
          (prev) => {
            const next = new URLSearchParams(prev);
            if (patch.quarter) next.set('quarter', String(patch.quarter));
            else next.delete('quarter');
            return next;
          },
          { replace: true },
        );
      }
    },
    [setSearchParams],
  );

  const handleEInvoiceQueryChange = useCallback(
    (patch: Partial<EInvoiceQuery>) => {
      setEInvoiceQuery((prev) => ({ ...prev, ...patch }));
      if ('quarter' in patch) {
        setSearchParams(
          (prev) => {
            const next = new URLSearchParams(prev);
            if (patch.quarter) next.set('quarter', String(patch.quarter));
            else next.delete('quarter');
            return next;
          },
          { replace: true },
        );
      }
    },
    [setSearchParams],
  );

  const handleYearChange = (nextYear: number) => {
    setSelectedYear(nextYear);
    setRevenueBookQuery((prev) => ({ ...prev, year: nextYear, page: 1 }));
    setEInvoiceQuery((prev) => ({
      ...prev,
      year: nextYear,
      fromDate: undefined,
      toDate: undefined,
      page: 1,
    }));
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('year', String(nextYear));
    setSearchParams(nextParams, { replace: true });
  };

  const handleTabChange = (nextTab: TaxTabKey) => {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('tab', nextTab);
    setSearchParams(nextParams, { replace: true });
  };

  const handleRefresh = async () => {
    const results = await Promise.all([
      profileQuery.refetch(),
      summaryQuery.refetch(),
      activeTab === 'revenue-book' ? revenueBookQueryResult.refetch() : Promise.resolve(null),
      activeTab === 'einvoices' ? eInvoicesQueryResult.refetch() : Promise.resolve(null),
    ]);

    const failed = results.find((res) => res && res.isError);
    if (failed) {
      showToast(toErrorMessage(failed.error, 'Không thể làm mới dữ liệu lúc này.'), 'error');
      return;
    }
    showToast('Đã cập nhật dữ liệu mới nhất.', 'info');
  };

  const openProfileModal = () => {
    setIsProfileModalOpen(true);
    void profileQuery.refetch();
  };

  const handleSaveProfile = async (req: UpdateTaxProfileRequest) => {
    await mutations.updateProfile.mutateAsync(req);
    showToast('Đã lưu thông tin hồ sơ khai thuế.');
  };

  const handleToggleFiling = async (year: number, quarter: number, nextStatus: TaxFilingStatus) => {
    try {
      await mutations.updatePeriodFiling.mutateAsync({ year, quarter, status: nextStatus });
      const label = quarter === 0 ? `Năm ${year}` : `Quý ${quarter}/${year}`;
      showToast(
        nextStatus === 'Submitted'
          ? `Đã đánh dấu Đã nộp cho ${label}.`
          : `Đã chuyển ${label} về trạng thái Chưa nộp.`,
      );
    } catch (err) {
      showToast(toErrorMessage(err, 'Không thể cập nhật trạng thái nộp.'), 'error');
    }
  };

  const handleExportTaxExcel = async (year: number, quarter?: number) => {
    if (isExporting) return;
    setIsExporting(true);
    try {
      const blob = await householdTaxApi.exportTaxExcel(year, quarter);
      const suffix = quarter ? `-Q${quarter}` : '-Nam';
      downloadBlobFile(blob, `So-Thue-HKD-${year}${suffix}.xlsx`);
      showToast('Đã tải xuống tệp Excel tờ khai và sổ doanh thu.');
    } catch (err) {
      showToast(toErrorMessage(err, 'Không thể xuất tệp báo cáo thuế.'), 'error');
    } finally {
      setIsExporting(false);
    }
  };

  const handleConfirmExclude = async (orderId: string, reason: string) => {
    await mutations.excludeOrder.mutateAsync({ orderId, reason });
    showToast('Đã loại trừ đơn hàng khỏi doanh thu tính thuế.');
  };

  const handleRestoreOrder = async (orderId: string) => {
    try {
      await mutations.restoreOrder.mutateAsync(orderId);
      showToast('Đã khôi phục đơn hàng vào sổ doanh thu.');
    } catch (err) {
      showToast(toErrorMessage(err, 'Không thể khôi phục đơn hàng.'), 'error');
    }
  };

  const handleCreateEInvoiceFromRow = async (orderId: string) => {
    const matchedRow = revenueBookQueryResult.data?.items.find((r) => r.sourceId === orderId) ?? null;
    if (!matchedRow) {
      showToast('Không tìm thấy thông tin đơn hàng để lập hóa đơn.', 'error');
      return;
    }
    setBuyerModalState({ open: true, mode: 'create', orderRow: matchedRow });
  };

  const handleCreateEInvoice = async (req: CreateEInvoiceFromOrderRequest) => {
    await mutations.createFromOrder.mutateAsync(req);
    showToast('Đã lập hóa đơn điện tử thành công.');
  };

  const handleUpdateBuyer = async (id: string, req: UpdateEInvoiceBuyerRequest) => {
    await mutations.updateBuyer.mutateAsync({ id, req });
    showToast('Đã cập nhật thông tin người mua hóa đơn.');
  };

  const handleCreateAdjustment = async (req: CreateAdjustmentEInvoiceRequest) => {
    await mutations.createAdjustment.mutateAsync(req);
    showToast('Đã lập hóa đơn điều chỉnh thành công.');
  };

  const handleConfirmSubmitted = async (id: string, invoiceNumber: string | null) => {
    await mutations.markSubmitted.mutateAsync({ items: [{ id, invoiceNumber }] });
    showToast('Đã xác nhận hóa đơn ở trạng thái Đã nộp.');
  };

  const handleConfirmDeleteDraft = async () => {
    if (!deletingInvoice) return;
    try {
      await mutations.deleteDraft.mutateAsync(deletingInvoice.id);
      setDeletingInvoice(null);
      showToast('Đã xóa bản nháp hóa đơn điện tử.');
    } catch (err) {
      showToast(toErrorMessage(err, 'Không thể xóa hóa đơn.'), 'error');
    }
  };

  const handleViewEInvoiceDetail = async (id: string) => {
    setDetailState({ open: true, isLoading: true, detail: null });
    try {
      const detail = await householdTaxApi.getEInvoiceDetail(id);
      setDetailState({ open: true, isLoading: false, detail });
    } catch (err) {
      setDetailState({ open: false, isLoading: false, detail: null });
      showToast(toErrorMessage(err, 'Không thể tải chi tiết hóa đơn.'), 'error');
    }
  };

  const buildEInvoiceExportRequest = (filterOverride?: Partial<EInvoiceQuery>) => {
    const merged = { ...eInvoiceQuery, ...filterOverride };
    return {
      year: merged.year ?? null,
      quarter: merged.quarter ?? null,
      fromDate: merged.fromDate || null,
      toDate: merged.toDate || null,
      branchId: merged.branchId || null,
      submissionStatus: merged.submissionStatus ?? null,
      nature: merged.nature ?? null,
      keyword: merged.keyword?.trim() || null,
    };
  };

  const handleExportSePayJson = async (filterOverride?: Partial<EInvoiceQuery>) => {
    if (isExporting) return;
    setIsExporting(true);
    try {
      const req = buildEInvoiceExportRequest(filterOverride);
      const bundle = await householdTaxApi.exportSePayJson(req);
      downloadJsonFile(bundle, `SePay-HoaDonDienTu-${req.year ?? selectedYear}.json`);
      showToast(`Đã xuất gói tệp JSON chuẩn SePay (${bundle.totalInvoices} hóa đơn).`);
    } catch (err) {
      showToast(toErrorMessage(err, 'Không thể xuất gói JSON.'), 'error');
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportEInvoiceExcel = async (filterOverride?: Partial<EInvoiceQuery>) => {
    if (isExporting) return;
    setIsExporting(true);
    try {
      const req = buildEInvoiceExportRequest(filterOverride);
      const blob = await householdTaxApi.exportEInvoicesExcel(req);
      const yearLabel = req.year ?? selectedYear;
      const quarterSuffix = req.quarter ? `_Q${req.quarter}` : '';
      downloadBlobFile(blob, `BangKe_HoaDonDienTu_${yearLabel}${quarterSuffix}.xlsx`);
      showToast('Đã xuất tệp bảng kê Excel hóa đơn điện tử.');
    } catch (err) {
      showToast(toErrorMessage(err, 'Không thể xuất bảng kê Excel.'), 'error');
    } finally {
      setIsExporting(false);
    }
  };

  const isRefreshing =
    profileQuery.isFetching ||
    summaryQuery.isFetching ||
    revenueBookQueryResult.isFetching ||
    eInvoicesQueryResult.isFetching;

  const isMutating =
    mutations.updatePeriodFiling.isPending ||
    mutations.restoreOrder.isPending ||
    mutations.deleteDraft.isPending;

  const profile = profileQuery.data;
  const summary = summaryQuery.data;
  const isGroup2 = summary?.householdGroup === 'Group2_RevenuePercent';
  const isTableViewportTab = activeTab === 'revenue-book' || activeTab === 'einvoices';

  return (
    <div className={`tax-page${isTableViewportTab ? ' tax-page--fit' : ''}`}>
      <div className="tax-content-container">
        <header className="tax-page-header">
          <div className="tax-header-title-row">
            <Landmark size={20} className="tax-text-teal" />
            <h1>Thuế &amp; sổ sách</h1>
            {summary && (
              <span className={`tax-group-badge ${isGroup2 ? 'warning' : 'safe'}`}>
                {isGroup2 ? 'Nhóm 2 — Kê khai %' : 'Nhóm 1 — Miễn thuế'}
              </span>
            )}
          </div>

          <div className="tax-header-controls">
            <SelectDropdown
              ariaLabel="Chọn năm tính thuế"
              value={String(selectedYear)}
              options={yearOptions}
              minWidth={112}
              onChange={(val) => handleYearChange(Number(val))}
            />

            <button
              type="button"
              className="tax-btn tax-btn--secondary"
              onClick={openProfileModal}
            >
              <Settings2 size={15} />
              <span>Hồ sơ thuế</span>
            </button>

            <button
              type="button"
              className="tax-btn tax-btn--secondary tax-btn--icon"
              disabled={isRefreshing}
              aria-label="Làm mới"
              title="Làm mới dữ liệu"
              onClick={() => void handleRefresh()}
            >
              <RefreshCw size={15} className={`tax-refresh-icon ${isRefreshing ? 'spinning' : ''}`} />
            </button>
          </div>
        </header>

        {profileQuery.isError && (
          <div className="tax-error-banner" role="alert">
            <span className="tax-error-banner-text">
              {toErrorMessage(profileQuery.error, 'Không thể tải thông tin hồ sơ khai thuế.')}
            </span>
            <button
              type="button"
              className="tax-btn tax-btn--sm tax-btn--secondary"
              onClick={() => void profileQuery.refetch()}
            >
              Thử lại
            </button>
          </div>
        )}

        {profile && !profile.isProfileComplete && (
          <div className="tax-warning-banner tax-warning-banner--inline" role="alert">
            <span>
              Hồ sơ khai thuế còn thiếu: {profile.missingFields.join(', ')}.
            </span>
            {canManageTax && (
              <button
                type="button"
                className="tax-btn tax-btn--sm tax-btn--primary"
                onClick={openProfileModal}
              >
                Cập nhật ngay
              </button>
            )}
          </div>
        )}

        <nav className="tax-tab-bar" role="tablist" aria-label="Phân hệ thuế và hóa đơn">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'declaration'}
            className={`tax-tab-item ${activeTab === 'declaration' ? 'active' : ''}`}
            onClick={() => handleTabChange('declaration')}
          >
            Tờ khai thuế
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'revenue-book'}
            className={`tax-tab-item ${activeTab === 'revenue-book' ? 'active' : ''}`}
            onClick={() => handleTabChange('revenue-book')}
          >
            {summary?.accountingBookCode ? `Sổ doanh thu (${summary.accountingBookCode})` : 'Sổ doanh thu'}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'einvoices'}
            className={`tax-tab-item ${activeTab === 'einvoices' ? 'active' : ''}`}
            onClick={() => handleTabChange('einvoices')}
          >
            Hóa đơn điện tử
          </button>
        </nav>

        {activeTab === 'declaration' && (
          <TaxDeclarationTab
            summary={summary}
            isLoading={summaryQuery.isLoading}
            isError={summaryQuery.isError}
            errorMessage={toErrorMessage(summaryQuery.error, 'Không thể tải dữ liệu tờ khai thuế.')}
            isBusy={isMutating || isExporting}
            canManageTax={canManageTax}
            onRetry={() => void summaryQuery.refetch()}
            onToggleFiling={handleToggleFiling}
            onExportExcel={handleExportTaxExcel}
          />
        )}

        {activeTab === 'revenue-book' && (
          <TaxRevenueBookTab
            bookCode={summary?.accountingBookCode ?? ''}
            query={revenueBookQuery}
            data={revenueBookQueryResult.data}
            isLoading={revenueBookQueryResult.isLoading}
            isError={revenueBookQueryResult.isError}
            errorMessage={toErrorMessage(revenueBookQueryResult.error, 'Không thể tải sổ doanh thu.')}
            isBusy={isMutating}
            canManageTax={canManageTax}
            onRetry={() => void revenueBookQueryResult.refetch()}
            onQueryChange={handleRevenueBookQueryChange}
            onExcludeOrder={(row) => setExcludingRow(row)}
            onRestoreOrder={handleRestoreOrder}
            onCreateEInvoice={handleCreateEInvoiceFromRow}
          />
        )}

        {activeTab === 'einvoices' && (
          <TaxEInvoiceTab
            query={eInvoiceQuery}
            data={eInvoicesQueryResult.data}
            isLoading={eInvoicesQueryResult.isLoading}
            isError={eInvoicesQueryResult.isError}
            errorMessage={toErrorMessage(eInvoicesQueryResult.error, 'Không thể tải danh sách hóa đơn điện tử.')}
            isExporting={isExporting}
            isBusy={isMutating || isExporting}
            canManageTax={canManageTax}
            onRetry={() => void eInvoicesQueryResult.refetch()}
            onQueryChange={handleEInvoiceQueryChange}
            onViewDetail={(id) => void handleViewEInvoiceDetail(id)}
            onEditBuyer={(inv) => setBuyerModalState({ open: true, mode: 'edit', invoice: inv })}
            onCreateAdjustment={(inv) => setAdjustingInvoice(inv)}
            onMarkSubmitted={(inv) => setSubmittingInvoice(inv)}
            onRequestDelete={(inv) => setDeletingInvoice(inv)}
            onExportExcel={handleExportEInvoiceExcel}
            onExportJson={handleExportSePayJson}
          />
        )}
      </div>

      <TaxProfileModal
        open={isProfileModalOpen}
        profile={profile}
        isSaving={mutations.updateProfile.isPending}
        onClose={() => setIsProfileModalOpen(false)}
        onSave={handleSaveProfile}
      />

      <ExcludeOrderModal
        row={excludingRow}
        isSaving={mutations.excludeOrder.isPending}
        onClose={() => setExcludingRow(null)}
        onConfirm={handleConfirmExclude}
      />

      <EInvoiceBuyerModal
        open={buyerModalState.open}
        mode={buyerModalState.mode}
        orderRow={buyerModalState.orderRow}
        invoice={buyerModalState.invoice}
        defaultSymbol={profile?.defaultInvoiceSymbol || getFallbackInvoiceSymbol(selectedYear)}
        isSaving={mutations.createFromOrder.isPending || mutations.updateBuyer.isPending}
        onClose={() => setBuyerModalState({ open: false, mode: 'create' })}
        onCreate={handleCreateEInvoice}
        onUpdate={handleUpdateBuyer}
      />

      <EInvoiceAdjustmentModal
        originInvoice={adjustingInvoice}
        isSaving={mutations.createAdjustment.isPending}
        onClose={() => setAdjustingInvoice(null)}
        onSubmit={handleCreateAdjustment}
      />

      <MarkSubmittedModal
        invoice={submittingInvoice}
        isSaving={mutations.markSubmitted.isPending}
        onClose={() => setSubmittingInvoice(null)}
        onConfirm={handleConfirmSubmitted}
      />

      <EInvoiceDetailModal
        open={detailState.open}
        detail={detailState.detail}
        isLoading={detailState.isLoading}
        onClose={() => setDetailState({ open: false, isLoading: false, detail: null })}
      />

      <ConfirmModal
        isOpen={Boolean(deletingInvoice)}
        onClose={() => setDeletingInvoice(null)}
        onConfirm={handleConfirmDeleteDraft}
        title="Xóa bản nháp hóa đơn điện tử"
        message="Bạn có chắc chắn muốn xóa bản nháp hóa đơn này? Hóa đơn đã nộp sẽ không thể xóa."
        itemCode={deletingInvoice?.referenceCode}
        confirmText="Xóa bản nháp"
        isLoading={mutations.deleteDraft.isPending}
      />

      <AppToast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
};
