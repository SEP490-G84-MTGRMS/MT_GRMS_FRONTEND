import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FC, MouseEvent } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Building2,
  RotateCcw,
  Search,
} from 'lucide-react';
import { AdminToast, type ToastState } from '../../admin/components';
import type { InvoiceDTO } from '../types/inventory.types';
import type { Product, ReceiptData } from '../types/pos.types';
import {
  posOrderApi,
  extractPosApiError,
  collectReturnRecords,
  isRetailInvoiceOrder,
  mapBackendOrderToInvoice,
  parseOrderDateToLocal,
  type ReturnRecord,
} from '../api/posOrderApi';
import { posShiftApi } from '../api/posShiftApi';
import { employeeApi } from '../../employee/api/employeeApi';
import { useAuthStore } from '../../../stores/useAuthStore';
import { PosReceiptModal } from '../components/PosReceiptModal';
import { PosSelectDropdown } from '../components/PosSelectDropdown';
import { ReturnExchangeModal, type ReturnExchangeSavedResult } from '../components/modals/ReturnExchangeModal';
import { CancelInvoiceModal } from '../components/modals/CancelInvoiceModal';
import { ReturnRecordDetailModal } from '../components/modals/ReturnRecordDetailModal';
import { InvoiceListTab } from '../components/orders/InvoiceListTab';
import '../pos.css';
import './invoice-management-list.css';

type OrderTimePreset = 'all' | 'today' | 'yesterday' | 'week' | 'month';
type PaymentMethodFilter = 'ALL' | 'VIETQR' | 'CASH' | 'DEBT' | 'CREDIT' | 'MIXED';
type InvoiceStatusFilter = 'ALL' | 'COMPLETED' | 'CANCELLED' | 'RETURNED' | 'PENDING_PAYMENT';

/** Kiểm tra thời gian đơn hàng có nằm trong bộ lọc thời gian chọn hay không. */
const matchesTimePreset = (rawDate: string | undefined, preset: OrderTimePreset): boolean => {
  if (preset === 'all') return true;
  const d = parseOrderDateToLocal(rawDate);
  if (!d) return false;
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  if (preset === 'today') return d >= startOfToday && d <= endOfToday;
  if (preset === 'yesterday') {
    const startYesterday = new Date(startOfToday);
    startYesterday.setDate(startYesterday.getDate() - 1);
    return d >= startYesterday && d <= new Date(startOfToday.getTime() - 1);
  }
  if (preset === 'week') {
    const diffToMonday = now.getDay() === 0 ? 6 : now.getDay() - 1;
    const startOfWeek = new Date(startOfToday);
    startOfWeek.setDate(startOfWeek.getDate() - diffToMonday);
    return d >= startOfWeek && d <= endOfToday;
  }
  if (preset === 'month') {
    return d >= new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0) && d <= endOfToday;
  }
  return true;
};

interface BranchOption {
  id: string;
  name: string;
  address?: string;
  phone?: string;
}

const TIME_PRESET_OPTIONS: Array<{ value: OrderTimePreset; label: string }> = [
  { value: 'all', label: 'Tất cả thời gian' },
  { value: 'today', label: 'Hôm nay' },
  { value: 'yesterday', label: 'Hôm qua' },
  { value: 'week', label: 'Tuần này' },
  { value: 'month', label: 'Tháng này' },
];

const PAYMENT_FILTER_OPTIONS: Array<{ value: PaymentMethodFilter; label: string }> = [
  { value: 'ALL', label: 'Tất cả phương thức' },
  { value: 'VIETQR', label: 'Chuyển khoản VietQR' },
  { value: 'CASH', label: 'Tiền mặt' },
  { value: 'DEBT', label: 'Đơn bán nợ' },
  { value: 'MIXED', label: 'Thanh toán kết hợp' },
];

const INVOICE_STATUS_OPTIONS: Array<{ value: InvoiceStatusFilter; label: string }> = [
  { value: 'ALL', label: 'Tất cả trạng thái' },
  { value: 'COMPLETED', label: 'Hoàn thành' },
  { value: 'PENDING_PAYMENT', label: 'Chờ chuyển khoản' },
  { value: 'CANCELLED', label: 'Đã hủy' },
  { value: 'RETURNED', label: 'Đã đổi/trả' },
];

const isBranchMatching = (filterId: string, itemBranchId?: string): boolean =>
  filterId === 'ALL' || Boolean(itemBranchId && itemBranchId === filterId);

/** Quản lý hóa đơn. */
export const InvoiceManagementPage: FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const urlSearch =
    searchParams.get('search') || searchParams.get('keyword') || searchParams.get('orderId') || '';
  const showPendingPayments = searchParams.get('status') === 'PENDING_PAYMENT';
  const pendingBranchId = searchParams.get('branchId');

  const salesPath = location.pathname.startsWith('/employee') ? '/employee/pos' : '/pos';

  const { user } = useAuthStore();
  const currentTenantId = user?.tenantId;
  const isStoreOwner = user?.role === 'STORE_OWNER' || user?.role === 'ADMIN';

  // Tab & bộ lọc
  const [draftSearchQuery, setDraftSearchQuery] = useState('');
  const [draftCustomerQuery, setDraftCustomerQuery] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [customerQuery, setCustomerQuery] = useState('');
  const [timePreset, setTimePreset] = useState<OrderTimePreset>('all');
  const [paymentMethodFilter, setPaymentMethodFilter] = useState<PaymentMethodFilter>('ALL');
  const [statusFilter, setStatusFilter] = useState<InvoiceStatusFilter>(
    showPendingPayments ? 'PENDING_PAYMENT' : 'ALL'
  );

  // Dữ liệu chi nhánh & ca làm việc
  const [dbBranches, setDbBranches] = useState<BranchOption[]>([]);
  const assignedBranch: BranchOption = useMemo(() => {
    const id = user?.branchId || '';
    return dbBranches.find((b) => b.id === id) || { id, name: 'Chi nhánh được phân công' };
  }, [user?.branchId, dbBranches]);
  const [branchFilter, setBranchFilter] = useState<string>(
    () => pendingBranchId || (isStoreOwner ? 'ALL' : assignedBranch.id)
  );
  const [activeShiftCash, setActiveShiftCash] = useState<number | undefined>(undefined);

  // Dữ liệu đơn hàng & danh mục phục vụ modal
  const [invoices, setInvoices] = useState<InvoiceDTO[]>([]);
  const [returnRecordsByOrder, setReturnRecordsByOrder] = useState<Record<string, ReturnRecord[]>>(
    {}
  );
  const [isLoadingOrders, setIsLoadingOrders] = useState(false);
  const [ordersLoadError, setOrdersLoadError] = useState<string | null>(null);
  const ordersRequestIdRef = useRef(0);

  const [exchangeBranchProducts, setExchangeBranchProducts] = useState<Product[]>([]);

  // Trạng thái các modal & dialog
  const [printingInvoice, setPrintingInvoice] = useState<InvoiceDTO | null>(null);
  const [cancelModalInvoice, setCancelModalInvoice] = useState<InvoiceDTO | null>(null);
  const [returnExchangeModalInvoice, setReturnExchangeModalInvoice] = useState<InvoiceDTO | null>(
    null
  );
  const [detailReturnRecord, setDetailReturnRecord] = useState<ReturnRecord | null>(null);

  // Thông báo Toast
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string, type: ToastState['type'] = 'success') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ id: String(Date.now()), message: msg, type });
    toastTimerRef.current = setTimeout(() => setToast(null), 3500);
  }, []);

  useEffect(
    () => () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    },
    []
  );

  // Nạp danh sách chi nhánh theo tenant
  useEffect(() => {
    let isMounted = true;
    setDbBranches([]);
    employeeApi
      .getBranches()
      .then((list) => {
        if (isMounted && list && list.length > 0) {
          setDbBranches(list);
        }
      })
      .catch(() => {});
    return () => {
      isMounted = false;
    };
  }, [currentTenantId]);

  // Đồng bộ bộ lọc chi nhánh theo quyền tài khoản
  useEffect(() => {
    if (isStoreOwner) {
      setBranchFilter(pendingBranchId || 'ALL');
    } else {
      setBranchFilter(assignedBranch.id);
    }
  }, [isStoreOwner, assignedBranch.id, pendingBranchId]);

  const refreshActiveShift = useCallback(() => {
    const targetBranchId = branchFilter !== 'ALL' ? branchFilter : assignedBranch.id;
    setActiveShiftCash(undefined);
    if (!targetBranchId || targetBranchId === 'ALL') return;
    posShiftApi
      .getCurrentShift(targetBranchId)
      .then((s) => {
        setActiveShiftCash(s?.expectedCash);
      })
      .catch(() => {});
  }, [branchFilter, assignedBranch.id]);

  useEffect(() => {
    refreshActiveShift();
  }, [refreshActiveShift]);

  const loadOrders = useCallback(async () => {
    const requestId = ++ordersRequestIdRef.current;
    setIsLoadingOrders(true);
    setOrdersLoadError(null);
    try {
      const res = await posOrderApi.getOrders(
        showPendingPayments
          ? { status: 'PendingPayment', branchId: pendingBranchId || undefined, pageSize: 100 }
          : { pageSize: 500 }
      );
      if (requestId !== ordersRequestIdRef.current) return;
      const items = res?.items ?? [];
      setReturnRecordsByOrder(collectReturnRecords(items));
      setInvoices(items.filter(isRetailInvoiceOrder).map(mapBackendOrderToInvoice));
    } catch (err: unknown) {
      if (requestId !== ordersRequestIdRef.current) return;
      console.warn('Fetch orders error:', err);
      setOrdersLoadError(extractPosApiError(err, 'Không thể tải danh sách đơn hàng.'));
    } finally {
      if (requestId === ordersRequestIdRef.current) {
        setIsLoadingOrders(false);
      }
    }
  }, [showPendingPayments, pendingBranchId]);

  useEffect(() => {
    setInvoices([]);
    setReturnRecordsByOrder({});
    void loadOrders();
  }, [loadOrders, currentTenantId]);

  // Nạp danh mục sản phẩm đúng chi nhánh của đơn gốc khi mở modal Đổi/Trả
  useEffect(() => {
    let mounted = true;
    if (returnExchangeModalInvoice?.branchId) {
      posOrderApi
        .getAllProducts(returnExchangeModalInvoice.branchId)
        .then((prods) => {
          if (mounted) setExchangeBranchProducts(prods || []);
        })
        .catch(() => {
          if (mounted) setExchangeBranchProducts([]);
        });
    } else {
      setExchangeBranchProducts([]);
    }
    return () => {
      mounted = false;
    };
  }, [returnExchangeModalInvoice?.branchId]);

  // Đồng bộ tab & từ khóa tìm kiếm từ URL query params
  useEffect(() => {
    if (urlSearch) {
      setDraftSearchQuery(urlSearch);
      setSearchQuery(urlSearch);
      setStatusFilter('ALL');
      setPaymentMethodFilter('ALL');
    }
  }, [urlSearch]);

  const availableBranches = useMemo<BranchOption[]>(() => {
    if (!isStoreOwner) return [assignedBranch];
    const list: BranchOption[] = [];
    const seen = new Set<string>();
    for (const branch of dbBranches) {
      if (!branch.id || seen.has(branch.id)) continue;
      seen.add(branch.id);
      list.push(branch);
    }
    return [{ id: 'ALL', name: 'Tất cả chi nhánh (Toàn chuỗi)' }, ...list];
  }, [isStoreOwner, assignedBranch, dbBranches]);

  const returnCashFundSource: 'SHIFT' | 'SAFE' = useMemo(() => {
    if (!isStoreOwner) return 'SHIFT';
    const branchId = returnExchangeModalInvoice?.branchId;
    if (!branchId) return 'SAFE';
    return sessionStorage.getItem(`mtgrms_owner_shift_mode_${branchId}`) === 'attach'
      ? 'SHIFT'
      : 'SAFE';
  }, [isStoreOwner, returnExchangeModalInvoice?.branchId]);

  // Lọc danh sách hóa đơn
  const filteredInvoices = useMemo(() => {
    return invoices.filter((inv) => {
      const isSearching =
        isStoreOwner && (searchQuery.trim().length > 0 || customerQuery.trim().length > 0);
      const matchBranch = !isStoreOwner
        ? isBranchMatching(branchFilter, inv.branchId)
        : isSearching || branchFilter === 'ALL' || isBranchMatching(branchFilter, inv.branchId);

      const codeQ = searchQuery.trim().toLowerCase();
      const matchCode = !codeQ || inv.invoiceId.toLowerCase().includes(codeQ);

      const custQ = customerQuery.trim().toLowerCase();
      const custPhoneQ = custQ.replace(/\D/g, '');
      const matchCustomer =
        !custQ ||
        inv.customerName.toLowerCase().includes(custQ) ||
        Boolean(
          custPhoneQ.length > 0 &&
            inv.customerPhone &&
            inv.customerPhone.replace(/\D/g, '').includes(custPhoneQ)
        );

      const matchMethod =
        paymentMethodFilter === 'ALL' ||
        (paymentMethodFilter === 'DEBT'
          ? inv.paymentMethod === 'DEBT' ||
            inv.paymentMethod === 'CREDIT' ||
            (inv.debtAmount || 0) > 0
          : paymentMethodFilter === 'VIETQR'
            ? inv.paymentMethod === 'VIETQR' || inv.paymentMethod === 'BANK'
            : inv.paymentMethod === paymentMethodFilter);

      const matchTime = matchesTimePreset(inv.createdAtIso, timePreset);
      const hasReturn = (returnRecordsByOrder[inv.invoiceId]?.length ?? 0) > 0;
      const matchStatus =
        statusFilter === 'ALL' ||
        (statusFilter === 'RETURNED'
          ? inv.status !== 'CANCELLED' && hasReturn
          : statusFilter === 'COMPLETED'
            ? inv.status === 'COMPLETED' && !hasReturn
            : inv.status === statusFilter);

      return matchBranch && matchCode && matchCustomer && matchMethod && matchStatus && matchTime;
    });
  }, [
    invoices,
    searchQuery,
    customerQuery,
    paymentMethodFilter,
    statusFilter,
    timePreset,
    branchFilter,
    isStoreOwner,
    returnRecordsByOrder,
  ]);

  const printReceiptData: ReceiptData | null = useMemo(() => {
    if (!printingInvoice) return null;
    return {
      orderId: printingInvoice.orderUuid,
      storeName: printingInvoice.branchName || assignedBranch.name || 'SIÊU THỊ THỰC PHẨM',
      storeAddress: assignedBranch.address || 'Hà Nội',
      storePhone: assignedBranch.phone || '024 3822 9988',
      hotline: assignedBranch.phone || '024 3822 9988',
      orderCode: printingInvoice.invoiceId,
      createdAt: printingInvoice.createdAt,
      cashierName: printingInvoice.cashierName,
      posMachine: 'Quầy #01',
      branchName: printingInvoice.branchName || assignedBranch.name || '',
      customer: printingInvoice.customerName
        ? {
            name: printingInvoice.customerName,
            phone: printingInvoice.customerPhone || '',
            address: '',
            loyaltyPoints: 0,
          }
        : null,
      items: printingInvoice.items.map((it, idx) => ({
        stt: idx + 1,
        name: it.productName,
        quantity: it.quantity,
        unitPrice: it.isGift ? 0 : Math.round(it.unitPrice),
        totalPrice: it.isGift ? 0 : Math.round(it.totalAmount),
        totalAmount: it.isGift ? 0 : Math.round(it.totalAmount),
        isGift: Boolean(it.isGift),
      })),
      totalItemAmount: Math.round(printingInvoice.totalMerchandiseAmount),
      itemDiscountAmount: 0,
      orderDiscountAmount:
        printingInvoice.promotionDiscountAmount && printingInvoice.promotionDiscountAmount > 0
          ? Math.round(printingInvoice.promotionDiscountAmount)
          : Math.max(
              0,
              Math.round(
                printingInvoice.totalDiscount -
                  (printingInvoice.voucherDiscountAmount || 0) -
                  (printingInvoice.pointsDiscountAmount || 0)
              )
            ),
      voucherDiscountAmount: printingInvoice.voucherDiscountAmount || undefined,
      appliedVoucherCode: printingInvoice.appliedVoucherCode || undefined,
      appliedPromotionSummary: printingInvoice.appliedPromotionSummary || undefined,
      pointsDiscountAmount: printingInvoice.pointsDiscountAmount || 0,
      pointsRedeemed: printingInvoice.pointsRedeemed || undefined,
      vatAmount: 0,
      finalAmount: printingInvoice.finalPaidAmount + (printingInvoice.debtAmount || 0),
      finalAmountInWords: '',
      paymentMethodText: printingInvoice.paymentMethodLabel || 'Tiền mặt',
      paymentSplits:
        printingInvoice.paymentSplits && printingInvoice.paymentSplits.length > 0
          ? printingInvoice.paymentSplits.map((s) => ({
              method:
                s.method === 'VIETQR'
                  ? 'BANK'
                  : s.method === 'DEBT'
                    ? 'CREDIT'
                    : (s.method as 'CASH' | 'BANK' | 'CREDIT'),
              amount: s.amount,
            }))
          : undefined,
      cashTendered: printingInvoice.finalPaidAmount,
      debtAmount: printingInvoice.debtAmount || undefined,
      earnedPoints: 0,
    };
  }, [printingInvoice, assignedBranch]);

  // Áp dụng tìm kiếm từ ô nhập
  const handleApplySearch = () => {
    setSearchQuery(draftSearchQuery);
    setCustomerQuery(draftCustomerQuery);
  };

  // Đặt lại toàn bộ bộ lọc về mặc định
  const handleResetFilters = () => {
    setDraftSearchQuery('');
    setDraftCustomerQuery('');
    setSearchQuery('');
    setCustomerQuery('');
    setTimePreset('all');
    setPaymentMethodFilter('ALL');
    setStatusFilter('ALL');
    if (isStoreOwner) setBranchFilter('ALL');
  };

  // Mở modal in bill K80
  const handleOpenPrintModal = (invoice: InvoiceDTO, e?: MouseEvent) => {
    e?.stopPropagation();
    setPrintingInvoice(invoice);
  };

  // Cập nhật UI sau khi modal hủy hóa đơn gọi API thành công
  const handleInvoiceCancelled = (result: {
    invoiceId: string;
    resolvedNote: string;
    reason: string;
  }) => {
    setInvoices((prev) =>
      prev.map((i) =>
        i.invoiceId === result.invoiceId
          ? { ...i, status: 'CANCELLED', statusLabel: 'Đã hủy', note: result.resolvedNote }
          : i
      )
    );
    showToast(`Đã hủy thành công hóa đơn ${result.invoiceId} (${result.reason})!`, 'success');
    window.dispatchEvent(new Event('mtgrms:customer-debt-changed'));
  };

  const handleReturnExchangeSaved = (result: ReturnExchangeSavedResult) => {
    showToast(
      `Đã ghi nhận đổi/trả cho hóa đơn ${result.invoiceId}. Mã phiếu đổi/trả: ${result.returnOrderCode || 'Đã ghi nhận'}`
    );
    void loadOrders();
    refreshActiveShift();
  };

  /** Ghi nhận đã thối lại tiền mặt cho phần khách chuyển khoản dư (VietQR) từ màn Hóa đơn. */
  const handleRefundOverpayment = async (invoice: InvoiceDTO) => {
    const orderId = invoice.orderUuid;
    const overpaid = Math.round(invoice.overpaidAmount ?? 0);
    if (!orderId || overpaid <= 0) return;

    try {
      await posOrderApi.refundOverpayment(orderId);
      setInvoices((prev) =>
        prev.map((item) =>
          item.orderUuid === orderId ? { ...item, overpaidRefunded: true } : item
        )
      );
      showToast(
        `Đã ghi nhận thối ${overpaid.toLocaleString('vi-VN')} đ tiền mặt cho hóa đơn ${invoice.invoiceId}!`,
        'success'
      );
      refreshActiveShift();
    } catch (err) {
      showToast(extractPosApiError(err, 'Không thể ghi nhận thối tiền thừa cho hóa đơn này.'), 'error');
    }
  };

  const invoiceFilterKey = `${branchFilter}|${searchQuery}|${customerQuery}|${timePreset}|${paymentMethodFilter}|${statusFilter}`;
  return (
    <div className="invoice-management pos-shift-page-root flex flex-col h-full w-full min-h-0 overflow-hidden">
      {/* 1. HEADER THỐNG NHẤT */}
      <header className="pos-shift-unified-header">
        <div className="unified-header-left">
          <button
            type="button"
            className="pos-back-to-sales-btn"
            onClick={() => navigate(salesPath)}
            title="Quay lại quầy bán hàng POS"
          >
            <ArrowLeft size={15} />
            <span>Bán Hàng</span>
          </button>

          <div className="unified-header-divider" />

          <div className="unified-header-title-box">
            <h1 className="unified-header-title">Quản lý hóa đơn</h1>
          </div>
        </div>

        <div className="unified-header-right inv-header-right">
          {isStoreOwner ? (
            <PosSelectDropdown
              value={branchFilter}
              options={availableBranches.map((b) => ({ value: b.id, label: b.name }))}
              onChange={(val) => setBranchFilter(val)}
              variant="box"
              icon={<Building2 size={14} />}
              title="Chọn chi nhánh"
              ariaLabel="Chọn chi nhánh"
              minWidth={220}
              width={230}
            />
          ) : (
            <div
              className="inv-cashier-branch-badge"
              title="Chi nhánh được giao ca làm việc của bạn"
            >
              <Building2 size={14} />
              <span>{assignedBranch.name}</span>
            </div>
          )}
        </div>
      </header>

      {/* TOAST THÔNG BÁO */}
      {toast && (
        <AdminToast
          toast={toast}
          onClose={() => {
            if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
            setToast(null);
          }}
        />
      )}

      {/* 2. NỘI DUNG CHÍNH */}
      <main className="pos-shift-body-container flex-1 min-h-0 overflow-y-auto">
        <div className="shift-content-layout">
          {/* BỘ LỌC TÌM KIẾM */}
          <div className="inv-filter-bar">
            <div className="inv-search-field inv-search-field--code">
              <Search size={14} className="inv-search-icon" />
              <input
                type="text"
                className="inv-filter-input"
                placeholder="Mã hóa đơn..."
                value={draftSearchQuery}
                onChange={(e) => setDraftSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleApplySearch();
                }}
              />
            </div>

            <div className="inv-search-field inv-search-field--customer">
              <Search size={14} className="inv-search-icon" />
              <input
                type="text"
                className="inv-filter-input"
                placeholder="Tên hoặc SĐT khách hàng..."
                value={draftCustomerQuery}
                onChange={(e) => setDraftCustomerQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleApplySearch();
                }}
              />
            </div>

            <div className="inv-filter-divider" />

            <div className="inv-filter-dropdowns">
              <PosSelectDropdown
                value={timePreset}
                options={TIME_PRESET_OPTIONS}
                onChange={(val) => setTimePreset(val as OrderTimePreset)}
                variant="box"
                active={timePreset !== 'all'}
                width={148}
                minWidth={155}
              />

              <PosSelectDropdown
                value={paymentMethodFilter}
                options={PAYMENT_FILTER_OPTIONS}
                onChange={(val) => setPaymentMethodFilter(val as PaymentMethodFilter)}
                variant="box"
                active={paymentMethodFilter !== 'ALL'}
                width={168}
                minWidth={178}
              />

              <PosSelectDropdown
                value={statusFilter}
                options={INVOICE_STATUS_OPTIONS}
                onChange={(val) => setStatusFilter(val as InvoiceStatusFilter)}
                variant="box"
                active={statusFilter !== 'ALL'}
                width={152}
                minWidth={162}
              />
            </div>

            <div className="inv-filter-actions">
              <button type="button" className="inv-btn-primary" onClick={handleApplySearch}>
                <Search size={14} />
                <span>Tìm kiếm</span>
              </button>
              <button type="button" className="inv-btn-ghost" onClick={handleResetFilters}>
                <RotateCcw size={13} />
                <span>Đặt lại</span>
              </button>
            </div>
          </div>

          {/* BẢNG DỮ LIỆU THEO TAB */}
          <InvoiceListTab
            invoices={filteredInvoices}
            returnRecordsByOrder={returnRecordsByOrder}
            isLoading={isLoadingOrders}
            loadError={ordersLoadError}
            isStoreOwner={isStoreOwner}
            filterKey={invoiceFilterKey}
            onPrintInvoice={handleOpenPrintModal}
            onOpenReturnExchange={(inv) => setReturnExchangeModalInvoice(inv)}
            onOpenCancelInvoice={(inv) => setCancelModalInvoice(inv)}
            onOpenReturnDetail={(rec) => setDetailReturnRecord(rec)}
            onRefundOverpayment={handleRefundOverpayment}
          />
        </div>
      </main>

      {/* MODAL IN HÓA ĐƠN NHIỆT POS-58 */}
      <PosReceiptModal
        isOpen={Boolean(printingInvoice)}
        receiptData={printReceiptData}
        onClose={() => setPrintingInvoice(null)}
      />

      {/* MODAL HỦY HÓA ĐƠN / ĐƠN CHỜ CHUYỂN KHOẢN */}
      <CancelInvoiceModal
        invoice={cancelModalInvoice}
        isStoreOwner={isStoreOwner}
        userRole={user?.role}
        onClose={() => setCancelModalInvoice(null)}
        onCancelled={handleInvoiceCancelled}
        onError={(msg, type = 'error') => showToast(msg, type)}
      />

      {/* MODAL CHI TIẾT PHIẾU ĐỔI / TRẢ */}
      <ReturnRecordDetailModal
        record={detailReturnRecord}
        onClose={() => setDetailReturnRecord(null)}
        onExchangeAgain={(record) => {
          setDetailReturnRecord(null);
          setReturnExchangeModalInvoice(mapBackendOrderToInvoice(record.rawOrder));
        }}
      />

      {/* MODAL ĐỔI / TRẢ HÀNG */}
      <ReturnExchangeModal
        isOpen={Boolean(returnExchangeModalInvoice)}
        invoice={returnExchangeModalInvoice}
        availableProducts={exchangeBranchProducts}
        currentDrawerCash={returnCashFundSource === 'SHIFT' ? activeShiftCash : undefined}
        isStoreOwner={isStoreOwner}
        cashFundSource={returnCashFundSource}
        refundSourceLabel={
          returnCashFundSource === 'SHIFT'
            ? 'Két quầy của ca đang tham gia'
            : 'Két sắt của chi nhánh hóa đơn'
        }
        onClose={() => setReturnExchangeModalInvoice(null)}
        onSaved={handleReturnExchangeSaved}
      />

    </div>
  );
};
