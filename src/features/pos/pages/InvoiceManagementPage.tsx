import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FC, MouseEvent } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Building2,
  FileText,
  PackageCheck,
  RotateCcw,
  Search,
} from 'lucide-react';
import { ConfirmDialog } from '../../../components/common';
import { AdminToast, type ToastState } from '../../admin/components';
import type { InvoiceDTO, PreOrderDTO } from '../types/inventory.types';
import type { Customer, Product, ReceiptData } from '../types/pos.types';
import {
  posOrderApi,
  extractPosApiError,
  collectReturnRecords,
  isPreOrderRecord,
  isRetailInvoiceOrder,
  mapBackendOrderToInvoice,
  mapBackendOrderToPreOrder,
  parseOrderDateToLocal,
  type ReturnRecord,
} from '../api/posOrderApi';
import { posShiftApi } from '../api/posShiftApi';
import { employeeApi } from '../../employee/api/employeeApi';
import { useAuthStore } from '../../../stores/useAuthStore';
import { PosReceiptModal } from '../components/PosReceiptModal';
import { PosSelectDropdown } from '../components/PosSelectDropdown';
import { ReturnExchangeModal, type ReturnExchangeSavedResult } from '../components/modals/ReturnExchangeModal';
import { CreatePreOrderModal } from '../components/modals/CreatePreOrderModal';
import { FulfillPreOrderModal, type FulfilledPreOrderResult } from '../components/modals/FulfillPreOrderModal';
import { CancelInvoiceModal } from '../components/modals/CancelInvoiceModal';
import { ReturnRecordDetailModal } from '../components/modals/ReturnRecordDetailModal';
import { InvoiceListTab } from '../components/orders/InvoiceListTab';
import { PreOrderListTab } from '../components/orders/PreOrderListTab';
import '../pos.css';
import './invoice-management-list.css';

type OrderTimePreset = 'all' | 'today' | 'yesterday' | 'week' | 'month';
type PaymentMethodFilter = 'ALL' | 'VIETQR' | 'CASH' | 'DEBT' | 'CREDIT' | 'MIXED';
type InvoiceStatusFilter = 'ALL' | 'COMPLETED' | 'CANCELLED' | 'RETURNED' | 'PENDING_PAYMENT';
type PreOrderStatusFilter = 'ALL' | 'RESERVED' | 'COMPLETED' | 'CANCELLED';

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

const PREORDER_STATUS_OPTIONS: Array<{ value: PreOrderStatusFilter; label: string }> = [
  { value: 'ALL', label: 'Tất cả trạng thái' },
  { value: 'RESERVED', label: 'Đang giữ kho' },
  { value: 'COMPLETED', label: 'Đã hoàn thành' },
  { value: 'CANCELLED', label: 'Đã hủy' },
];

const isBranchMatching = (filterId: string, itemBranchId?: string): boolean =>
  filterId === 'ALL' || Boolean(itemBranchId && itemBranchId === filterId);

/** Màn hình Quản lý Hóa đơn bán lẻ & Đơn đặt trước giữ kho. */
export const InvoiceManagementPage: FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const urlSearch =
    searchParams.get('search') || searchParams.get('keyword') || searchParams.get('orderId') || '';
  const urlTab = searchParams.get('tab');
  const showPendingPayments = searchParams.get('status') === 'PENDING_PAYMENT';
  const pendingBranchId = searchParams.get('branchId');

  const salesPath = location.pathname.startsWith('/employee') ? '/employee/pos' : '/pos';

  const { user } = useAuthStore();
  const currentTenantId = user?.tenantId;
  const isStoreOwner = user?.role === 'STORE_OWNER' || user?.role === 'ADMIN';
  const creatorCashierName =
    user?.role === 'STORE_OWNER'
      ? `Chủ cửa hàng: ${user?.fullName || 'Admin'}`
      : user?.fullName || 'Thu ngân POS';

  // Tab & bộ lọc
  const [activeTab, setActiveTab] = useState<'invoices' | 'preorders'>(() =>
    urlTab === 'preorders' ? 'preorders' : 'invoices'
  );
  const [draftSearchQuery, setDraftSearchQuery] = useState('');
  const [draftCustomerQuery, setDraftCustomerQuery] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [customerQuery, setCustomerQuery] = useState('');
  const [timePreset, setTimePreset] = useState<OrderTimePreset>('all');
  const [paymentMethodFilter, setPaymentMethodFilter] = useState<PaymentMethodFilter>('ALL');
  const [statusFilter, setStatusFilter] = useState<InvoiceStatusFilter>(
    showPendingPayments ? 'PENDING_PAYMENT' : 'ALL'
  );
  const [preOrderStatusFilter, setPreOrderStatusFilter] = useState<PreOrderStatusFilter>('ALL');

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
  const [activeShiftId, setActiveShiftId] = useState<string | undefined>(undefined);

  // Dữ liệu đơn hàng & danh mục phục vụ modal
  const [invoices, setInvoices] = useState<InvoiceDTO[]>([]);
  const [preOrders, setPreOrders] = useState<PreOrderDTO[]>([]);
  const [returnRecordsByOrder, setReturnRecordsByOrder] = useState<Record<string, ReturnRecord[]>>(
    {}
  );
  const [isLoadingOrders, setIsLoadingOrders] = useState(false);
  const [ordersLoadError, setOrdersLoadError] = useState<string | null>(null);
  const ordersRequestIdRef = useRef(0);

  const [catalogProducts, setCatalogProducts] = useState<Product[]>([]);
  const [catalogCustomers, setCatalogCustomers] = useState<Customer[]>([]);
  const [exchangeBranchProducts, setExchangeBranchProducts] = useState<Product[]>([]);

  // Trạng thái các modal & dialog
  const [printingInvoice, setPrintingInvoice] = useState<InvoiceDTO | null>(null);
  const [cancelModalInvoice, setCancelModalInvoice] = useState<InvoiceDTO | null>(null);
  const [cancelTargetPreOrder, setCancelTargetPreOrder] = useState<PreOrderDTO | null>(null);
  const [returnExchangeModalInvoice, setReturnExchangeModalInvoice] = useState<InvoiceDTO | null>(
    null
  );
  const [detailReturnRecord, setDetailReturnRecord] = useState<ReturnRecord | null>(null);
  const [isCreatePreOrderModalOpen, setIsCreatePreOrderModalOpen] = useState(false);
  const [fulfillModalPreOrder, setFulfillModalPreOrder] = useState<PreOrderDTO | null>(null);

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

  // Nạp sản phẩm & khách hàng theo chi nhánh phục vụ tạo đơn đặt trước
  useEffect(() => {
    let mounted = true;
    setCatalogCustomers([]);
    setCatalogProducts([]);
    if (branchFilter === 'ALL') {
      posOrderApi
        .getAllCustomers()
        .then((custs) => {
          if (mounted && custs) setCatalogCustomers(custs);
        })
        .catch(() => {});
      return () => {
        mounted = false;
      };
    }

    if (!branchFilter) {
      return () => {
        mounted = false;
      };
    }

    Promise.all([
      posOrderApi.getAllProducts(branchFilter),
      posOrderApi.getAllCustomers().catch(() => []),
    ])
      .then(([prods, custs]) => {
        if (!mounted) return;
        setCatalogProducts(prods || []);
        if (custs && custs.length > 0) setCatalogCustomers(custs);
      })
      .catch((err) => {
        if (!mounted) return;
        setCatalogProducts([]);
        console.error('Lỗi tải sản phẩm chi nhánh:', err);
      });

    return () => {
      mounted = false;
    };
  }, [branchFilter, currentTenantId]);

  // Nạp trạng thái tiền mặt & shiftId trong két ca đang mở của chi nhánh
  const refreshActiveShift = useCallback(() => {
    const targetBranchId = branchFilter !== 'ALL' ? branchFilter : assignedBranch.id;
    setActiveShiftCash(undefined);
    setActiveShiftId(undefined);
    if (!targetBranchId || targetBranchId === 'ALL') return;
    posShiftApi
      .getCurrentShift(targetBranchId)
      .then((s) => {
        setActiveShiftCash(s?.expectedCash);
        setActiveShiftId(s?.id);
      })
      .catch(() => {});
  }, [branchFilter, assignedBranch.id]);

  useEffect(() => {
    refreshActiveShift();
  }, [refreshActiveShift]);

  // Nạp danh sách hóa đơn & đơn đặt trước từ backend (chặn kết quả cũ bằng requestId)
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
      setPreOrders(items.filter(isPreOrderRecord).map(mapBackendOrderToPreOrder));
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
    setPreOrders([]);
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
      setExchangeBranchProducts(catalogProducts);
    }
    return () => {
      mounted = false;
    };
  }, [returnExchangeModalInvoice?.branchId, catalogProducts]);

  // Đồng bộ tab & từ khóa tìm kiếm từ URL query params
  useEffect(() => {
    if (urlTab === 'preorders') {
      setActiveTab('preorders');
    } else if (urlTab === 'invoices') {
      setActiveTab('invoices');
    }
  }, [urlTab]);

  useEffect(() => {
    if (urlSearch) {
      setDraftSearchQuery(urlSearch);
      setSearchQuery(urlSearch);
      setActiveTab(urlSearch.startsWith('PO') || urlSearch.startsWith('PRE-') ? 'preorders' : 'invoices');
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

  // Lọc danh sách hóa đơn bán lẻ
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

  // Lọc danh sách đơn đặt trước
  const filteredPreOrders = useMemo(() => {
    return preOrders.filter((p) => {
      const isSearching =
        isStoreOwner && (searchQuery.trim().length > 0 || customerQuery.trim().length > 0);
      const matchBranch = !isStoreOwner
        ? isBranchMatching(branchFilter, p.branchId)
        : isSearching || branchFilter === 'ALL' || isBranchMatching(branchFilter, p.branchId);

      const codeQ = searchQuery.trim().toLowerCase();
      const matchCode = !codeQ || p.preOrderId.toLowerCase().includes(codeQ);

      const custQ = customerQuery.trim().toLowerCase();
      const custPhoneQ = custQ.replace(/\D/g, '');
      const matchCustomer =
        !custQ ||
        p.customerName.toLowerCase().includes(custQ) ||
        (custPhoneQ.length > 0 && p.customerPhone.replace(/\D/g, '').includes(custPhoneQ));

      const matchPreStatus = preOrderStatusFilter === 'ALL' || p.status === preOrderStatusFilter;
      const matchTime = matchesTimePreset(p.createdAtIso, timePreset);

      return matchBranch && matchCode && matchCustomer && matchPreStatus && matchTime;
    });
  }, [
    preOrders,
    searchQuery,
    customerQuery,
    preOrderStatusFilter,
    timePreset,
    branchFilter,
    isStoreOwner,
  ]);

  // Tạo dữ liệu hóa đơn nhiệt POS-58
  const printReceiptData: ReceiptData | null = useMemo(() => {
    if (!printingInvoice) return null;
    const isPre = Boolean(
      printingInvoice.isPreOrder ||
        printingInvoice.invoiceId?.startsWith('DH') ||
        printingInvoice.invoiceId?.startsWith('PO') ||
        printingInvoice.orderOrigin === 'PRE_ORDER'
    );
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
      isPreOrder: isPre,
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
    setPreOrderStatusFilter('ALL');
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

  // Kiểm tra quyền hủy đơn đặt trước và mở dialog xác nhận
  const handleRequestCancelPreOrder = (pre: PreOrderDTO) => {
    if (pre.depositAmount > 0 && !isStoreOwner) {
      showToast(
        'Chỉ Chủ cửa hàng mới có quyền xác nhận hoàn cọc và hủy đơn đặt trước đã nhận cọc.',
        'error'
      );
      return;
    }
    setCancelTargetPreOrder(pre);
  };

  // Xác nhận gọi API hủy đơn đặt trước
  const confirmCancelPreOrder = async () => {
    if (!cancelTargetPreOrder) return;
    const pre = cancelTargetPreOrder;
    setCancelTargetPreOrder(null);
    try {
      await posOrderApi.cancelOrder(pre.orderUuid || pre.preOrderId, {
        reason:
          pre.depositAmount > 0
            ? 'Chủ cửa hàng xác nhận hoàn cọc và hủy đơn đặt trước'
            : 'Khách hàng hủy đơn đặt trước',
        note:
          pre.depositAmount > 0
            ? `Hoàn cọc ${pre.depositAmount.toLocaleString('vi-VN')} đ`
            : 'Hủy đơn đặt trước từ màn hình Quản lý Đơn hàng',
        userRole: user?.role || 'CASHIER',
      });
      setPreOrders((prev) =>
        prev.map((p) =>
          p.preOrderId === pre.preOrderId
            ? { ...p, status: 'CANCELLED', statusLabel: 'Đã hủy' }
            : p
        )
      );
      showToast(
        `Đã hủy thành công đơn đặt trước ${pre.preOrderId} và giải phóng tồn kho giữ!`,
        'success'
      );
    } catch (err: unknown) {
      console.error('Cancel PreOrder failed:', err);
      showToast(
        `Lỗi khi hủy đơn đặt trước: ${extractPosApiError(err, 'Không thể kết nối máy chủ')}`,
        'error'
      );
    }
  };

  // Đồng bộ lại danh sách đơn và két ca sau khi modal Đổi/Trả lưu thành công
  const handleReturnExchangeSaved = (result: ReturnExchangeSavedResult) => {
    showToast(
      `Đã ghi nhận đổi/trả cho hóa đơn ${result.invoiceId}. Mã phiếu đổi/trả: ${result.returnOrderCode || 'Đã ghi nhận'}`
    );
    void loadOrders();
    refreshActiveShift();
  };

  // Cập nhật danh sách đơn đặt trước sau khi modal tạo đơn lưu thành công
  const handlePreOrderCreated = (newPreOrder: PreOrderDTO, giftStockWarning?: string | null) => {
    setPreOrders((prev) => [newPreOrder, ...prev]);
    showToast(
      giftStockWarning
        ? `Đã tạo đơn đặt trước ${newPreOrder.preOrderId} (${giftStockWarning})`
        : `Đã tạo thành công đơn đặt trước ${newPreOrder.preOrderId} (Cọc: ${newPreOrder.depositAmount.toLocaleString('vi-VN')} đ)!`
    );
  };

  // Cập nhật trạng thái đơn đặt trước sau khi modal bàn giao lưu thành công
  const handlePreOrderFulfilled = (result: FulfilledPreOrderResult) => {
    setPreOrders((prev) =>
      prev.map((p) =>
        p.preOrderId === result.preOrderId
          ? {
              ...p,
              depositAmount: p.totalOrderAmount,
              remainingAmount: 0,
              paymentMethod: result.apiMethod,
              paymentMethodLabel: result.methodLabel,
              paymentSplits: result.paymentSplits,
              status: 'COMPLETED',
              statusLabel: 'Đã hoàn thành',
              fulfilledByCashierName: result.cashierName,
              fulfilledAt: result.fulfilledAt,
            }
          : p
      )
    );
    showToast(
      `Đã thu ${result.amountPaid.toLocaleString('vi-VN')} đ (${result.methodLabel}) & bàn giao đơn ${result.preOrderId}.`
    );
  };

  const invoiceFilterKey = `${branchFilter}|${searchQuery}|${customerQuery}|${timePreset}|${paymentMethodFilter}|${statusFilter}`;
  const preOrderFilterKey = `${branchFilter}|${searchQuery}|${customerQuery}|${timePreset}|${preOrderStatusFilter}`;
  const targetPreOrderBranchId = branchFilter !== 'ALL' ? branchFilter : assignedBranch.id;
  const targetPreOrderBranchName =
    branchFilter !== 'ALL'
      ? availableBranches.find((b) => b.id === branchFilter)?.name || assignedBranch.name
      : assignedBranch.name;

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
            <h1 className="unified-header-title">Quản Lý Hóa Đơn &amp; Đơn Đặt Hàng</h1>
          </div>
        </div>

        <div className="unified-header-center">
          <div className="unified-tabs-group">
            <button
              type="button"
              className={`unified-tab-btn ${activeTab === 'invoices' ? 'active' : ''}`}
              onClick={() => setActiveTab('invoices')}
            >
              <FileText size={14} />
              <span>Hóa Đơn Bán Lẻ</span>
            </button>
            <button
              type="button"
              className={`unified-tab-btn ${activeTab === 'preorders' ? 'active' : ''}`}
              onClick={() => setActiveTab('preorders')}
            >
              <PackageCheck size={14} />
              <span>Đơn Đặt Trước &amp; Giữ Kho ({filteredPreOrders.length})</span>
            </button>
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
                placeholder={activeTab === 'invoices' ? 'Mã hóa đơn...' : 'Mã đơn đặt trước...'}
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

              {activeTab === 'invoices' ? (
                <>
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
                </>
              ) : (
                <PosSelectDropdown
                  value={preOrderStatusFilter}
                  options={PREORDER_STATUS_OPTIONS}
                  onChange={(val) => setPreOrderStatusFilter(val as PreOrderStatusFilter)}
                  variant="box"
                  active={preOrderStatusFilter !== 'ALL'}
                  width={152}
                  minWidth={162}
                />
              )}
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
              {activeTab === 'preorders' && (
                <button
                  type="button"
                  className="inv-btn-primary"
                  onClick={() => {
                    if (branchFilter === 'ALL' && !assignedBranch.id) {
                      showToast(
                        'Vui lòng chọn một chi nhánh cụ thể trước khi tạo đơn đặt trước.',
                        'warning'
                      );
                      return;
                    }
                    setIsCreatePreOrderModalOpen(true);
                  }}
                >
                  + Tạo đơn đặt trước
                </button>
              )}
            </div>
          </div>

          {/* BẢNG DỮ LIỆU THEO TAB */}
          {activeTab === 'invoices' ? (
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
            />
          ) : (
            <PreOrderListTab
              preOrders={filteredPreOrders}
              isLoading={isLoadingOrders}
              loadError={ordersLoadError}
              isStoreOwner={isStoreOwner}
              filterKey={preOrderFilterKey}
              onPrintInvoice={handleOpenPrintModal}
              onOpenReturnExchange={(inv) => setReturnExchangeModalInvoice(inv)}
              onOpenFulfill={(pre) => setFulfillModalPreOrder(pre)}
              onRequestCancelPreOrder={handleRequestCancelPreOrder}
            />
          )}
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
        availableProducts={
          exchangeBranchProducts.length > 0 ? exchangeBranchProducts : catalogProducts
        }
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

      {/* MODAL TẠO ĐƠN ĐẶT TRƯỚC GIỮ KHO */}
      <CreatePreOrderModal
        isOpen={isCreatePreOrderModalOpen}
        onClose={() => setIsCreatePreOrderModalOpen(false)}
        availableProducts={catalogProducts}
        customers={catalogCustomers}
        branchId={targetPreOrderBranchId}
        branchName={targetPreOrderBranchName}
        cashierName={creatorCashierName}
        onSaved={handlePreOrderCreated}
      />

      {/* MODAL BÀN GIAO & THU NỐT ĐƠN ĐẶT TRƯỚC */}
      <FulfillPreOrderModal
        isOpen={Boolean(fulfillModalPreOrder)}
        preOrder={fulfillModalPreOrder}
        activeShiftId={activeShiftId}
        onClose={() => setFulfillModalPreOrder(null)}
        onSaved={handlePreOrderFulfilled}
      />

      {/* CONFIRM DIALOG HỦY ĐƠN ĐẶT TRƯỚC */}
      <ConfirmDialog
        isOpen={Boolean(cancelTargetPreOrder)}
        title="Xác nhận hủy đơn đặt trước"
        message={
          cancelTargetPreOrder && cancelTargetPreOrder.depositAmount > 0
            ? `Xác nhận hoàn trả tiền cọc ${cancelTargetPreOrder.depositAmount.toLocaleString('vi-VN')} đ và hủy đơn đặt trước ${cancelTargetPreOrder.preOrderId}? Tồn kho giữ FEFO sẽ được giải phóng ngay.`
            : `Bạn có chắc chắn muốn hủy đơn đặt trước ${cancelTargetPreOrder?.preOrderId || ''}? Tồn kho đã giữ sẽ được tự động hoàn lại vào kho hàng.`
        }
        confirmLabel="Xác nhận hủy đơn"
        variant="danger"
        onConfirm={confirmCancelPreOrder}
        onCancel={() => setCancelTargetPreOrder(null)}
      />
    </div>
  );
};
