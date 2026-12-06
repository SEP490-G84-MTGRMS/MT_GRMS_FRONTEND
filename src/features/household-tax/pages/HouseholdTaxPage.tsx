import { useCallback, useMemo, useState, type FC } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  BookOpen,
  FileSpreadsheet,
  FileText,
  RefreshCw,
  Settings2,
} from 'lucide-react';
import { useAuthStore } from '../../../stores/useAuthStore';
import { AdminToast, type ToastState } from '../../admin/components';
import { ThresholdRuler } from '../../../components/common/ThresholdRuler';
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
} from '../components/TaxModals';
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

export const HouseholdTaxPage: FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuthStore();
  const canManageTax = user?.role?.toUpperCase() === 'STORE_OWNER';

  const initialYear = Number(searchParams.get('year')) || DEFAULT_CURRENT_YEAR;
  const initialQuarter = Number(searchParams.get('quarter')) || undefined;
  const activeTab = parseTab(searchParams.get('tab'));

  const [selectedYear, setSelectedYear] = useState<number>(initialYear);
  const [toast, setToast] = useState<ToastState | null>(null);

  const [revenueBookQuery, setRevenueBookQuery] = useState<TaxRevenueBookQuery>({
    year: initialYear,
    quarter: initialQuarter,
    includeExcluded: false,
    page: 1,
    pageSize: 50,
  });

  const [eInvoiceQuery, setEInvoiceQuery] = useState<EInvoiceQuery>({
    year: initialYear,
    quarter: initialQuarter,
    page: 1,
    pageSize: 50,
  });

  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [excludingRow, setExcludingRow] = useState<TaxRevenueBookRowDto | null>(null);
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
    return Array.from(base).sort((a, b) => b - a);
  }, [selectedYear]);

  const handleYearChange = (nextYear: number) => {
    setSelectedYear(nextYear);
    setRevenueBookQuery((prev) => ({ ...prev, year: nextYear, page: 1 }));
    setEInvoiceQuery((prev) => ({ ...prev, year: nextYear, page: 1 }));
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
    try {
      await Promise.all([
        profileQuery.refetch(),
        summaryQuery.refetch(),
        activeTab === 'revenue-book' ? revenueBookQueryResult.refetch() : Promise.resolve(),
        activeTab === 'einvoices' ? eInvoicesQueryResult.refetch() : Promise.resolve(),
      ]);
      showToast('Đã cập nhật dữ liệu mới nhất.', 'info');
    } catch {
      showToast('Không thể làm mới dữ liệu lúc này.', 'error');
    }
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
      showToast(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái nộp.', 'error');
    }
  };

  const handleExportTaxExcel = async (year: number, quarter?: number) => {
    try {
      const blob = await householdTaxApi.exportTaxExcel(year, quarter);
      const suffix = quarter ? `-Q${quarter}` : '-Nam';
      downloadBlobFile(blob, `So-Thue-HKD-${year}${suffix}.xlsx`);
      showToast('Đã tải xuống tệp Excel tờ khai và sổ doanh thu.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể xuất tệp báo cáo thuế.', 'error');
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
      showToast(err instanceof Error ? err.message : 'Không thể khôi phục đơn hàng.', 'error');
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

  const handleDeleteDraft = async (id: string) => {
    try {
      await mutations.deleteDraft.mutateAsync(id);
      showToast('Đã xóa bản nháp hóa đơn điện tử.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể xóa hóa đơn.', 'error');
    }
  };

  const handleViewEInvoiceDetail = async (id: string) => {
    setDetailState({ open: true, isLoading: true, detail: null });
    try {
      const detail = await householdTaxApi.getEInvoiceDetail(id);
      setDetailState({ open: true, isLoading: false, detail });
    } catch (err) {
      setDetailState({ open: false, isLoading: false, detail: null });
      showToast(err instanceof Error ? err.message : 'Không thể tải chi tiết hóa đơn.', 'error');
    }
  };

  const buildEInvoiceExportRequest = () => ({
    year: eInvoiceQuery.year ?? null,
    quarter: eInvoiceQuery.quarter ?? null,
    fromDate: eInvoiceQuery.fromDate || null,
    toDate: eInvoiceQuery.toDate || null,
    branchId: eInvoiceQuery.branchId || null,
    submissionStatus: eInvoiceQuery.submissionStatus ?? null,
    nature: eInvoiceQuery.nature ?? null,
    keyword: eInvoiceQuery.keyword?.trim() || null,
  });

  const handleExportSePayJson = async () => {
    try {
      const bundle = await householdTaxApi.exportSePayJson(buildEInvoiceExportRequest());
      downloadJsonFile(bundle, `SePay-HoaDonDienTu-${eInvoiceQuery.year ?? selectedYear}.json`);
      showToast(`Đã xuất gói tệp JSON chuẩn SePay (${bundle.totalInvoices} hóa đơn).`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể xuất gói JSON.', 'error');
    }
  };

  const handleExportEInvoicesExcel = async () => {
    try {
      const blob = await householdTaxApi.exportEInvoicesExcel(buildEInvoiceExportRequest());
      downloadBlobFile(blob, `BangKe-HoaDonDienTu-${eInvoiceQuery.year ?? selectedYear}.xlsx`);
      showToast('Đã xuất bảng kê hóa đơn điện tử Excel.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể xuất bảng kê Excel.', 'error');
    }
  };

  const isRefreshing =
    profileQuery.isFetching ||
    summaryQuery.isFetching ||
    revenueBookQueryResult.isFetching ||
    eInvoicesQueryResult.isFetching;

  const profile = profileQuery.data;
  const summary = summaryQuery.data;

  return (
    <div className="tax-page">
      <div className="tax-content-container">
        <header className="tax-page-header">
          <div>
            <h1>Thuế Hộ Kinh Doanh &amp; Hóa Đơn Điện Tử</h1>
            <p>
              Tính toán tự động theo thời gian thực từ đơn hàng POS và sổ quỹ, hỗ trợ xuất tệp chuẩn cổng thuế và SePay.
            </p>
          </div>

          <div className="tax-header-controls">
            <select
              className="tax-select"
              aria-label="Chọn năm tính thuế"
              value={selectedYear}
              onChange={(e) => handleYearChange(Number(e.target.value))}
            >
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  Năm {y}
                </option>
              ))}
            </select>

            <button
              type="button"
              className="kv-btn kv-btn--secondary"
              onClick={() => setIsProfileModalOpen(true)}
            >
              <Settings2 size={15} />
              <span>Hồ sơ thuế</span>
            </button>

            <button
              type="button"
              className="kv-btn kv-btn--secondary tax-refresh-button"
              disabled={isRefreshing}
              onClick={() => void handleRefresh()}
            >
              <RefreshCw size={15} className={`tax-refresh-icon ${isRefreshing ? 'spinning' : ''}`} />
              <span>Làm mới</span>
            </button>
          </div>
        </header>

        {profile && !profile.isProfileComplete && (
          <div className="tax-warning-banner" role="alert">
            <AlertTriangle size={18} />
            <div className="tax-warning-content">
              <span>
                Hồ sơ khai thuế chưa đầy đủ ({profile.missingFields.join(', ')}). Vui lòng bổ sung để mẫu tờ khai và hóa đơn hiển thị chính xác.
              </span>
              {canManageTax && (
                <button
                  type="button"
                  className="tax-link-btn"
                  onClick={() => setIsProfileModalOpen(true)}
                >
                  Cập nhật ngay
                </button>
              )}
            </div>
          </div>
        )}

        <nav className="tax-tab-bar" aria-label="Phân hệ thuế và hóa đơn">
          <button
            type="button"
            className={`tax-tab-pill ${activeTab === 'declaration' ? 'active' : ''}`}
            onClick={() => handleTabChange('declaration')}
          >
            <FileSpreadsheet size={16} />
            <span>Tờ khai &amp; Tổng hợp thuế</span>
          </button>

          <button
            type="button"
            className={`tax-tab-pill ${activeTab === 'revenue-book' ? 'active' : ''}`}
            onClick={() => handleTabChange('revenue-book')}
          >
            <BookOpen size={16} />
            <span>Sổ doanh thu ({summary?.accountingBookCode ?? 'S2a-HKD'})</span>
          </button>

          <button
            type="button"
            className={`tax-tab-pill ${activeTab === 'einvoices' ? 'active' : ''}`}
            onClick={() => handleTabChange('einvoices')}
          >
            <FileText size={16} />
            <span>Hóa đơn điện tử</span>
          </button>
        </nav>

        {activeTab === 'declaration' && (
          <>
            {summary && (
              <ThresholdRuler
                currentYtdRevenue={summary.consolidatedAnnualRevenue}
                threshold={summary.exemptionThreshold}
                year={summary.year}
                householdGroup={summary.householdGroup}
              />
            )}
            <TaxDeclarationTab
              summary={summary}
              isLoading={summaryQuery.isLoading}
              canManageTax={canManageTax}
              onToggleFiling={handleToggleFiling}
              onExportExcel={handleExportTaxExcel}
            />
          </>
        )}

        {activeTab === 'revenue-book' && (
          <TaxRevenueBookTab
            bookCode={summary?.accountingBookCode ?? 'S2a-HKD'}
            query={revenueBookQuery}
            data={revenueBookQueryResult.data}
            isLoading={revenueBookQueryResult.isLoading}
            canManageTax={canManageTax}
            onQueryChange={(patch) => setRevenueBookQuery((prev) => ({ ...prev, ...patch }))}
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
            canManageTax={canManageTax}
            onQueryChange={(patch) => setEInvoiceQuery((prev) => ({ ...prev, ...patch }))}
            onViewDetail={(id) => void handleViewEInvoiceDetail(id)}
            onEditBuyer={(inv) => setBuyerModalState({ open: true, mode: 'edit', invoice: inv })}
            onCreateAdjustment={(inv) => setAdjustingInvoice(inv)}
            onMarkSubmitted={(inv) => setSubmittingInvoice(inv)}
            onDeleteDraft={handleDeleteDraft}
            onExportJson={handleExportSePayJson}
            onExportExcel={handleExportEInvoicesExcel}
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
        defaultSymbol={profile?.defaultInvoiceSymbol || '2C26MMT'}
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

      <AdminToast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
};
