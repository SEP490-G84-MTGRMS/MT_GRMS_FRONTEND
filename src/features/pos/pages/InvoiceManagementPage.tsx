import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FC, MouseEvent } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Building2, RotateCcw, Search } from 'lucide-react';
import { AdminToast, type ToastState } from '../../admin/components';
import type { InvoiceDTO } from '../types/inventory.types';
import type { Product, ReceiptData } from '../types/pos.types';
import {
  collectReturnRecords,
  extractPosApiError,
  isRetailInvoiceOrder,
  mapBackendOrderToInvoice,
  parseOrderDateToLocal,
  posOrderApi,
  type ReturnRecord,
} from '../api/posOrderApi';
import { posShiftApi } from '../api/posShiftApi';
import { employeeApi } from '../../employee/api/employeeApi';
import { customerApi } from '../../customer-crm/api/customerApi';
import { DebtCollectionModal, type DebtSepaySettledEvent } from '../../customer-crm/components/DebtCollectionModal';
import type { CollectDebtInput, CustomerDto } from '../../customer-crm/types/customer.types';
import { useIdempotentAction } from '../../../hooks/useIdempotentAction';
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

const isCanceledRequestError = (err: unknown): boolean => {
  const e = err as { name?: string; code?: string } | null;
  return e?.name === 'CanceledError' || e?.name === 'AbortError' || e?.code === 'ERR_CANCELED';
};

/** Kiểm tra thời gian hóa đơn có nằm trong bộ lọc thời gian chọn hay không. */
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
    const startOfWeek = new Date(startOfToday);
    startOfWeek.setDate(startOfWeek.getDate() - (now.getDay() === 0 ? 6 : now.getDay() - 1));
    return d >= startOfWeek && d <= endOfToday;
  }
  if (preset === 'month') return d >= new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0) && d <= endOfToday;
  return true;
};

const isBranchMatching = (filterId: string, itemBranchId?: string): boolean =>
  filterId === 'ALL' || Boolean(itemBranchId && itemBranchId === filterId);

/** Tạo dữ liệu in hóa đơn nhiệt POS-58 từ InvoiceDTO (đồng bộ header cửa hàng với màn /pos). */
const buildInvoiceReceiptData = (
  invoice: InvoiceDTO,
  branch: BranchOption,
  tenantName?: string,
  tenantHotline?: string
): ReceiptData => {
  const isPartialCredit =
    Boolean(invoice.debtAmount && invoice.debtAmount > 0) &&
    invoice.finalPaidAmount > 0 &&
    !(invoice.paymentSplits && invoice.paymentSplits.length > 0);
  const resolvedBranchName = invoice.branchName && invoice.branchName !== '—' ? invoice.branchName : branch.name || '';
  const itemDiscountAmount = Math.round(
    invoice.items.reduce((sum, it) => sum + (it.isGift ? 0 : Math.max(0, Number(it.discountAmount || 0))), 0)
  );
  const resolvedCashTendered =
    invoice.cashTendered && invoice.cashTendered > 0 ? invoice.cashTendered : invoice.finalPaidAmount;
  const orderDiscountAmount =
    invoice.promotionDiscountAmount && invoice.promotionDiscountAmount > 0
      ? Math.round(invoice.promotionDiscountAmount)
      : Math.max(
          0,
          Math.round(
            invoice.totalDiscount -
              itemDiscountAmount -
              (invoice.voucherDiscountAmount || 0) -
              (invoice.pointsDiscountAmount || 0)
          )
        );
  return {
    storeName: tenantName || resolvedBranchName || 'SIÊU THỊ THỰC PHẨM',
    storeAddress: branch.address || '',
    storePhone: branch.phone || tenantHotline || '',
    hotline: tenantHotline || branch.phone || '',
    orderCode: invoice.invoiceId,
    createdAt: invoice.createdAt,
    cashierName: invoice.cashierName,
    branchName: resolvedBranchName,
    customer: invoice.customerName
      ? {
          name: invoice.customerName,
          phone: invoice.customerPhone || '',
          address: invoice.customerAddress || '',
          loyaltyPoints: invoice.customerLoyaltyPoints ?? 0,
        }
      : null,
    items: invoice.items.map((it) => ({
      name: it.productName,
      quantity: it.quantity,
      unitPrice: it.isGift ? 0 : Math.round(it.unitPrice),
      totalAmount: it.isGift ? 0 : Math.round(it.totalAmount),
      isGift: Boolean(it.isGift),
    })),
    totalItemAmount: Math.round(invoice.totalMerchandiseAmount),
    itemDiscountAmount,
    orderDiscountAmount,
    voucherDiscountAmount: invoice.voucherDiscountAmount || undefined,
    appliedVoucherCode: invoice.appliedVoucherCode || undefined,
    appliedPromotionSummary: invoice.appliedPromotionSummary || undefined,
    pointsDiscountAmount: invoice.pointsDiscountAmount || 0,
    pointsRedeemed: invoice.pointsRedeemed || undefined,
    finalAmount: invoice.finalPaidAmount + (invoice.debtAmount || 0),
    paymentMethodText: isPartialCredit ? 'Ghi nợ · Trả trước một phần' : invoice.paymentMethodLabel || 'Tiền mặt',
    paymentSplits:
      invoice.paymentSplits && invoice.paymentSplits.length > 0
        ? invoice.paymentSplits.map((s) => ({
            method: s.method === 'VIETQR' || s.method === 'BANK' ? 'BANK' : s.method === 'DEBT' || s.method === 'CREDIT' ? 'CREDIT' : 'CASH',
            amount: s.amount,
          }))
        : undefined,
    cashTendered: resolvedCashTendered,
    debtAmount: invoice.debtAmount || undefined,
  };
};

/** Màn hình Quản lý hóa đơn bán hàng, xem chi tiết, in lại hóa đơn, hủy đơn chờ và đổi/trả hàng. */
export const InvoiceManagementPage: FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const urlSearch = searchParams.get('search') || searchParams.get('keyword') || searchParams.get('orderId') || '';
  const showPendingPayments = searchParams.get('status') === 'PENDING_PAYMENT';
  const pendingBranchId = searchParams.get('branchId');
  const salesPath = location.pathname.startsWith('/employee') ? '/employee/pos' : '/pos';

  const { user } = useAuthStore();
  const currentTenantId = user?.tenantId;
  const isStoreOwner = user?.role === 'STORE_OWNER' || user?.role === 'ADMIN';

  // Bộ lọc & dữ liệu
  const [draftSearchQuery, setDraftSearchQuery] = useState('');
  const [draftCustomerQuery, setDraftCustomerQuery] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [customerQuery, setCustomerQuery] = useState('');
  const [timePreset, setTimePreset] = useState<OrderTimePreset>('all');
  const [paymentMethodFilter, setPaymentMethodFilter] = useState<PaymentMethodFilter>('ALL');
  const [statusFilter, setStatusFilter] = useState<InvoiceStatusFilter>(showPendingPayments ? 'PENDING_PAYMENT' : 'ALL');

  const [dbBranches, setDbBranches] = useState<BranchOption[]>([]);
  const assignedBranch: BranchOption = useMemo(() => {
    const id = user?.branchId || '';
    return dbBranches.find((b) => b.id === id) || { id, name: 'Chi nhánh được phân công' };
  }, [user?.branchId, dbBranches]);
  const [branchFilter, setBranchFilter] = useState<string>(() => pendingBranchId || (isStoreOwner ? 'ALL' : assignedBranch.id));
  const [activeShiftCash, setActiveShiftCash] = useState<number | undefined>(undefined);
  const shiftRequestIdRef = useRef(0);

  const [invoices, setInvoices] = useState<InvoiceDTO[]>([]);
  const [returnRecordsByOrder, setReturnRecordsByOrder] = useState<Record<string, ReturnRecord[]>>({});
  const [isLoadingOrders, setIsLoadingOrders] = useState(false);
  const [ordersLoadError, setOrdersLoadError] = useState<string | null>(null);
  const ordersRequestIdRef = useRef(0);
  const ordersAbortRef = useRef<AbortController | null>(null);

  const [exchangeBranchProducts, setExchangeBranchProducts] = useState<Product[]>([]);
  const [refundingOrderId, setRefundingOrderId] = useState<string | null>(null);
  const [printingInvoice, setPrintingInvoice] = useState<InvoiceDTO | null>(null);
  const [cancelModalInvoice, setCancelModalInvoice] = useState<InvoiceDTO | null>(null);
  const [returnExchangeModalInvoice, setReturnExchangeModalInvoice] = useState<InvoiceDTO | null>(null);
  const [detailReturnRecord, setDetailReturnRecord] = useState<ReturnRecord | null>(null);
  const [collectingDebtCustomer, setCollectingDebtCustomer] = useState<CustomerDto | null>(null);
  const [loadingDebtOrderId, setLoadingDebtOrderId] = useState<string | null>(null);
  const [isCollectingDebt, setIsCollectingDebt] = useState(false);
  const { getOrRotateKey, resetKey } = useIdempotentAction();
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string, type: ToastState['type'] = 'success') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ id: String(Date.now()), message: msg, type });
    toastTimerRef.current = setTimeout(() => setToast(null), 3500);
  }, []);

  useEffect(() => () => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    ordersAbortRef.current?.abort();
    ordersRequestIdRef.current += 1;
    shiftRequestIdRef.current += 1;
  }, []);

  // Nạp danh sách chi nhánh theo tenant
  useEffect(() => {
    let mounted = true;
    setDbBranches([]);
    employeeApi.getBranches().then((list) => { if (mounted && list?.length) setDbBranches(list); }).catch(() => {});
    return () => { mounted = false; };
  }, [currentTenantId]);

  useEffect(() => {
    setBranchFilter(isStoreOwner ? pendingBranchId || 'ALL' : assignedBranch.id);
  }, [isStoreOwner, assignedBranch.id, pendingBranchId]);

  useEffect(() => {
    if (showPendingPayments) setStatusFilter('PENDING_PAYMENT');
  }, [showPendingPayments]);

  useEffect(() => {
    if (!urlSearch) return;
    setDraftSearchQuery(urlSearch);
    setSearchQuery(urlSearch);
    setStatusFilter('ALL');
    setPaymentMethodFilter('ALL');
  }, [urlSearch]);

  // Nạp số dư tiền mặt két ca theo chi nhánh đang mở đổi/trả hoặc đang lọc
  const activeShiftTargetBranchId = returnExchangeModalInvoice?.branchId || (branchFilter !== 'ALL' ? branchFilter : assignedBranch.id);
  const refreshActiveShift = useCallback(() => {
    const requestId = ++shiftRequestIdRef.current;
    setActiveShiftCash(undefined);
    if (!activeShiftTargetBranchId || activeShiftTargetBranchId === 'ALL') return;
    posShiftApi
      .getCurrentShift(activeShiftTargetBranchId)
      .then((shift) => { if (requestId === shiftRequestIdRef.current) setActiveShiftCash(shift?.expectedCash); })
      .catch(() => { if (requestId === shiftRequestIdRef.current) setActiveShiftCash(undefined); });
  }, [activeShiftTargetBranchId]);

  useEffect(() => { refreshActiveShift(); }, [refreshActiveShift]);

  /** Tải danh sách hóa đơn và gom nhóm lịch sử phiếu đổi/trả (hủy request cũ bằng AbortController). */
  const loadOrders = useCallback(async () => {
    ordersAbortRef.current?.abort();
    const controller = new AbortController();
    ordersAbortRef.current = controller;

    const requestId = ++ordersRequestIdRef.current;
    setIsLoadingOrders(true);
    setOrdersLoadError(null);
    try {
      const query = showPendingPayments
        ? { status: 'PendingPayment', branchId: pendingBranchId || undefined, pageSize: 100 }
        : { pageSize: 500 };
      const res = await posOrderApi.getOrders(query, controller.signal);
      if (requestId !== ordersRequestIdRef.current) return;
      const items = res?.items ?? [];
      setReturnRecordsByOrder(collectReturnRecords(items));
      setInvoices(items.filter(isRetailInvoiceOrder).map(mapBackendOrderToInvoice));
    } catch (err: unknown) {
      if (requestId !== ordersRequestIdRef.current || isCanceledRequestError(err)) return;
      setOrdersLoadError(extractPosApiError(err, 'Không thể tải danh sách đơn hàng.'));
    } finally {
      if (requestId === ordersRequestIdRef.current) setIsLoadingOrders(false);
    }
  }, [showPendingPayments, pendingBranchId]);

  useEffect(() => {
    setInvoices([]);
    setReturnRecordsByOrder({});
    void loadOrders();
  }, [loadOrders, currentTenantId]);

  // Nạp danh mục sản phẩm đúng chi nhánh của hóa đơn gốc khi mở modal Đổi/Trả
  useEffect(() => {
    const branchId = returnExchangeModalInvoice?.branchId;
    setExchangeBranchProducts([]);
    if (!branchId) return;
    const controller = new AbortController();
    posOrderApi
      .getAllProducts(branchId, controller.signal)
      .then((prods) => { if (!controller.signal.aborted) setExchangeBranchProducts(prods || []); })
      .catch(() => { if (!controller.signal.aborted) setExchangeBranchProducts([]); });
    return () => controller.abort();
  }, [returnExchangeModalInvoice?.branchId]);

  const availableBranches = useMemo<BranchOption[]>(() => {
    if (!isStoreOwner) return [assignedBranch];
    const seen = new Set<string>();
    const list = dbBranches.filter((b) => Boolean(b.id) && !seen.has(b.id) && Boolean(seen.add(b.id)));
    return [{ id: 'ALL', name: 'Tất cả chi nhánh (Toàn chuỗi)' }, ...list];
  }, [isStoreOwner, assignedBranch, dbBranches]);

  const returnCashFundSource: 'SHIFT' | 'SAFE' = useMemo(() => {
    if (!isStoreOwner) return 'SHIFT';
    const branchId = returnExchangeModalInvoice?.branchId;
    if (!branchId) return 'SAFE';
    return sessionStorage.getItem(`mtgrms_owner_shift_mode_${branchId}`) === 'attach' ? 'SHIFT' : 'SAFE';
  }, [isStoreOwner, returnExchangeModalInvoice?.branchId]);

  const filteredInvoices = useMemo(() => {
    const codeQ = searchQuery.trim().toLowerCase();
    const custQ = customerQuery.trim().toLowerCase();
    const custPhoneQ = custQ.replace(/\D/g, '');
    const ownerSearchingAll = isStoreOwner && (codeQ.length > 0 || custQ.length > 0);

    return invoices.filter((inv) => {
      const matchBranch = isStoreOwner
        ? ownerSearchingAll || branchFilter === 'ALL' || isBranchMatching(branchFilter, inv.branchId)
        : isBranchMatching(branchFilter, inv.branchId);
      const matchCode = !codeQ || inv.invoiceId.toLowerCase().includes(codeQ);
      const matchCustomer = !custQ || inv.customerName.toLowerCase().includes(custQ)
        || Boolean(custPhoneQ.length > 0 && inv.customerPhone?.replace(/\D/g, '').includes(custPhoneQ));

      let matchMethod = true;
      const splits = inv.paymentSplits ?? [];
      if (paymentMethodFilter === 'DEBT') {
        matchMethod =
          inv.paymentMethod === 'DEBT' ||
          inv.paymentMethod === 'CREDIT' ||
          (inv.debtAmount || 0) > 0 ||
          splits.some((s) => (s.method === 'CREDIT' || s.method === 'DEBT') && s.amount > 0);
      } else if (paymentMethodFilter === 'VIETQR') {
        matchMethod =
          inv.paymentMethod === 'VIETQR' ||
          inv.paymentMethod === 'BANK' ||
          splits.some((s) => (s.method === 'BANK' || s.method === 'VIETQR') && s.amount > 0);
      } else if (paymentMethodFilter === 'CASH') {
        matchMethod =
          inv.paymentMethod === 'CASH' ||
          splits.some((s) => s.method === 'CASH' && s.amount > 0);
      } else if (paymentMethodFilter !== 'ALL') {
        matchMethod = inv.paymentMethod === paymentMethodFilter;
      }

      const hasReturn = (returnRecordsByOrder[inv.invoiceId]?.length ?? 0) > 0;
      let matchStatus = true;
      if (statusFilter === 'RETURNED') matchStatus = inv.status !== 'CANCELLED' && hasReturn;
      else if (statusFilter === 'COMPLETED') matchStatus = inv.status === 'COMPLETED' && !hasReturn;
      else if (statusFilter !== 'ALL') matchStatus = inv.status === statusFilter;

      return matchBranch && matchCode && matchCustomer && matchMethod && matchStatus && matchesTimePreset(inv.createdAtIso, timePreset);
    });
  }, [invoices, searchQuery, customerQuery, paymentMethodFilter, statusFilter, timePreset, branchFilter, isStoreOwner, returnRecordsByOrder]);

  const printReceiptData: ReceiptData | null = useMemo(() => {
    if (!printingInvoice) return null;
    const matchedBranch = dbBranches.find((b) => b.id === printingInvoice.branchId) || assignedBranch;
    const tenantHotline = (user as { tenantHotline?: string } | null)?.tenantHotline;
    return buildInvoiceReceiptData(printingInvoice, matchedBranch, user?.tenantName, tenantHotline);
  }, [printingInvoice, dbBranches, assignedBranch, user]);

  const handleApplySearch = () => {
    setSearchQuery(draftSearchQuery);
    setCustomerQuery(draftCustomerQuery);
  };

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

  const handleOpenPrintModal = (invoice: InvoiceDTO, e?: MouseEvent) => {
    e?.stopPropagation();
    setPrintingInvoice(invoice);
  };

  const handleInvoiceCancelled = (result: { invoiceId: string; resolvedNote: string; reason: string }) => {
    setInvoices((prev) =>
      prev.map((i) => (i.invoiceId === result.invoiceId ? { ...i, status: 'CANCELLED', statusLabel: 'Đã hủy', note: result.resolvedNote } : i))
    );
    showToast(`Đã hủy thành công hóa đơn ${result.invoiceId} (${result.reason})!`, 'success');
    window.dispatchEvent(new Event('mtgrms:customer-debt-changed'));
  };

  const handleReturnExchangeSaved = (result: ReturnExchangeSavedResult) => {
    showToast(`Đã ghi nhận đổi/trả cho hóa đơn ${result.invoiceId}. Mã phiếu đổi/trả: ${result.returnOrderCode || 'Đã ghi nhận'}`);
    void loadOrders();
    refreshActiveShift();
  };

  /** Ghi nhận đã thối tiền mặt cho phần khách chuyển khoản dư (VietQR), khóa chống bấm trùng. */
  const handleRefundOverpayment = async (invoice: InvoiceDTO) => {
    const orderId = invoice.orderUuid;
    const overpaid = Math.round(invoice.overpaidAmount ?? 0);
    if (!orderId || overpaid <= 0 || refundingOrderId) return;

    try {
      setRefundingOrderId(orderId);
      await posOrderApi.refundOverpayment(orderId);
      setInvoices((prev) => prev.map((item) => (item.orderUuid === orderId ? { ...item, overpaidRefunded: true } : item)));
      showToast(`Đã ghi nhận thối ${overpaid.toLocaleString('vi-VN')} đ tiền mặt cho hóa đơn ${invoice.invoiceId}!`, 'success');
      refreshActiveShift();
    } catch (err) {
      showToast(extractPosApiError(err, 'Không thể ghi nhận thối tiền thừa cho hóa đơn này.'), 'error');
    } finally {
      setRefundingOrderId(null);
    }
  };

  /** Mở phiếu thu nợ trực tiếp từ hóa đơn bán nợ theo dư nợ hiện tại của khách hàng. */
  const handleOpenCollectDebt = async (invoice: InvoiceDTO) => {
    if (!isStoreOwner || !invoice.customerId || loadingDebtOrderId) return;
    const key = invoice.orderUuid || invoice.invoiceId;
    try {
      setLoadingDebtOrderId(key);
      const customer = await customerApi.getCustomerById(invoice.customerId);
      if (!customer) {
        showToast('Không tìm thấy hồ sơ khách hàng của hóa đơn này.', 'error');
        return;
      }
      if ((customer.currentDebtAR || 0) <= 0) {
        showToast(`Khách hàng ${customer.fullName} đã thanh toán hết công nợ.`, 'success');
        return;
      }
      setCollectingDebtCustomer(customer);
    } catch (err) {
      showToast(extractPosApiError(err, 'Không thể tải thông tin công nợ của khách hàng.'), 'error');
    } finally {
      setLoadingDebtOrderId(null);
    }
  };

  const handleConfirmCollectDebt = async (data: CollectDebtInput) => {
    try {
      setIsCollectingDebt(true);
      await customerApi.collectDebt(data, getOrRotateKey);
      resetKey();
      setCollectingDebtCustomer(null);
      window.dispatchEvent(new Event('mtgrms:customer-debt-changed'));
      showToast(
        `Đã thu nợ ${data.amount.toLocaleString('vi-VN')} đ qua ${data.method === 'VietQR' ? 'VietQR' : 'Tiền mặt (Két sắt)'} và đồng bộ Sổ quỹ thành công!`,
        'success'
      );
    } catch (err) {
      showToast(extractPosApiError(err, 'Không thể lập phiếu thu nợ khách hàng.'), 'error');
    } finally {
      setIsCollectingDebt(false);
    }
  };

  const handleSepayDebtSettled = (event: DebtSepaySettledEvent) => {
    resetKey();
    setCollectingDebtCustomer(null);
    window.dispatchEvent(new Event('mtgrms:customer-debt-changed'));
    showToast(
      `SePay đã tự động gạch nợ ${event.appliedAmount.toLocaleString('vi-VN')} đ cho khách hàng ${event.customerName || event.customerCode || ''}!`,
      'success'
    );
  };

  const invoiceFilterKey = `${branchFilter}|${searchQuery}|${customerQuery}|${timePreset}|${paymentMethodFilter}|${statusFilter}`;

  return (
    <div className="invoice-management pos-shift-page-root flex flex-col h-full w-full min-h-0 overflow-hidden">
      <header className="pos-shift-unified-header">
        <div className="unified-header-left">
          <button type="button" className="pos-back-to-sales-btn" onClick={() => navigate(salesPath)} title="Quay lại quầy bán hàng POS">
            <ArrowLeft size={15} />
            <span>Bán Hàng</span>
          </button>
          <div className="unified-header-divider" />
          <div className="unified-header-title-box">
            <h1 className="unified-header-title">Quản lý hóa đơn bán hàng</h1>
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
            <div className="inv-cashier-branch-badge" title="Chi nhánh được giao ca làm việc của bạn">
              <Building2 size={14} />
              <span>{assignedBranch.name}</span>
            </div>
          )}
        </div>
      </header>

      {toast && (
        <AdminToast
          toast={toast}
          onClose={() => {
            if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
            setToast(null);
          }}
        />
      )}

      <main className="pos-shift-body-container flex-1 min-h-0 overflow-y-auto">
        <div className="shift-content-layout">
          <div className="inv-filter-bar">
            <div className="inv-search-field inv-search-field--code">
              <Search size={14} className="inv-search-icon" />
              <input
                type="text"
                className="inv-filter-input"
                placeholder="Mã hóa đơn..."
                value={draftSearchQuery}
                onChange={(e) => setDraftSearchQuery(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') handleApplySearch(); }}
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
                onKeyDown={(e) => { if (e.key === 'Enter') handleApplySearch(); }}
              />
            </div>

            <div className="inv-filter-divider" />

            <div className="inv-filter-dropdowns">
              <PosSelectDropdown value={timePreset} options={TIME_PRESET_OPTIONS} onChange={(val) => setTimePreset(val as OrderTimePreset)} variant="box" active={timePreset !== 'all'} width={148} minWidth={155} />
              <PosSelectDropdown value={paymentMethodFilter} options={PAYMENT_FILTER_OPTIONS} onChange={(val) => setPaymentMethodFilter(val as PaymentMethodFilter)} variant="box" active={paymentMethodFilter !== 'ALL'} width={168} minWidth={178} />
              <PosSelectDropdown value={statusFilter} options={INVOICE_STATUS_OPTIONS} onChange={(val) => setStatusFilter(val as InvoiceStatusFilter)} variant="box" active={statusFilter !== 'ALL'} width={152} minWidth={162} />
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

          <InvoiceListTab
            invoices={filteredInvoices}
            returnRecordsByOrder={returnRecordsByOrder}
            isLoading={isLoadingOrders}
            loadError={ordersLoadError}
            isStoreOwner={isStoreOwner}
            filterKey={invoiceFilterKey}
            refundingOrderId={refundingOrderId}
            loadingDebtOrderId={loadingDebtOrderId}
            onPrintInvoice={handleOpenPrintModal}
            onOpenReturnExchange={(inv) => setReturnExchangeModalInvoice(inv)}
            onOpenCancelInvoice={(inv) => setCancelModalInvoice(inv)}
            onOpenReturnDetail={(rec) => setDetailReturnRecord(rec)}
            onRefundOverpayment={handleRefundOverpayment}
            onCollectDebt={isStoreOwner ? handleOpenCollectDebt : undefined}
          />
        </div>
      </main>

      <PosReceiptModal
        isOpen={Boolean(printingInvoice)}
        receiptData={printReceiptData}
        onClose={() => setPrintingInvoice(null)}
      />

      <CancelInvoiceModal
        invoice={cancelModalInvoice}
        isStoreOwner={isStoreOwner}
        userRole={user?.role}
        onClose={() => setCancelModalInvoice(null)}
        onCancelled={handleInvoiceCancelled}
        onError={(msg, type = 'error') => showToast(msg, type)}
      />

      <ReturnRecordDetailModal
        record={detailReturnRecord}
        onClose={() => setDetailReturnRecord(null)}
        onExchangeAgain={(record) => {
          setDetailReturnRecord(null);
          setReturnExchangeModalInvoice(mapBackendOrderToInvoice(record.rawOrder));
        }}
      />

      <ReturnExchangeModal
        isOpen={Boolean(returnExchangeModalInvoice)}
        invoice={returnExchangeModalInvoice}
        availableProducts={exchangeBranchProducts}
        currentDrawerCash={returnCashFundSource === 'SHIFT' ? activeShiftCash : undefined}
        isStoreOwner={isStoreOwner}
        cashFundSource={returnCashFundSource}
        refundSourceLabel={returnCashFundSource === 'SHIFT' ? 'Két quầy của ca đang tham gia' : 'Két sắt của chi nhánh hóa đơn'}
        onClose={() => setReturnExchangeModalInvoice(null)}
        onSaved={handleReturnExchangeSaved}
      />

      <DebtCollectionModal
        isOpen={isStoreOwner && Boolean(collectingDebtCustomer)}
        onClose={() => setCollectingDebtCustomer(null)}
        customer={collectingDebtCustomer}
        onConfirm={handleConfirmCollectDebt}
        onSepaySettled={handleSepayDebtSettled}
        isSubmitting={isCollectingDebt}
      />
    </div>
  );
};
