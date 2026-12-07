import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import type { FC } from 'react';
import { useNavigate } from 'react-router-dom';
import { HubConnectionBuilder, LogLevel, type HubConnection } from '@microsoft/signalr';
import { AlertOctagon, AlertTriangle, ShieldAlert, Zap, Clock } from 'lucide-react';
import { AdminToast, type ToastState } from '../../admin/components';
import { ConfirmDialog } from '../../../components/common';
import type { OrderTab, CartItem, Product, Customer, ReceiptData, PaymentMethod, PaymentSplitItem } from '../types/pos.types';
import { PosHeader } from '../components/PosHeader';
import {
    PosCartTable,
    getCartStockViolations,
    resolveCartItemConversionRate,
} from '../components/PosCartTable';
import { PosPaymentPanel } from '../components/PosPaymentPanel';
import { PosBranchPopover } from '../components/PosBranchPopover';
import { PosInlineCatalogPanel } from '../components/PosInlineCatalogPanel';
import { QuickAddProductModal } from '../components/modals/QuickAddProductModal';
import {
    PosUnitSelectModal,
    getProductUnitOptions,
    type PosUnitOption,
    type PosUnitQuantitySelection,
    type PosUnitSelectBatchContext,
} from '../components/modals/PosUnitSelectModal';
import { AddCustomerModal } from '../components/modals/AddCustomerModal';
import { VietQrModal, type VietQrRealtimePaymentEvent } from '../components/modals/VietQrModal';
import { PosReceiptModal } from '../components/PosReceiptModal';
import { PosInventoryLookupModal } from '../components/modals/PosInventoryLookupModal';
import { useBarcodeScanner } from '../../../hooks/useBarcodeScanner';
import {
    posOrderApi,
    extractPosApiError,
    type OrderItemResponse,
    type PosHoldOrderResponse,
} from '../api/posOrderApi';
import { posShiftApi } from '../api/posShiftApi';
import type { ShiftDetailResponse, CashierShiftEligibilityDto } from '../types/posShift.types';
import { CashMovementModal } from '../components/modals/CashMovementModal';
// [Mở ca / Đóng ca] Modal mở ca & chốt ca dùng chung từ module employee/work-shift
import {
    EmployeeOpenWorkShiftModal,
    EmployeeCloseWorkShiftModal,
} from '../../employee/components/work-shift';
import { storeProductApi } from '../../product/api/storeProductApi';
import { promotionApi, type LoyaltyConfigDto, type CartGiftItemDto } from '../../promotion/api/promotionApi';
import { employeeApi } from '../../employee/api/employeeApi';
import { useAuthStore } from '../../../stores/useAuthStore';
import {
    announcePaymentReceived,
    normalizeOrderCodeForVoice,
    unlockPaymentAudio,
} from '../lib/paymentVoiceAlert';
import '../pos.css';

type OwnerShiftMode = 'attach' | 'shiftless';

const resolveNotificationHubUrl = (): string => {
    const apiBase = import.meta.env.VITE_API_BASE_URL as string | undefined;
    if (apiBase && /^https?:\/\//i.test(apiBase)) {
        return `${apiBase.replace(/\/api\/?$/, '')}/hubs/notifications`;
    }
    return '/hubs/notifications';
};

/** Tạo key lưu trữ localStorage tách biệt theo tenant và người dùng. */
const getPosStorageScope = (tenantId: string, userId: string): string =>
    `${tenantId}_${userId || 'anonymous'}`;

/** Tạo tab hóa đơn trống mặc định. */
const createEmptyOrderTab = (id = 1, name = 'Hóa đơn 1'): OrderTab => ({
    id,
    name,
    cart: [],
    customer: null,
    orderDiscountPercent: 0,
    couponCode: '',
    couponDiscount: 0,
    usePoints: false,
    note: '',
    paymentMethod: 'cash',
    cashTendered: 0,
    createdAt: new Date().toISOString(),
});

/** Khôi phục danh sách tab hóa đơn đã lưu trên localStorage. */
const getInitialTabs = (tenantId: string, userId: string): OrderTab[] => {
    try {
        const saved = localStorage.getItem(`mtgrms_pos_tabs_${getPosStorageScope(tenantId, userId)}`);
        if (saved) {
            const parsed: unknown = JSON.parse(saved);
            if (Array.isArray(parsed) && parsed.length > 0) {
                return (parsed as OrderTab[]).map((tab) => ({
                    ...tab,
                    cart: (tab.cart || []).map((c) => ({
                        ...c,
                        product: { ...(c.product || ({} as Product)), spec: '' },
                    })),
                }));
            }
        }
    } catch (err) {
        console.warn('Failed to load saved tabs from localStorage:', err);
    }
    return [createEmptyOrderTab(1, 'Hóa đơn 1')];
};

/** Khôi phục tab đang hoạt động từ localStorage. */
const getInitialActiveTabId = (tenantId: string, userId: string, initialTabs: OrderTab[]): number => {
    try {
        const saved = localStorage.getItem(`mtgrms_pos_active_tab_${getPosStorageScope(tenantId, userId)}`);
        if (saved) {
            const parsed = parseInt(saved, 10);
            if (initialTabs.some((t) => t.id === parsed)) return parsed;
        }
    } catch {
        // ignore storage error
    }
    return initialTabs[0]?.id || 1;
};

/** Kiểm tra chuỗi có đúng định dạng GUID không. */
const isValidGuid = (value?: string | null): boolean =>
    Boolean(value && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value));

const PAYMENT_METHOD_TO_BE: Record<PaymentMethod, string> = {
    cash: 'CASH',
    vietqr: 'VIETQR',
    debt: 'CREDIT',
    mixed: 'MIXED',
};

/** Ánh xạ dòng giỏ hàng sang OrderItemCreateDto (dùng chung cho Tạo đơn và Hold Tab). */
const mapCartItemsToOrderDtos = (cart: CartItem[], includeManual = true) =>
    cart
        .filter((c) => includeManual || (!c.id.startsWith('manual-') && isValidGuid(c.matchedProductId || c.product.id) && c.quantity > 0))
        .map((c) => {
            const unitObj = c.product.unitPrices?.find((u) => u.unitName === c.unit || (c.unitId && u.unitId === c.unitId));
            let resolvedUnitId: string | undefined;
            if (c.unitId && isValidGuid(c.unitId)) {
                resolvedUnitId = c.unitId;
            } else if (unitObj?.unitId && isValidGuid(unitObj.unitId)) {
                resolvedUnitId = unitObj.unitId;
            }
            return {
                productId: c.matchedProductId || c.product.id,
                quantity: c.quantity,
                unitPrice: c.unitPrice,
                discountAmount: Math.max(0, (c.unitPrice - c.actualPrice) * c.quantity),
                productName: c.product.name,
                unitId: resolvedUnitId,
                unitName: c.unit,
                isGift: false,
                batchId: c.batchId && isValidGuid(c.batchId) ? c.batchId : null,
                expiryDate: c.expiryDate || undefined,
            };
        });

/**
 * Tính tổng tồn cơ bản mà chính tab hiện tại đang giữ trên BE (key: productId và `${productId}::${batchId}`).
 * Vì Hold Tab trừ thẳng BranchStocks.QuantityOnHand trên DB, FE cần cộng bù phần này khi validate chính tab đó
 * để không tự báo "hết tồn" với giỏ của mình, trong khi tab khác / máy khác (heldBonus = 0) vẫn bị chặn bán âm.
 */
const buildHeldQtyByKey = (items?: OrderItemResponse[] | null): Record<string, number> => {
    const map: Record<string, number> = {};
    for (const it of items ?? []) {
        if (!it.productId) continue;

        // Ưu tiên cộng theo vết phân bổ từng lô thực tế (stockAllocations); nếu chưa có thì tính theo SL * hệ số quy đổi
        const allocs = it.stockAllocations ?? [];
        let baseQty = 0;
        if (allocs.length > 0) {
            for (const alloc of allocs) {
                baseQty += Math.max(0, Number(alloc.quantityBase) || 0);
            }
        } else {
            baseQty = Math.max(0, Number(it.quantity) || 0) * Math.max(1, Number(it.conversionRate) || 1);
        }

        if (baseQty > 0) {
            map[it.productId] = (map[it.productId] ?? 0) + baseQty;
        }

        if (allocs.length > 0) {
            for (const alloc of allocs) {
                const allocQty = Math.max(0, Number(alloc.quantityBase) || 0);
                if (alloc.branchStockId && allocQty > 0) {
                    const batchKey = `${it.productId}::${alloc.branchStockId}`;
                    map[batchKey] = (map[batchKey] ?? 0) + allocQty;
                }
            }
        } else if (it.batchId && baseQty > 0) {
            const batchKey = `${it.productId}::${it.batchId}`;
            map[batchKey] = (map[batchKey] ?? 0) + baseQty;
        }
    }
    return map;
};

/** Tạo chữ ký định danh trạng thái tab cần đồng bộ Hold lên BE (không phụ thuộc quantityOnHand để tránh vòng lặp). */
const buildHoldSyncSignature = (tab: OrderTab, branchId: string): string =>
    JSON.stringify([
        branchId,
        tab.name,
        tab.customer?.id && isValidGuid(tab.customer.id) ? tab.customer.id : '',
        tab.paymentMethod,
        tab.couponCode.trim(),
        tab.note.trim(),
        mapCartItemsToOrderDtos(tab.cart, false).map((i) => [i.productId, i.quantity, i.unitId || '', i.unitName, i.batchId || '', i.unitPrice, Math.round(i.discountAmount)]),
    ]);

/** Chuyển PosHoldOrderResponse từ BE thành OrderTab hiển thị trên POS (đồng bộ đa máy). */
const mapHoldOrderToTab = (
    hold: PosHoldOrderResponse,
    tabId: number,
    productsById: Map<string, Product>,
    customersList: Customer[]
): OrderTab => {
    const mappedCart: CartItem[] = [];
    for (const hItem of hold.items || []) {
        const prod = productsById.get(hItem.productId);
        if (!prod) continue;
        const matchedUnit =
            prod.unitPrices?.find(
                (u) =>
                    (hItem.unitName && u.unitName.trim().toLowerCase() === hItem.unitName.trim().toLowerCase()) ||
                    (hItem.conversionRate && Math.abs((u.conversionRate || 1) - hItem.conversionRate) < 1e-6)
            ) || prod.unitPrices?.find((u) => u.isBaseUnit);
        const unitName = matchedUnit?.unitName || hItem.unitName || prod.baseUnit;
        const conversionRate = matchedUnit?.conversionRate || hItem.conversionRate || 1;
        const batchId = hItem.batchId || undefined;
        const batchCode = batchId ? hItem.batchCode || undefined : undefined;
        const lineId = buildCartLineId(prod.id, batchId, matchedUnit?.unitId, unitName, Boolean(matchedUnit?.isBaseUnit) || conversionRate === 1);
        const qty = Math.max(0.01, Number(hItem.quantity) || 1);
        const unitPrice = Number(hItem.unitPrice) > 0 ? Number(hItem.unitPrice) : (matchedUnit?.price ?? prod.basePrice);
        const actualPrice = Number(hItem.actualPrice) >= 0 ? Number(hItem.actualPrice) : unitPrice;
        mappedCart.push({
            id: mappedCart.some((x) => x.id === lineId) ? `${lineId}_${hItem.id.slice(0, 6)}` : lineId,
            product: { ...prod, spec: '', batchId, batchCode },
            unit: unitName,
            unitId: matchedUnit?.unitId,
            conversionRate,
            quantity: qty,
            unitPrice,
            discountPerItem: Math.max(0, Math.round(unitPrice - actualPrice)),
            discountType: 'vnd',
            actualPrice,
            totalAmount: Math.round(actualPrice * qty),
            batchId,
            batchCode,
            isBelowCostApproved: false,
        });
    }
    const pmUpper = (hold.paymentMethod || 'CASH').toUpperCase();
    let paymentMethod: PaymentMethod = 'cash';
    if (pmUpper === 'BANK' || pmUpper === 'VIETQR') {
        paymentMethod = 'vietqr';
    } else if (pmUpper === 'CREDIT' || pmUpper === 'DEBT') {
        paymentMethod = 'debt';
    } else if (pmUpper === 'MIXED') {
        paymentMethod = 'mixed';
    }

    return {
        ...createEmptyOrderTab(tabId, hold.tabName || `Hóa đơn ${tabId}`),
        cart: mappedCart,
        customer: hold.customerId ? customersList.find((c) => c.id === hold.customerId) ?? null : null,
        couponCode: hold.appliedVoucherCode || '',
        note: hold.note || '',
        paymentMethod,
        holdOrderId: hold.id,
        heldQtyByKey: buildHeldQtyByKey(hold.items),
        createdAt: hold.updatedAt || new Date().toISOString(),
    };
};

/** Tạo một dòng giỏ hàng khởi tạo từ sản phẩm. */
const createInitialCartItem = (product: Product, quantity = 1, discountPerItem = 0): CartItem => {
    const actualPrice = Math.max(0, product.basePrice - discountPerItem);
    const baseUnitObj = product.unitPrices?.find((u) => u.isBaseUnit);
    return {
        id: product.id,
        product,
        unit: product.baseUnit,
        unitId: baseUnitObj?.unitId,
        quantity,
        unitPrice: product.basePrice,
        discountPerItem,
        discountType: 'vnd',
        actualPrice,
        totalAmount: actualPrice * quantity,
        isBelowCostApproved: false,
    };
};

/** Kiểm tra dòng giỏ hàng có cùng ĐVT với ĐVT đang chọn không. */
const isSameCartUnit = (item: CartItem, unitId?: string, unitName?: string): boolean => {
    if (item.unitId && unitId) return item.unitId === unitId;
    return item.unit.trim().toLowerCase() === (unitName || '').trim().toLowerCase();
};

/** Sinh ID duy nhất cho từng dòng trong giỏ hàng (theo sản phẩm, lô và ĐVT). */
export const buildCartLineId = (
    productId: string,
    batchId: string | undefined,
    unitId: string | undefined,
    unitName: string,
    isBaseUnit: boolean
): string => {
    const unitKey = unitId || unitName.trim().toLowerCase();
    if (batchId) return `${productId}_batch_${batchId}_u_${unitKey}`;
    if (!isBaseUnit) return `${productId}_u_${unitKey}`;
    return productId;
};

/** Thêm mới hoặc cộng dồn số lượng sản phẩm vào giỏ hàng POS (hỗ trợ số lẻ với sản phẩm sellRawByWeight). */
export const upsertCartItem = (
    cart: CartItem[],
    product: Product,
    quantityToAdd: number,
    batchId?: string,
    batchCode?: string,
    expiryDate?: string,
    discountPercent = 0,
    _unusedPackage?: unknown,
    availableQty?: number,
    selectedUnit?: PosUnitOption
): { nextCart: CartItem[]; targetId: string } => {
    const allowDecimal = Boolean(product.sellRawByWeight);
    let safeAddQty = 1;
    if (Number.isFinite(quantityToAdd) && quantityToAdd > 0) {
        if (allowDecimal) {
            safeAddQty = Math.max(0.01, Math.round(quantityToAdd * 1000) / 1000);
        } else {
            safeAddQty = Math.max(1, Math.floor(quantityToAdd));
        }
    }

    let effectiveDiscountPercent = 0;
    if (discountPercent > 0) {
        effectiveDiscountPercent = discountPercent;
    } else if (!batchId) {
        effectiveDiscountPercent = product.fefoDiscountPercent || 0;
    }

    const targetBatch = batchId ? batchCode || product.batchCode : undefined;
    const chosenUnitName = selectedUnit?.unitName || product.baseUnit;
    const chosenUnitId = selectedUnit?.unitId;
    const chosenConversionRate = selectedUnit?.conversionRate || 1;
    const chosenUnitPrice = selectedUnit ? selectedUnit.price : product.basePrice;
    const isBaseUnit = selectedUnit ? Boolean(selectedUnit.isBaseUnit) : true;

    const existingIndex = cart.findIndex(
        (item) =>
            item.product.id === product.id &&
            (item.batchId || null) === (batchId || null) &&
            isSameCartUnit(item, chosenUnitId, chosenUnitName)
    );

    if (existingIndex >= 0) {
        const nextCart = [...cart];
        const target = nextCart[existingIndex];
        const rawNewQty = target.quantity + safeAddQty;
        const newQty = allowDecimal
            ? Math.min(999, Math.round(rawNewQty * 1000) / 1000)
            : Math.min(999, Math.floor(rawNewQty));
        nextCart[existingIndex] = {
            ...target,
            quantity: newQty,
            totalAmount: Math.round(target.actualPrice * newQty),
        };
        return { nextCart, targetId: target.id };
    }

    const prodToInsert: Product = targetBatch
        ? { ...product, batchId, batchCode: targetBatch, expiryDate: expiryDate || product.expiryDate }
        : { ...product, batchId: undefined, batchCode: undefined, expiryDate: undefined };
    const lineId = buildCartLineId(product.id, batchId, chosenUnitId, chosenUnitName, isBaseUnit);
    const baseLine = createInitialCartItem(prodToInsert, safeAddQty, 0);
    const effectiveActualPrice = chosenUnitPrice * (1 - effectiveDiscountPercent / 100);
    const newItem: CartItem = {
        ...baseLine,
        id: lineId,
        batchId,
        batchCode: targetBatch,
        expiryDate: expiryDate || product.expiryDate,
        availableQty,
        fefoDiscountPercent: effectiveDiscountPercent,
        discountType: 'percent',
        discountPerItem: effectiveDiscountPercent,
        unit: selectedUnit ? chosenUnitName : baseLine.unit,
        unitId: selectedUnit ? chosenUnitId : baseLine.unitId,
        conversionRate: selectedUnit ? chosenConversionRate : baseLine.conversionRate,
        quantity: safeAddQty,
        unitPrice: chosenUnitPrice,
        actualPrice: effectiveActualPrice,
        totalAmount: Math.round(effectiveActualPrice * safeAddQty),
    };
    return { nextCart: [...cart, newItem], targetId: newItem.id };
};

/** Chuẩn hóa phân bổ thanh toán kết hợp (Tiền mặt / VietQR / Ghi nợ). */
export const computeNormalizedSplitPayments = (
    splitPayment: OrderTab['splitPayment'],
    targetTotal: number,
    isStoreOwner: boolean
): {
    splits: PaymentSplitItem[];
    cashTenderedForSplit: number;
    bankAmount: number;
    debtAmount: number;
} => {
    const rawCash = Math.max(0, Math.round(splitPayment?.cashAmount ?? 0));
    const rawBank = Math.max(0, Math.round(splitPayment?.bankAmount ?? 0));
    const rawDebt = isStoreOwner ? Math.max(0, Math.round(splitPayment?.debtAmount ?? 0)) : 0;
    const effectiveCash = Math.max(0, Math.min(rawCash, Math.max(0, targetTotal - rawBank - rawDebt)));
    const splits: PaymentSplitItem[] = [];
    if (effectiveCash > 0) splits.push({ method: 'CASH', amount: effectiveCash });
    if (rawBank > 0) splits.push({ method: 'BANK', amount: rawBank });
    if (rawDebt > 0) splits.push({ method: 'CREDIT', amount: rawDebt });
    return { splits, cashTenderedForSplit: rawCash, bankAmount: rawBank, debtAmount: rawDebt };
};

export const PosCheckoutPage: FC = () => {
    // ── 1. State & Ref ──────────────────────────────────────────────────────────
    const { user } = useAuthStore();
    const currentTenantId = user?.tenantId || 'tenant_mt_mart_01';
    const currentUserId = user?.id || 'anonymous';

    // Danh mục sản phẩm khởi tạo rỗng [], chỉ nạp từ /api/branches/{branchId}/products của chi nhánh đang chọn
    const [products, setProducts] = useState<Product[]>([]);
    const productsRef = useRef<Product[]>(products);
    productsRef.current = products;
    const [customers, setCustomers] = useState<Customer[]>([]);
    const customersRef = useRef<Customer[]>(customers);
    customersRef.current = customers;
    const prevLoadedBranchIdRef = useRef<string | null>(null);
    const syncedHoldSigByTabRef = useRef<Map<number, string>>(new Map());
    const holdSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const holdSyncInFlightRef = useRef<boolean>(false);
    const isCheckoutSubmittingRef = useRef<boolean>(false);
    /** Chặn gọi API sản phẩm với branchId mock/cũ trước khi load xong danh sách CN từ BE. */
    const [branchesReady, setBranchesReady] = useState(false);

    const navigate = useNavigate();
    const isStoreOwner = user?.role === 'STORE_OWNER' || user?.role === 'ADMIN';
    // [Mở ca / Đóng ca] State ca hiện tại, quyền trực ca HR và đóng/mở các modal ca làm việc
    const [currentShift, setCurrentShift] = useState<ShiftDetailResponse | null>(null);
    const [cashierEligibility, setCashierEligibility] = useState<CashierShiftEligibilityDto | null>(null);
    /** Cờ quyền mở ca POS của nhân viên (fallback về isAllowed nếu BE chưa trả field mới). */
    const canOpenShift = !cashierEligibility || (cashierEligibility.canOpenShift ?? cashierEligibility.isAllowed);
    /** Cờ quyền tạo đơn / bán hàng trong ca hiện tại. */
    const canSellInShift = !cashierEligibility || (cashierEligibility.canSell ?? cashierEligibility.isAllowed);
    /** Cờ quyền chốt/đóng ca (vẫn true khi ca vừa hết giờ để nhân viên kịp bàn giao). */
    const canCloseShift = !cashierEligibility || (cashierEligibility.canCloseShift ?? cashierEligibility.isAllowed);
    const isShiftClosing =
        !isStoreOwner &&
        (currentShift?.status === 'Closing' || currentShift?.status === 3);
    // [Mở ca] Trạng thái hiển thị modal mở ca làm việc
    const [isOpenShiftModalOpen, setIsOpenShiftModalOpen] = useState(false);
    const [isCashMovementModalOpen, setIsCashMovementModalOpen] = useState(false);
    // [Đóng ca] Trạng thái hiển thị modal chốt ca & bàn giao két
    const [isCloseShiftModalOpen, setIsCloseShiftModalOpen] = useState(false);
    /** Giờ kết ca (HH:mm) hiển thị trên banner nhắc sắp hết ca khi còn <= 15 phút. */
    const [shiftEndingSoonLabel, setShiftEndingSoonLabel] = useState<string | null>(null);
    const [ownerShiftMode, setOwnerShiftMode] = useState<OwnerShiftMode | null>(null);

    // Tab Đa đơn hàng (Multi-tab orders) được lưu trữ riêng biệt theo từng TenantId
    const [tabs, setTabs] = useState<OrderTab[]>(() => getInitialTabs(currentTenantId, currentUserId));
    const tabsRef = useRef(tabs);
    tabsRef.current = tabs;
    const [activeTabId, setActiveTabId] = useState<number>(() => getInitialActiveTabId(currentTenantId, currentUserId, tabs));
    const [toast, setToast] = useState<ToastState | null>(null);
    const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const [confirmDialog, setConfirmDialog] = useState<{
        title: string;
        message: string;
        confirmLabel?: string;
        variant?: 'danger' | 'warning' | 'primary';
        onConfirm: () => void;
    } | null>(null);
    const [isInventoryLookupOpen, setIsInventoryLookupOpen] = useState(false);
    const [inventoryLookupProduct, setInventoryLookupProduct] = useState<Product | null>(null);
    const [inventoryLookupCartItemId, setInventoryLookupCartItemId] = useState<string | null>(null);
    const [quickAddProductName, setQuickAddProductName] = useState<string | null>(null);
    const [quickStockInTarget, setQuickStockInTarget] = useState<Product | null>(null);
    const [quickStockInQty, setQuickStockInQty] = useState('10');
    const [quickStockInCost, setQuickStockInCost] = useState('');
    const [quickStockInExpiry, setQuickStockInExpiry] = useState('');
    const [quickStockInError, setQuickStockInError] = useState<string | null>(null);
    const [isQuickStockInSaving, setIsQuickStockInSaving] = useState(false);
    const [dbBranches, setDbBranches] = useState<Array<{ id: string; name: string; address?: string; phone?: string }>>([]);

    // Danh sách các chi nhánh có sẵn theo cửa hàng (chỉ dùng dữ liệu thật từ BE)
    const availableBranches = useMemo(() => dbBranches, [dbBranches]);

    // Khởi tạo chi nhánh: ưu tiên branchId user; không dùng GUID mock cứng (gây 404).
    const [activeBranch, setActiveBranch] = useState<{ id: string; name: string; address?: string; phone?: string }>(() => {
        if (user?.branchId && isValidGuid(user.branchId)) {
            return { id: user.branchId, name: 'Chi nhánh hiện tại' };
        }
        return { id: '', name: 'Đang tải chi nhánh...' };
    });

    // 1. Nạp danh sách chi nhánh & khách hàng thực tế từ Backend (không ghi đè khi người dùng đổi chi nhánh)
    // ── 2. Effects tải dữ liệu & đồng bộ ────────────────────────────────────────
    // Nạp danh sách chi nhánh & khách hàng thực tế từ Backend (không ghi đè khi người dùng đổi chi nhánh)
    useEffect(() => {
        let isMounted = true;
        const loadBranchesAndCustomers = async () => {
            try {
                const [branchList, summaries, apiCusts] = await Promise.all([
                    employeeApi.getBranches().catch(() => []),
                    storeProductApi.getStoreSummaries().catch(() => []),
                    posOrderApi.getAllCustomers().catch(() => []),
                ]);

                if (!isMounted) return;

                const normalizedBranches =
                    Array.isArray(branchList) && branchList.length > 0
                        ? branchList.map((b) => ({
                            id: b.id,
                            name: b.name,
                            address: b.address,
                            phone: b.phone,
                        }))
                        : Array.isArray(summaries) && summaries.length > 0
                            ? summaries.map((s) => ({
                                id: s.id,
                                name: s.name || s.code,
                                address: s.address,
                                phone: s.phone,
                            }))
                            : [];

                if (normalizedBranches.length > 0) {
                    setDbBranches(normalizedBranches);
                    setActiveBranch((prev) => {
                        if (!isStoreOwner && user?.branchId) {
                            const staffMatched = normalizedBranches.find((b) => b.id === user.branchId);
                            if (staffMatched) return staffMatched;
                        }
                        const existingSelected = normalizedBranches.find((b) => b.id === prev.id);
                        if (existingSelected) return existingSelected;
                        const preferred = user?.branchId
                            ? normalizedBranches.find((b) => b.id === user.branchId)
                            : null;
                        return preferred || normalizedBranches[0];
                    });
                } else {
                    setDbBranches([]);
                    setActiveBranch({ id: '', name: 'Chưa có chi nhánh' });
                }

                if (Array.isArray(apiCusts) && apiCusts.length > 0) {
                    setCustomers(apiCusts);
                } else {
                    setCustomers([]);
                }
            } catch {
                // Giữ nguyên state hiện tại nếu lỗi mạng tạm thời
            } finally {
                if (isMounted) setBranchesReady(true);
            }
        };

        setBranchesReady(false);
        loadBranchesAndCustomers();
        return () => {
            isMounted = false;
        };
    }, [currentTenantId, user?.branchId, isStoreOwner]);

    useEffect(() => {
        const refreshCustomerDebt = () => {
            posOrderApi.getAllCustomers().then((freshCustomers) => {
                setCustomers(freshCustomers);
                setTabs((previous) => previous.map((tab) => ({
                    ...tab,
                    customer: tab.customer
                        ? freshCustomers.find((customer) => customer.id === tab.customer?.id) ?? tab.customer
                        : null,
                })));
            }).catch(() => { });
        };
        window.addEventListener('mtgrms:customer-debt-changed', refreshCustomerDebt);
        return () => window.removeEventListener('mtgrms:customer-debt-changed', refreshCustomerDebt);
    }, []);

    const performBranchSwitch = (target: { id: string; name: string; address?: string; phone?: string }) => {
        setTabs((current) => current.map((tab) => ({
            ...tab,
            cart: [],
            customer: null,
            orderDiscountPercent: 0,
            couponCode: '',
            couponDiscount: 0,
            usePoints: false,
            note: '',
            paymentMethod: 'cash',
            cashTendered: 0,
        })));
        setGiftItems([]);
        setPendingPaymentOrder(null);
        setAppliedPromotionId(undefined);
        setAppliedPromotions([]);
        setAutoPromoDiscount(0);
        setVoucherDiscount(0);
        setSearchQuery('');
        setActiveBranch(target);
        showToast('Đã chuyển chi nhánh', 'info');
    };

    const handleSelectBranch = (branchId: string) => {
        const target = availableBranches.find((b: { id: string; name: string }) => b.id === branchId);
        if (target && target.id !== activeBranch.id) {
            const itemCount = tabsRef.current.reduce((sum, tab) => sum + tab.cart.length, 0);
            if (itemCount > 0) {
                setConfirmDialog({
                    title: 'Xác nhận chuyển chi nhánh',
                    message: `Giỏ hàng đang có ${itemCount} sản phẩm. Chuyển chi nhánh sẽ xóa giỏ hàng hiện tại. Tiếp tục?`,
                    confirmLabel: 'Chuyển chi nhánh',
                    variant: 'warning',
                    onConfirm: () => {
                        setConfirmDialog(null);
                        performBranchSwitch(target);
                    },
                });
                return;
            }
            performBranchSwitch(target);
        }
    };

    const showToast = (text: string, type: ToastState['type'] = 'success') => {
        if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
        setToast({ id: String(Date.now()), message: text, type });
        toastTimerRef.current = setTimeout(() => {
            setToast(null);
        }, 4000);
    };

    useEffect(() => () => {
        if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    }, []);

    // [Mở ca / Đóng ca] Kiểm tra ca đang mở, quyền trực ca HR và tự bật popup Mở ca khi đủ điều kiện
    const checkShiftStatus = useCallback(async (options?: { suppressAutoOpenModal?: boolean }) => {
        if (!activeBranch?.id || !isValidGuid(activeBranch.id)) return;
        try {
            if (isStoreOwner) {
                setCashierEligibility(null);
                setIsOpenShiftModalOpen(false);
                const shift = await posShiftApi.getCurrentShift(activeBranch.id);
                setCurrentShift(shift);

                const storageKey = `mtgrms_owner_shift_mode_${activeBranch.id}`;
                const savedMode = sessionStorage.getItem(storageKey) as OwnerShiftMode | null;

                if (shift && (shift.status === 'Open' || shift.status === 1)) {
                    setOwnerShiftMode(savedMode === 'shiftless' ? 'shiftless' : 'attach');
                } else {
                    // Chi nhánh không có ca mở -> mặc định bán riêng shiftless
                    setOwnerShiftMode('shiftless');
                }
                return;
            }

            let eligibility: CashierShiftEligibilityDto | null = null;
            try {
                eligibility = await posShiftApi.checkCashierEligibility(activeBranch.id);
                setCashierEligibility(eligibility);
            } catch (e) {
                console.warn('Lỗi kiểm tra lịch trực thu ngân:', e);
            }

            const shift = await posShiftApi.getCurrentShift(activeBranch.id);
            setCurrentShift(shift);

            if (!shift) {
                const allowOpen = !eligibility || (eligibility.canOpenShift ?? eligibility.isAllowed);
                setIsOpenShiftModalOpen(
                    allowOpen && !options?.suppressAutoOpenModal && !eligibility?.hasClosedShiftToday
                );
            } else {
                setIsOpenShiftModalOpen(false);
            }
        } catch {
            // fallback
        }
    }, [activeBranch?.id, isStoreOwner]);

    useEffect(() => {
        checkShiftStatus();
    }, [checkShiftStatus]);

    // Nhắc nhẹ nhân viên khi còn <= 15 phút tới giờ kết ca (tính theo giờ kết thúc đã cộng OT duyệt)
    useEffect(() => {
        if (isStoreOwner || !currentShift || !canSellInShift || !cashierEligibility?.effectiveEndAtVn) {
            setShiftEndingSoonLabel(null);
            return;
        }
        const endDate = new Date(cashierEligibility.effectiveEndAtVn);
        if (Number.isNaN(endDate.getTime())) {
            setShiftEndingSoonLabel(null);
            return;
        }

        const updateNotice = () => {
            const minsLeft = Math.ceil((endDate.getTime() - Date.now()) / 60000);
            if (minsLeft > 0 && minsLeft <= 15) {
                setShiftEndingSoonLabel(endDate.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }));
            } else {
                setShiftEndingSoonLabel(null);
            }
        };

        updateNotice();
        const timer = window.setInterval(updateNotice, 30000);
        return () => window.clearInterval(timer);
    }, [isStoreOwner, currentShift, canSellInShift, cashierEligibility?.effectiveEndAtVn]);

    // Khi chuyển đổi tài khoản (TenantId thay đổi) -> reset và nạp dữ liệu riêng của Tenant đó
    useEffect(() => {
        const freshTabs = getInitialTabs(currentTenantId, currentUserId);
        setTabs(freshTabs);
        setActiveTabId(getInitialActiveTabId(currentTenantId, currentUserId, freshTabs));
        setProducts([]);
        setCustomers([]);
        prevLoadedBranchIdRef.current = null;
    }, [currentTenantId, currentUserId]);

    // Tự động đồng bộ giỏ hàng và các hóa đơn vào localStorage theo TenantId
    useEffect(() => {
        try {
            localStorage.setItem(`mtgrms_pos_tabs_${getPosStorageScope(currentTenantId, currentUserId)}`, JSON.stringify(tabs));
        } catch (e) {
            console.warn('Failed to save POS tabs state:', e);
        }
    }, [tabs, currentTenantId, currentUserId]);

    useEffect(() => {
        try {
            localStorage.setItem(`mtgrms_pos_active_tab_${getPosStorageScope(currentTenantId, currentUserId)}`, activeTabId.toString());
        } catch (e) {
            console.warn('Failed to save POS active tab state:', e);
        }
    }, [activeTabId, currentTenantId, currentUserId]);

    // Chế độ bán hàng (Bán nhanh vs Bán thường)
    const [isCatalogModalOpen, setIsCatalogModalOpen] = useState(false);
    const [unitSelectContext, setUnitSelectContext] = useState<{
        product: Product;
        batchContext?: PosUnitSelectBatchContext;
    } | null>(null);
    const [searchQuery, setSearchQuery] = useState('');

    // Modals state
    const [isAddCustomerOpen, setIsAddCustomerOpen] = useState(false);
    const [isVietQrOpen, setIsVietQrOpen] = useState(false);
    type PendingOrderRecord = Awaited<ReturnType<typeof posOrderApi.createOrder>> & {
        qrExpiresAtMs?: number;
        qrAmount?: number;
        verificationMode?: 'SEPAY_AUTO' | 'MANUAL';
        shiftId?: string | null;
        branchId?: string;
    };
    const [pendingPaymentOrdersByTab, setPendingPaymentOrdersByTab] = useState<Record<number, PendingOrderRecord | null>>(() => {
        try {
            const saved = localStorage.getItem(`mtgrms_pos_pending_qr_${getPosStorageScope(currentTenantId, currentUserId)}`);
            if (saved) {
                const parsed = JSON.parse(saved);
                if (parsed && typeof parsed === 'object') {
                    const now = Date.now();
                    const cleaned: Record<number, PendingOrderRecord | null> = {};
                    for (const [k, v] of Object.entries(parsed)) {
                        const rec = v as PendingOrderRecord | null;
                        if (rec && rec.qrExpiresAtMs && rec.qrExpiresAtMs > now) {
                            cleaned[Number(k)] = rec;
                        }
                    }
                    return cleaned;
                }
            }
        } catch {
            // ignore
        }
        return {};
    });
    const [receiptData, setReceiptData] = useState<ReceiptData | null>(null);
    const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false);
    const [realtimePaymentEvent, setRealtimePaymentEvent] = useState<VietQrRealtimePaymentEvent | null>(null);

    useEffect(() => {
        try {
            localStorage.setItem(
                `mtgrms_pos_pending_qr_${getPosStorageScope(currentTenantId, currentUserId)}`,
                JSON.stringify(pendingPaymentOrdersByTab)
            );
        } catch {
            // ignore
        }
    }, [pendingPaymentOrdersByTab, currentTenantId, currentUserId]);

    // Khuyến mãi, Voucher & Tích điểm state
    const [loyaltyConfig, setLoyaltyConfig] = useState<LoyaltyConfigDto | null>(null);
    const [appliedPromotionId, setAppliedPromotionId] = useState<string | undefined>(undefined);
    const [appliedPromotions, setAppliedPromotions] = useState<string[]>([]);
    const [giftItems, setGiftItems] = useState<CartGiftItemDto[]>([]);
    const [autoPromoDiscount, setAutoPromoDiscount] = useState<number>(0);
    const [voucherDiscount, setVoucherDiscount] = useState<number>(0);
    const [couponStatusText, setCouponStatusText] = useState<string>('');
    const [isValidatingCoupon, setIsValidatingCoupon] = useState<boolean>(false);

    // Tab hiện tại & đơn chờ thanh toán VietQR riêng theo từng tab (cho phép ẩn tạm QR để bán đơn khác)
    const currentTab = tabs.find((t) => t.id === activeTabId) || tabs[0];
    const pendingPaymentOrder = pendingPaymentOrdersByTab[currentTab.id] ?? null;
    const effectiveHeldBonusByKey = useMemo<Record<string, number> | undefined>(() => {
        if (pendingPaymentOrder?.items?.length) {
            return buildHeldQtyByKey(pendingPaymentOrder.items);
        }
        return currentTab.heldQtyByKey;
    }, [pendingPaymentOrder, currentTab.heldQtyByKey]);
    const pendingPaymentOrdersByTabRef = useRef(pendingPaymentOrdersByTab);
    pendingPaymentOrdersByTabRef.current = pendingPaymentOrdersByTab;
    const setPendingPaymentOrder = (order: PendingOrderRecord | null, clearAll = false) => {
        if (clearAll) {
            setPendingPaymentOrdersByTab({});
            return;
        }
        setPendingPaymentOrdersByTab((prev) => ({ ...prev, [currentTab.id]: order }));
    };

    // Lắng nghe xác nhận tiền về (SignalR + polling dự phòng) cho các đơn VietQR đang chờ ở nền
    const bgNotifiedMilestoneRef = useRef<Map<string, number>>(new Map());
    const bgPaidOrderCodesRef = useRef<Set<string>>(new Set());
    const bgActiveBranchIdRef = useRef(activeBranch.id);
    const bgShowToastRef = useRef(showToast);
    bgActiveBranchIdRef.current = activeBranch.id;
    bgShowToastRef.current = showToast;

    const openQrOrderCode = isVietQrOpen ? pendingPaymentOrder?.orderCode : undefined;
    const openQrOrderCodeRef = useRef<string | undefined>(openQrOrderCode);
    openQrOrderCodeRef.current = openQrOrderCode;

    /** Tất cả các đơn VietQR tự động đang chờ thanh toán trên mọi tab (kể cả tab đang mở modal QR). */
    const allPendingVietQrOrders = useMemo(() => {
        const result: Array<{ tabId: number; orderCode: string; canonicalCode: string; qrAmount: number; finalAmount: number }> = [];
        for (const [rawTabId, entry] of Object.entries(pendingPaymentOrdersByTab)) {
            if (!entry?.orderCode || entry.verificationMode === 'MANUAL') continue;
            const canonicalCode = normalizeOrderCodeForVoice(entry.orderCode);
            if (!canonicalCode) continue;
            result.push({
                tabId: Number(rawTabId),
                orderCode: entry.orderCode,
                canonicalCode,
                qrAmount: entry.qrAmount ?? entry.finalAmount,
                finalAmount: entry.finalAmount,
            });
        }
        return result;
    }, [pendingPaymentOrdersByTab]);

    /** Các đơn VietQR đang chờ thanh toán ở nền (không phải modal đang mở) để phát loa & hiện toast. */
    const backgroundVietQrOrders = useMemo(() => {
        const openCanonical = openQrOrderCode ? normalizeOrderCodeForVoice(openQrOrderCode) : '';
        return allPendingVietQrOrders.filter((ord) => ord.canonicalCode !== openCanonical);
    }, [allPendingVietQrOrders, openQrOrderCode]);

    const allPendingOrderCodesRef = useRef<string[]>([]);
    allPendingOrderCodesRef.current = allPendingVietQrOrders.map((o) => o.orderCode);
    const backgroundVietQrOrdersRef = useRef(backgroundVietQrOrders);
    backgroundVietQrOrdersRef.current = backgroundVietQrOrders;

    const allPendingVietQrCodesKey = useMemo(
        () => allPendingVietQrOrders.map((o) => o.orderCode).sort().join('|'),
        [allPendingVietQrOrders]
    );
    const backgroundVietQrKey = useMemo(
        () => backgroundVietQrOrders.map((o) => `${o.tabId}:${o.orderCode}:${o.qrAmount}`).join('|'),
        [backgroundVietQrOrders]
    );

    /** Thông báo loa + toast cho đơn VietQR nhận tiền ở nền (có khử lặp theo tổng tiền thực nhận). */
    const notifyBackgroundPaymentUpdate = useCallback(
        (
            matched: { tabId: number; orderCode: string; canonicalCode: string; qrAmount: number; finalAmount: number },
            params: { amountReceived?: number; totalPaid: number; remainingAmount: number; isFullPayment: boolean }
        ) => {
            announcePaymentReceived({ orderCode: matched.orderCode, ...params });
            if (params.isFullPayment) {
                bgPaidOrderCodesRef.current.add(matched.canonicalCode);
            }

            const prevToastPaid = bgNotifiedMilestoneRef.current.get(matched.canonicalCode) ?? 0;
            if (params.totalPaid <= prevToastPaid) return;
            bgNotifiedMilestoneRef.current.set(matched.canonicalCode, params.totalPaid);

            const tabName = tabsRef.current.find((t) => t.id === matched.tabId)?.name || `Đơn ${matched.tabId}`;
            if (params.isFullPayment) {
                bgShowToastRef.current(
                    `Đã nhận đủ ${params.totalPaid.toLocaleString('vi-VN')} VNĐ chuyển khoản cho đơn ${matched.orderCode} (${tabName}). Mở lại tab để hoàn tất & in hóa đơn.`,
                    'success'
                );
            } else {
                const receivedDisplay = params.amountReceived || params.totalPaid;
                bgShowToastRef.current(
                    `Đơn ${matched.orderCode} (${tabName}) vừa nhận ${receivedDisplay.toLocaleString('vi-VN')} VNĐ, còn thiếu ${params.remainingAmount.toLocaleString('vi-VN')} VNĐ.`,
                    'warning'
                );
            }
        },
        []
    );

    /** Làm mới danh mục & tồn kho chi nhánh vào state products và toàn bộ tab đang mở (giữ nguyên heldQtyByKey). */
    const refreshBranchProducts = useCallback((branchId: string) => {
        if (!isValidGuid(branchId)) return;
        posOrderApi
            .getAllProducts(branchId)
            .then((fresh) => {
                if (!fresh) return;
                setProducts(fresh);
                const byId = new Map<string, Product>(fresh.map((p) => [p.id, p]));
                setTabs((prevTabs) =>
                    prevTabs.map((tab) =>
                        tab.cart.length === 0
                            ? tab
                            : {
                                ...tab,
                                cart: tab.cart.map((c) => {
                                    if (c.id.startsWith('manual-')) return c;
                                    const p = byId.get(c.matchedProductId || c.product.id);
                                    return p
                                        ? { ...c, product: { ...p, spec: '', batchId: c.batchId, batchCode: c.batchCode, expiryDate: c.expiryDate ?? p.expiryDate } }
                                        : c;
                                }),
                            }
                    )
                );
            })
            .catch(() => { });
    }, []);

    /** Nhả tab giữ hàng trên BE và làm mới tồn kho chi nhánh ngay lập tức. */
    const releaseHoldAndRefreshStock = useCallback(
        async (holdOrderId?: string) => {
            if (!holdOrderId) return;
            await posOrderApi.releaseHoldOrder(holdOrderId).catch(() => { });
            refreshBranchProducts(activeBranch.id);
        },
        [activeBranch.id, refreshBranchProducts]
    );

    // Một kết nối SignalR duy nhất cho màn POS: nghe đồng thời BranchStockUpdated & PaymentReceived (cả modal mở và tab nền)
    const posHubConnectionRef = useRef<HubConnection | null>(null);
    const joinedOrderGroupsRef = useRef<Set<string>>(new Set());

    useEffect(() => {
        if (!branchesReady || !isValidGuid(activeBranch.id)) return;
        const branchId = activeBranch.id;
        let disposed = false;
        let refreshTimer: ReturnType<typeof setTimeout> | null = null;

        const connection = new HubConnectionBuilder()
            .withUrl(resolveNotificationHubUrl(), { withCredentials: true })
            .withAutomaticReconnect()
            .configureLogging(LogLevel.Warning)
            .build();

        const joinedGroups = joinedOrderGroupsRef.current;
        posHubConnectionRef.current = connection;
        joinedGroups.clear();

        const syncJoinedOrderGroups = () => {
            if (disposed) return;
            for (const code of allPendingOrderCodesRef.current) {
                connection
                    .invoke('JoinOrderGroup', code)
                    .then(() => {
                        if (!disposed) joinedGroups.add(code);
                    })
                    .catch(() => { });
            }
        };

        connection.on('BranchStockUpdated', (payload?: { branchId?: string }) => {
            if (disposed || (payload?.branchId && payload.branchId.toLowerCase() !== branchId.toLowerCase())) return;
            if (refreshTimer) window.clearTimeout(refreshTimer);
            refreshTimer = window.setTimeout(async () => {
                if (disposed) return;
                refreshBranchProducts(branchId);

                // Nếu máy này đang mở tab giữ hàng (Hold Draft), đối chiếu nhanh với BE:
                // tab nào đã bị worker tự hủy sau 15 phút (hoặc chốt trên máy khác) sẽ tự đóng luôn không cần F5.
                const heldTabsOnScreen = tabsRef.current.filter(
                    (t) => Boolean(t.holdOrderId) && !pendingPaymentOrdersByTabRef.current[t.id]
                );
                if (heldTabsOnScreen.length === 0 || isCheckoutSubmittingRef.current || holdSyncInFlightRef.current) {
                    return;
                }

                const serverHolds = await posOrderApi.getHoldOrders(branchId).catch(() => null);
                if (
                    disposed ||
                    !serverHolds ||
                    bgActiveBranchIdRef.current !== branchId ||
                    isCheckoutSubmittingRef.current ||
                    holdSyncInFlightRef.current
                ) {
                    return;
                }

                const activeHoldIds = new Set(serverHolds.map((h) => h.id));
                const expiredTabs = tabsRef.current.filter(
                    (t) =>
                        Boolean(t.holdOrderId) &&
                        !pendingPaymentOrdersByTabRef.current[t.id] &&
                        !activeHoldIds.has(t.holdOrderId!)
                );
                if (expiredTabs.length === 0) return;

                const expiredTabIds = new Set(expiredTabs.map((t) => t.id));
                for (const t of expiredTabs) {
                    syncedHoldSigByTabRef.current.delete(t.id);
                }

                let nextTabsAfterPrune: OrderTab[] = [];
                setTabs((prev) => {
                    const remaining = prev.filter((t) => !expiredTabIds.has(t.id));
                    if (remaining.length > 0) {
                        nextTabsAfterPrune = remaining;
                    } else {
                        nextTabsAfterPrune = [createEmptyOrderTab(1, 'Hóa đơn 1')];
                    }
                    return nextTabsAfterPrune;
                });
                setActiveTabId((prevActive) => {
                    if (nextTabsAfterPrune.some((t) => t.id === prevActive)) {
                        return prevActive;
                    }
                    return nextTabsAfterPrune[0]?.id ?? 1;
                });

                const expiredNames = expiredTabs.map((t) => t.name).join(', ');
                bgShowToastRef.current(
                    `Tab giữ hàng (${expiredNames}) đã quá 15 phút hoặc đã được xử lý, hệ thống đã tự đóng và hoàn tồn kho.`,
                    'info'
                );
            }, 250);
        });

        connection.on(
            'PaymentReceived',
            (data: {
                orderCode?: string;
                branchId?: string;
                isFullPayment?: boolean;
                amountIn?: number;
                totalPaid?: number;
                expectedBankAmount?: number;
                remaining?: number;
                overpaidAmount?: number;
                finalAmount?: number;
            }) => {
                if (disposed || !data?.orderCode) return;
                if (
                    data.branchId &&
                    bgActiveBranchIdRef.current &&
                    data.branchId.toLowerCase() !== bgActiveBranchIdRef.current.toLowerCase()
                ) {
                    return;
                }

                const incomingCanonical = normalizeOrderCodeForVoice(data.orderCode);
                const openCode = openQrOrderCodeRef.current;
                if (openCode && normalizeOrderCodeForVoice(openCode) === incomingCanonical) {
                    setRealtimePaymentEvent({
                        orderCode: data.orderCode,
                        isFullPayment: Boolean(data.isFullPayment),
                        amountIn: data.amountIn,
                        totalPaid: data.totalPaid,
                        expectedBankAmount: data.expectedBankAmount,
                        remaining: data.remaining,
                        overpaidAmount: data.overpaidAmount,
                        receivedAtMs: Date.now(),
                    });
                    return;
                }

                const matched = backgroundVietQrOrdersRef.current.find((o) => o.canonicalCode === incomingCanonical);
                if (!matched) return;

                const isFull = Boolean(data.isFullPayment);
                const expectedBank = data.expectedBankAmount || matched.qrAmount || matched.finalAmount;
                const overpaid = Math.max(0, Number(data.overpaidAmount ?? 0));
                const totalPaid = data.totalPaid ?? (isFull ? expectedBank + overpaid : data.amountIn ?? 0);

                notifyBackgroundPaymentUpdate(matched, {
                    amountReceived: data.amountIn,
                    totalPaid,
                    remainingAmount: data.remaining ?? 0,
                    isFullPayment: isFull,
                });
            }
        );

        connection.onreconnected(() => {
            joinedGroups.clear();
            syncJoinedOrderGroups();
        });

        connection
            .start()
            .then(() => {
                syncJoinedOrderGroups();
            })
            .catch(() => { });

        return () => {
            disposed = true;
            if (refreshTimer) window.clearTimeout(refreshTimer);
            if (posHubConnectionRef.current === connection) {
                posHubConnectionRef.current = null;
            }
            joinedGroups.clear();
            void connection.stop().catch(() => { });
        };
    }, [activeBranch.id, branchesReady, refreshBranchProducts, notifyBackgroundPaymentUpdate]);

    // Đồng bộ tham gia / rời OrderGroup trên kết nối SignalR chung khi tạo hoặc đóng đơn VietQR
    useEffect(() => {
        const connection = posHubConnectionRef.current;
        if (!connection || connection.state !== 'Connected') return;

        const desired = new Set(allPendingOrderCodesRef.current);
        for (const code of desired) {
            if (!joinedOrderGroupsRef.current.has(code)) {
                connection
                    .invoke('JoinOrderGroup', code)
                    .then(() => joinedOrderGroupsRef.current.add(code))
                    .catch(() => { });
            }
        }
        for (const existingCode of Array.from(joinedOrderGroupsRef.current)) {
            if (!desired.has(existingCode)) {
                joinedOrderGroupsRef.current.delete(existingCode);
                connection.invoke('LeaveOrderGroup', existingCode).catch(() => { });
            }
        }
    }, [allPendingVietQrCodesKey]);

    // Polling dự phòng mỗi 3 giây cho các đơn VietQR đang chờ ở nền (phòng trường hợp mạng rớt SignalR tạm thời)
    useEffect(() => {
        if (backgroundVietQrOrders.length === 0) return;
        let disposed = false;

        const pollTimer = window.setInterval(async () => {
            if (disposed) return;
            for (const ord of backgroundVietQrOrdersRef.current) {
                if (bgPaidOrderCodesRef.current.has(ord.canonicalCode)) continue;
                try {
                    const statusData = await posOrderApi.checkOrderPaymentStatus(ord.orderCode);
                    if (disposed || !statusData) continue;
                    if (statusData.isPaid) {
                        const expected = statusData.expectedBankAmount || ord.qrAmount || ord.finalAmount;
                        const overpaid = Math.max(0, Number(statusData.overpaidAmount ?? 0));
                        notifyBackgroundPaymentUpdate(ord, {
                            totalPaid: expected + overpaid,
                            remainingAmount: 0,
                            isFullPayment: true,
                        });
                    } else if (statusData.paymentStatus === 'PARTIALLY_PAID' && (statusData.depositAmount || 0) > 0) {
                        notifyBackgroundPaymentUpdate(ord, {
                            totalPaid: statusData.depositAmount || 0,
                            remainingAmount: statusData.remainingAmount || 0,
                            isFullPayment: false,
                        });
                    }
                } catch {
                    // Bỏ qua lỗi mạng tạm thời
                }
            }
        }, 3000);

        return () => {
            disposed = true;
            window.clearInterval(pollTimer);
        };
    }, [backgroundVietQrKey, backgroundVietQrOrders.length, notifyBackgroundPaymentUpdate]);

    // Tìm tab đầu tiên có thay đổi giỏ hàng cần đồng bộ Hold lên BE (hỗ trợ chuyển tab nhanh không rớt hold)
    const unsyncedHoldTab = useMemo(() => {
        if (!branchesReady || !isValidGuid(activeBranch.id) || isReceiptModalOpen) return null;
        if (!isStoreOwner && !currentShift) return null;
        for (const tab of tabs) {
            if (pendingPaymentOrdersByTab[tab.id]) continue;
            const holdItems = mapCartItemsToOrderDtos(tab.cart, false);
            if (holdItems.length === 0 && !tab.holdOrderId) continue;

            // Bỏ qua nếu tab đang có dòng vượt tồn khả dụng (FE đã báo đỏ tại chỗ, tránh bắn request lỗi thừa lên BE)
            const tabViolations = getCartStockViolations(tab.cart, tab.heldQtyByKey);
            if (Object.keys(tabViolations).length > 0) continue;

            const sig = buildHoldSyncSignature(tab, activeBranch.id);
            if (syncedHoldSigByTabRef.current.get(tab.id) !== sig) {
                return { tab, sig, holdItems };
            }
        }
        return null;
    }, [tabs, activeBranch.id, branchesReady, isReceiptModalOpen, isStoreOwner, currentShift, pendingPaymentOrdersByTab]);

    // Tự động đồng bộ Hold Tab lên BE (debounce 400ms để gom thao tác bấm + / - liên tục):
    // - Nếu xóa hết mặt hàng trên tab đang giữ -> gọi DELETE nhả tồn kho ngay
    // - Nếu còn hàng -> gọi PUT giữ tồn (BE tự hoàn tồn cũ + trừ tồn mới theo FEFO/lô trong 1 transaction)
    // - Nếu máy khác nhanh tay lấy hết trước (race condition) -> BE rollback giữ nguyên bản Hold cũ,
    //   FE hiện cảnh báo và gọi lại danh sách Hold từ DB để tự trả giỏ về đúng số lượng đang được giữ.
    useEffect(() => {
        if (!unsyncedHoldTab || isCheckoutSubmittingRef.current) return;
        const { tab, sig, holdItems } = unsyncedHoldTab;
        const branchId = activeBranch.id;

        if (holdSyncTimerRef.current) window.clearTimeout(holdSyncTimerRef.current);
        holdSyncTimerRef.current = window.setTimeout(async () => {
            if (holdSyncInFlightRef.current || isCheckoutSubmittingRef.current || pendingPaymentOrdersByTabRef.current[tab.id]) return;

            holdSyncInFlightRef.current = true;
            try {
                if (holdItems.length === 0) {
                    if (tab.holdOrderId) await posOrderApi.releaseHoldOrder(tab.holdOrderId).catch(() => { });
                    syncedHoldSigByTabRef.current.delete(tab.id);
                    setTabs((prev) => prev.map((t) => (t.id === tab.id ? { ...t, holdOrderId: undefined, heldQtyByKey: undefined } : t)));
                    return;
                }

                const saved = await posOrderApi.saveHoldOrder({
                    holdOrderId: tab.holdOrderId || null,
                    branchId,
                    tabName: tab.name,
                    customerId: tab.customer?.id && isValidGuid(tab.customer.id) ? tab.customer.id : null,
                    paymentMethod: PAYMENT_METHOD_TO_BE[tab.paymentMethod],
                    couponCode: tab.couponCode.trim() || null,
                    note: tab.note.trim() || null,
                    items: holdItems,
                });
                syncedHoldSigByTabRef.current.set(tab.id, sig);
                setTabs((prev) =>
                    prev.map((t) => {
                        if (t.id !== tab.id) return t;
                        return {
                            ...t,
                            holdOrderId: saved ? saved.id : undefined,
                            heldQtyByKey: saved ? buildHeldQtyByKey(saved.items) : undefined,
                        };
                    })
                );
            } catch (err: unknown) {
                syncedHoldSigByTabRef.current.set(tab.id, sig);
                bgShowToastRef.current(extractPosApiError(err, 'Không đủ tồn kho khả dụng để giữ hàng cho đơn này.'), 'warning');

                // Nếu tab đã có Hold trên DB (BE vừa rollback bảo toàn số cũ) -> khôi phục lại giỏ khớp đúng bản Hold trên DB
                if (tab.holdOrderId) {
                    const [freshProducts, serverHolds] = await Promise.all([
                        posOrderApi.getAllProducts(branchId).catch((): Product[] | null => null),
                        posOrderApi.getHoldOrders(branchId).catch((): PosHoldOrderResponse[] => []),
                    ]);
                    if (bgActiveBranchIdRef.current !== branchId) return;

                    const restoredHold = serverHolds.find((h) => h.id === tab.holdOrderId);
                    if (restoredHold) {
                        const productPool = freshProducts ?? productsRef.current;
                        const byId = new Map<string, Product>(productPool.map((p) => [p.id, p]));
                        const restoredTab = mapHoldOrderToTab(restoredHold, tab.id, byId, customersRef.current);
                        const manualLines = tab.cart.filter((c) => c.id.startsWith('manual-'));
                        if (manualLines.length > 0) {
                            restoredTab.cart = [...restoredTab.cart, ...manualLines];
                        }
                        syncedHoldSigByTabRef.current.set(tab.id, buildHoldSyncSignature(restoredTab, branchId));
                        setTabs((prev) => prev.map((t) => (t.id === tab.id ? restoredTab : t)));
                    } else {
                        // Bản Hold đã hết hạn 15 phút trên DB -> gỡ holdOrderId để FE hiển thị đúng trạng thái vượt tồn
                        setTabs((prev) =>
                            prev.map((t) => (t.id === tab.id ? { ...t, holdOrderId: undefined, heldQtyByKey: undefined } : t))
                        );
                    }
                }
            } finally {
                holdSyncInFlightRef.current = false;
                refreshBranchProducts(branchId);
            }
        }, 400);

        return () => {
            if (holdSyncTimerRef.current) {
                window.clearTimeout(holdSyncTimerRef.current);
                holdSyncTimerRef.current = null;
            }
        };
    }, [unsyncedHoldTab, activeBranch.id, refreshBranchProducts]);

    // Danh mục lọc được lấy từ sản phẩm kinh doanh tại chi nhánh đang chọn.
    const branchCategories = useMemo(() => {
        const categoryMap = new Map<string, { name: string; count: number }>();

        for (const product of products) {
            const categoryId = product.category?.trim() || 'uncategorized';
            const categoryName = product.categoryName?.trim() || product.category?.trim() || 'Chưa phân loại';
            const existing = categoryMap.get(categoryId);
            if (existing) {
                existing.count += 1;
            } else {
                categoryMap.set(categoryId, { name: categoryName, count: 1 });
            }
        }

        return [
            { id: 'all', name: 'Tất cả', count: products.length },
            ...Array.from(categoryMap, ([id, category]) => ({ id, ...category })),
        ];
    }, [products]);

    // 2. Nạp danh mục sản phẩm thuộc ĐÚNG chi nhánh đang chọn (/api/branches/{branchId}/products)
    useEffect(() => {
        if (!branchesReady) {
            return;
        }
        if (!isValidGuid(activeBranch.id)) {
            setProducts([]);
            return;
        }
        // Chỉ gọi API khi branchId thuộc danh sách CN thật từ BE (tránh 404 GUID mock/cũ).
        if (dbBranches.length > 0 && !dbBranches.some((b) => b.id === activeBranch.id)) {
            setProducts([]);
            return;
        }

        const abortController = new AbortController();
        let isCancelled = false;
        setProducts([]);

        const loadBranchCatalog = async () => {
            try {
                const [apiProducts, serverHolds] = await Promise.all([
                    posOrderApi.getAllProducts(activeBranch.id, abortController.signal),
                    posOrderApi.getHoldOrders(activeBranch.id, abortController.signal).catch((): PosHoldOrderResponse[] => []),
                ]);
                if (isCancelled || abortController.signal.aborted) return;

                setProducts(apiProducts);

                const byId = new Map<string, Product>(apiProducts.map((p) => [p.id, p]));
                const isBranchSwitch = Boolean(
                    prevLoadedBranchIdRef.current && prevLoadedBranchIdRef.current !== activeBranch.id
                );
                const removedCount = tabsRef.current.reduce((acc, tab) => acc + tab.cart.length, 0);
                const serverHoldById = new Map<string, PosHoldOrderResponse>(serverHolds.map((h) => [h.id, h]));

                if (isBranchSwitch) {
                    syncedHoldSigByTabRef.current.clear();
                    const nextTabs = serverHolds.length > 0
                        ? serverHolds.map((h, idx) => mapHoldOrderToTab(h, idx + 1, byId, customersRef.current))
                        : [createEmptyOrderTab(1, 'Hóa đơn 1')];
                    for (const t of nextTabs) {
                        if (t.holdOrderId) {
                            syncedHoldSigByTabRef.current.set(t.id, buildHoldSyncSignature(t, activeBranch.id));
                        }
                    }
                    setTabs(nextTabs);
                    setActiveTabId(nextTabs[0].id);
                } else {
                    setTabs((prevTabs) => {
                        const matchedHoldIds = new Set<string>();
                        const hydratedLocal: OrderTab[] = [];

                        for (const tab of prevTabs) {
                            // Tab đang gắn với HoldOrder trên BE
                            if (tab.holdOrderId) {
                                const serverHold = serverHoldById.get(tab.holdOrderId);
                                if (serverHold) {
                                    matchedHoldIds.add(serverHold.id);
                                    const hydrated = mapHoldOrderToTab(serverHold, tab.id, byId, customersRef.current);
                                    syncedHoldSigByTabRef.current.set(hydrated.id, buildHoldSyncSignature(hydrated, activeBranch.id));
                                    hydratedLocal.push(hydrated);
                                }
                                // Nếu holdOrderId không còn trên BE (đã hết hạn 15 phút hoặc đã chốt trên máy khác) -> bỏ tab cũ
                                continue;
                            }

                            const nextCart: CartItem[] = [];
                            for (const cartItem of tab.cart) {
                                if (cartItem.id.startsWith('manual-')) {
                                    nextCart.push(cartItem);
                                    continue;
                                }
                                const fresh = byId.get(cartItem.product.id);
                                if (!fresh) continue;
                                const matchedUnit =
                                    fresh.unitPrices?.find(
                                        (u) => (cartItem.unitId && u.unitId === cartItem.unitId) || u.unitName === cartItem.unit
                                    ) || fresh.unitPrices?.find((u) => u.isBaseUnit);
                                const nextUnitPrice = matchedUnit ? matchedUnit.price : fresh.basePrice;
                                const discountVnd =
                                    cartItem.discountType === 'vnd'
                                        ? cartItem.discountPerItem
                                        : Math.round((nextUnitPrice * cartItem.discountPerItem) / 100);
                                const nextActualPrice = Math.max(0, nextUnitPrice - discountVnd);

                                nextCart.push({
                                    ...cartItem,
                                    product: { ...fresh, spec: '' },
                                    unit: matchedUnit ? matchedUnit.unitName : fresh.baseUnit,
                                    unitId: matchedUnit?.unitId ?? cartItem.unitId,
                                    conversionRate: matchedUnit?.conversionRate ?? cartItem.conversionRate ?? 1,
                                    unitPrice: nextUnitPrice,
                                    actualPrice: nextActualPrice,
                                    totalAmount: nextActualPrice * cartItem.quantity,
                                });
                            }

                            hydratedLocal.push({
                                ...tab,
                                cart: nextCart,
                                heldQtyByKey: undefined,
                            });
                        }

                        // Bổ sung các Hold Tab từ máy khác (chưa có trong localStorage máy này)
                        const unmatchedServerHolds = serverHolds.filter((h) => !matchedHoldIds.has(h.id));
                        const hasOnlyEmptyLocal =
                            hydratedLocal.length > 0 &&
                            hydratedLocal.every(
                                (t) => t.cart.length === 0 && !pendingPaymentOrdersByTabRef.current[t.id]
                            );

                        const baseList = hasOnlyEmptyLocal && unmatchedServerHolds.length > 0 ? [] : hydratedLocal;
                        let nextTabId = baseList.reduce((maxId, t) => Math.max(maxId, t.id), 0);
                        for (const serverHold of unmatchedServerHolds) {
                            nextTabId += 1;
                            const hydrated = mapHoldOrderToTab(serverHold, nextTabId, byId, customersRef.current);
                            syncedHoldSigByTabRef.current.set(hydrated.id, buildHoldSyncSignature(hydrated, activeBranch.id));
                            baseList.push(hydrated);
                        }

                        return baseList.length > 0 ? baseList : [createEmptyOrderTab(1, 'Hóa đơn 1')];
                    });
                }

                setGiftItems((prev) => isBranchSwitch ? [] : prev.filter((g) => byId.has(g.productId)));
                if (isBranchSwitch) {
                    setPendingPaymentOrder(null);
                    setAppliedPromotionId(undefined);
                    setAppliedPromotions([]);
                    setAutoPromoDiscount(0);
                    setVoucherDiscount(0);
                }

                if (isBranchSwitch && removedCount > 0) {
                    showToast(
                        `Đã xóa ${removedCount} sản phẩm của chi nhánh cũ khỏi giỏ hàng.`,
                        'info'
                    );
                }

                prevLoadedBranchIdRef.current = activeBranch.id;
            } catch (err: unknown) {
                const errInfo = err as { name?: string; code?: string };
                if (
                    isCancelled ||
                    abortController.signal.aborted ||
                    errInfo?.name === 'CanceledError' ||
                    errInfo?.name === 'AbortError' ||
                    errInfo?.code === 'ERR_CANCELED'
                ) {
                    return;
                }
                console.error('Lỗi tải danh mục sản phẩm chi nhánh:', err);
                showToast(
                    extractPosApiError(err, 'Không thể tải danh mục sản phẩm của chi nhánh'),
                    'error'
                );
            }
        };

        loadBranchCatalog();
        return () => {
            isCancelled = true;
            abortController.abort();
        };
    }, [activeBranch.id, activeBranch.name, currentTenantId, branchesReady, dbBranches]);

    // Helper cập nhật Tab hiện tại
    const updateCurrentTab = (updater: Partial<OrderTab>) => {
        setTabs((prev) =>
            prev.map((tab) => (tab.id === activeTabId ? { ...tab, ...updater } : tab))
        );
    };

    // Hook lắng nghe máy quét mã vạch USB HID phần cứng
    useBarcodeScanner({
        onScan: async (barcode) => {
            const trimmedBarcode = barcode.trim();
            const code = trimmedBarcode.toLowerCase();
            // Luôn xóa dữ liệu ô tìm kiếm/barcode trước đó ngay khi nhận lượt quét mới
            setSearchQuery('');
            if (!trimmedBarcode) return;
            // 1. Tìm trong danh sách sản phẩm hiện tại của chi nhánh
            const found = products.find(
                (p) =>
                    p.barcode?.toLowerCase() === code ||
                    p.sku?.toLowerCase() === code
            );

            if (found) {
                handleAddToCart(found);
                return;
            }

            // 2. Tra cứu API danh mục riêng của chi nhánh hiện tại (/branches/{branchId}/products)
            if (isValidGuid(activeBranch.id)) {
                try {
                    const branchMatches = await posOrderApi.searchBranchProducts(activeBranch.id, trimmedBarcode);
                    const matched = branchMatches.find(
                        (p) => p.barcode?.toLowerCase() === code || p.sku?.toLowerCase() === code
                    );
                    if (matched) {
                        setProducts((prev) => (prev.some((x) => x.id === matched.id) ? prev : [...prev, matched]));
                        handleAddToCart(matched);
                        return;
                    }
                } catch {
                    // ignore and show branch-scoped message below
                }
            }

            setQuickAddProductName(trimmedBarcode);
            showToast(
                `Chưa có mã "${trimmedBarcode}" tại ${activeBranch.name} — mở tạo nhanh sản phẩm.`,
                'info'
            );
        },
    });

    // Tab management
    // ── 3. Thao tác Tab & Giỏ hàng ──────────────────────────────────────────────
    /** Tạo thêm tab hóa đơn mới. */
    const handleAddTab = () => {
        const newId = (tabs[tabs.length - 1]?.id || 0) + 1;
        const newTab: OrderTab = {
            id: newId,
            name: `Hóa đơn ${newId}`,
            cart: [],
            customer: null,
            orderDiscountPercent: 0,
            couponCode: '',
            couponDiscount: 0,
            usePoints: false,
            note: '',
            paymentMethod: 'cash',
            cashTendered: 0,
            createdAt: new Date().toISOString(),
        };
        setTabs((prev) => [...prev, newTab]);
        setActiveTabId(newId);
    };

    /** Đóng tab đơn hàng hiện tại (nếu chỉ còn 1 tab thì hỏi xác nhận làm mới giỏ hàng); tự động nhả tồn Hold trên BE. */
    const handleCloseTab = (id: number) => {
        if (tabs.length <= 1) {
            if (currentTab.cart.length > 0) {
                setConfirmDialog({
                    title: 'Làm mới đơn hàng',
                    message: 'Bạn có muốn làm mới và xóa toàn bộ mặt hàng trong đơn này không?',
                    confirmLabel: 'Xóa giỏ hàng',
                    variant: 'danger',
                    onConfirm: () => {
                        setConfirmDialog(null);
                        const holdIdToRelease = currentTab.holdOrderId;
                        syncedHoldSigByTabRef.current.delete(currentTab.id);
                        updateCurrentTab({
                            cart: [],
                            customer: null,
                            orderDiscountPercent: 0,
                            couponCode: '',
                            note: '',
                            cashTendered: 0,
                            holdOrderId: undefined,
                            heldQtyByKey: undefined,
                        });
                        if (holdIdToRelease) {
                            void releaseHoldAndRefreshStock(holdIdToRelease);
                        }
                    },
                });
            }
            return;
        }
        const closingTab = tabs.find((t) => t.id === id);
        if (closingTab?.holdOrderId) {
            syncedHoldSigByTabRef.current.delete(id);
            void releaseHoldAndRefreshStock(closingTab.holdOrderId);
        }
        const remaining = tabs.filter((t) => t.id !== id);
        setTabs(remaining);
        if (activeTabId === id) {
            setActiveTabId(remaining[0].id);
        }
    };

    /** Thêm 1 sản phẩm (hoặc đúng 1 lô/ĐVT) vào giỏ hàng; chặn thêm nếu tồn kho bằng 0 hoặc vượt tồn khả dụng. */
    const handleAddToCart = (
        product: Product,
        batchId?: string,
        batchCode?: string,
        expiryDate?: string,
        discountPercent = 0,
        _unusedPackage?: unknown,
        availableQty?: number,
        selectedUnit?: PosUnitOption,
        quantity = 1
    ): boolean => {
        const heldProdBonus = Math.max(0, Number(effectiveHeldBonusByKey?.[product.id]) || 0);
        const heldBatchBonus = batchId
            ? Math.max(0, Number(effectiveHeldBonusByKey?.[`${product.id}::${batchId}`]) || 0)
            : 0;
        const effectiveBatchAvail = availableQty !== undefined ? availableQty + heldBatchBonus : undefined;
        const effectiveProdAvail = product.quantityOnHand + heldProdBonus;
        if ((batchId && effectiveBatchAvail !== undefined && effectiveBatchAvail <= 0) || (!batchId && effectiveProdAvail <= 0)) {
            if (!batchId && isValidGuid(product.id)) {
                setQuickStockInTarget(product);
                setQuickStockInQty(product.sellRawByWeight ? '1' : '10');
                setQuickStockInCost(product.costPrice > 0 ? String(product.costPrice) : '');
                setQuickStockInExpiry('');
                setQuickStockInError(null);
            }
            showToast(`Sản phẩm "${product.name}" đã hết tồn (không cho bán âm). Hãy nhập nhanh tồn kho để bán ngay.`, 'warning');
            return false;
        }
        if (!isStoreOwner && !currentShift) {
            showToast('Quầy bán hàng hiện chưa có ca làm việc nào đang mở. Vui lòng mở ca làm việc và kiểm đếm tiền đầu ca trước khi bán hàng!', 'warning');
            setIsOpenShiftModalOpen(true);
            return false;
        }

        let resolvedUnit = selectedUnit;
        if (!resolvedUnit) {
            const unitOptions = getProductUnitOptions(product);
            resolvedUnit = unitOptions.find((u) => u.isBaseUnit) ?? unitOptions[0];
        }

        const { nextCart, targetId } = upsertCartItem(
            currentTab.cart,
            product,
            quantity,
            batchId,
            batchCode,
            expiryDate,
            discountPercent,
            undefined,
            availableQty,
            resolvedUnit
        );
        const violations = getCartStockViolations(nextCart, effectiveHeldBonusByKey);
        if (violations[targetId]) {
            showToast(violations[targetId].message, 'error');
            return false;
        }
        updateCurrentTab({ cart: nextCart });
        return true;
    };

    const handleAddMultipleUnitsToCart = (
        product: Product,
        selections: PosUnitQuantitySelection[],
        batchContext?: PosUnitSelectBatchContext
    ): boolean => {
        const validSelections = selections.filter((s) => s.quantity > 0);
        if (validSelections.length === 0) return false;
        if (!isStoreOwner && !currentShift) {
            showToast('Quầy bán hàng hiện chưa có ca làm việc nào đang mở. Vui lòng mở ca làm việc và kiểm đếm tiền đầu ca trước khi bán hàng!', 'warning');
            setIsOpenShiftModalOpen(true);
            return false;
        }

        let proposedCart = [...currentTab.cart];
        const touchedIds: string[] = [];
        for (const sel of validSelections) {
            const { nextCart, targetId } = upsertCartItem(
                proposedCart,
                product,
                sel.quantity,
                batchContext?.batchId,
                batchContext?.batchCode,
                batchContext?.expiryDate,
                batchContext?.discountPercent || 0,
                undefined,
                batchContext?.availableQty,
                sel.unit
            );
            proposedCart = nextCart;
            touchedIds.push(targetId);
        }

        const violations = getCartStockViolations(proposedCart, effectiveHeldBonusByKey);
        const firstViolation = touchedIds.map((id) => violations[id]).find(Boolean);
        if (firstViolation) {
            showToast(firstViolation.message, 'error');
            return false;
        }

        updateCurrentTab({ cart: proposedCart });
        const summaryText = validSelections
            .map((s) => `${s.quantity} ${s.unit.unitName.replace(/\s*\([^)]*\)/g, '').trim()}`)
            .join(' + ');
        showToast(
            batchContext?.batchCode
                ? `Đã thêm "${product.name}" (${summaryText}) từ lô ${batchContext.batchCode}`
                : `Đã thêm "${product.name}" (${summaryText}) vào đơn hàng`,
            'success'
        );
        return true;
    };

    /** Cập nhật số lượng dòng hàng trong giỏ; nếu vượt tồn khả dụng thì báo lỗi và chốt về mức tối đa hợp lệ. */
    const handleUpdateQuantity = (id: string, quantity: number) => {
        const updatedCart = currentTab.cart.map((item) => {
            if (item.id !== id) return item;
            const allowDecimal = Boolean(item.product.sellRawByWeight);
            let safeQuantity = 1;
            if (Number.isFinite(quantity) && quantity > 0) {
                if (allowDecimal) {
                    safeQuantity = Math.min(999, Math.max(0.01, Math.round(quantity * 1000) / 1000));
                } else {
                    safeQuantity = Math.min(999, Math.max(1, Math.floor(quantity)));
                }
            }
            return {
                ...item,
                quantity: safeQuantity,
                totalAmount: Math.round(item.actualPrice * safeQuantity),
            };
        });

        const violations = getCartStockViolations(updatedCart, effectiveHeldBonusByKey);
        const lineViolation = violations[id];
        if (lineViolation) {
            showToast(lineViolation.message, 'error');

            // Nếu còn tồn khả dụng (> 0), tự chốt về đúng mức tối đa để không nhảy số vượt tồn
            // và không bắn thêm request PUT hold-orders lỗi thừa lên BE.
            if (lineViolation.maxUnitsForLine > 0) {
                const clampedCart = updatedCart.map((item) => {
                    if (item.id !== id) return item;
                    const maxQty = lineViolation.maxUnitsForLine;
                    return {
                        ...item,
                        quantity: maxQty,
                        totalAmount: Math.round(item.actualPrice * maxQty),
                    };
                });
                updateCurrentTab({ cart: clampedCart });
                return;
            }
        }

        updateCurrentTab({ cart: updatedCart });
    };

    /** Xóa 1 dòng sản phẩm khỏi giỏ hàng theo mã dòng. */
    const handleRemoveItem = (id: string) => {
        const updatedCart = currentTab.cart.filter((item) => item.id !== id);
        updateCurrentTab({ cart: updatedCart });
    };

    /** Nhân đôi dòng hàng để bán thêm một đơn vị tính khác trên cùng sản phẩm/lô. */
    const handleDuplicateCartLine = (sourceItem: CartItem) => {
        if (sourceItem.id.startsWith('manual-')) return;
        const allUnits = getProductUnitOptions(sourceItem.product);
        const usedUnitsOnSameBatch = currentTab.cart.filter(
            (it) =>
                it.product.id === sourceItem.product.id &&
                (it.batchId || null) === (sourceItem.batchId || null)
        );
        const unusedUnit = allUnits.find(
            (u) => !usedUnitsOnSameBatch.some((it) => isSameCartUnit(it, u.unitId, u.unitName))
        );
        const chosenUnit = unusedUnit || allUnits.find((u) => isSameCartUnit(sourceItem, u.unitId, u.unitName));

        const unitName = chosenUnit?.unitName || sourceItem.unit;
        const unitId = chosenUnit?.unitId ?? sourceItem.unitId;
        const conversionRate = Number(chosenUnit?.conversionRate) > 0 ? Number(chosenUnit!.conversionRate) : (sourceItem.conversionRate || 1);
        const unitPrice = chosenUnit ? chosenUnit.price : sourceItem.unitPrice;
        const isBaseUnit = chosenUnit ? Boolean(chosenUnit.isBaseUnit) : conversionRate === 1;
        const fefoPercent = sourceItem.fefoDiscountPercent || 0;
        const actualPrice = Math.max(0, unitPrice * (1 - fefoPercent / 100));

        const naturalId = buildCartLineId(sourceItem.product.id, sourceItem.batchId, unitId, unitName, isBaseUnit);
        const newId = currentTab.cart.some((it) => it.id === naturalId)
            ? `${naturalId}_line_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`
            : naturalId;

        const newItem: CartItem = {
            ...sourceItem,
            id: newId,
            unit: unitName,
            unitId,
            conversionRate,
            quantity: 1,
            unitPrice,
            discountType: 'percent',
            discountPerItem: fefoPercent,
            actualPrice,
            totalAmount: actualPrice,
            isBelowCostApproved: false,
        };

        const sourceIdx = currentTab.cart.findIndex((it) => it.id === sourceItem.id);
        const nextCart =
            sourceIdx >= 0
                ? [
                    ...currentTab.cart.slice(0, sourceIdx + 1),
                    newItem,
                    ...currentTab.cart.slice(sourceIdx + 1),
                ]
                : [...currentTab.cart, newItem];

        const violations = getCartStockViolations(nextCart, effectiveHeldBonusByKey);
        if (violations[newId]) {
            showToast(violations[newId].message, 'error');
        }
        updateCurrentTab({ cart: nextCart });
    };

    /** Gỡ lô đã chọn đích danh trên dòng hàng để quay về cơ chế xuất tự động FEFO. */
    const handleClearItemBatch = (id: string) => {
        const updatedCart = currentTab.cart.map((item) => {
            if (item.id !== id) return item;
            const defaultDiscount = item.product.fefoDiscountPercent || 0;
            const nextActualPrice = item.unitPrice * (1 - defaultDiscount / 100);
            return {
                ...item,
                batchId: undefined,
                batchCode: undefined,
                expiryDate: undefined,
                availableQty: undefined,
                fefoDiscountPercent: defaultDiscount,
                discountType: 'percent' as const,
                discountPerItem: defaultDiscount,
                actualPrice: nextActualPrice,
                totalAmount: nextActualPrice * item.quantity,
                product: {
                    ...item.product,
                    batchId: undefined,
                    batchCode: undefined,
                    expiryDate: undefined,
                },
            };
        });
        updateCurrentTab({ cart: updatedCart });
    };

    /** Đổi đơn vị tính (Lon/Thùng...) cho 1 dòng hàng và tính lại đơn giá, hệ số quy đổi cùng cảnh báo tồn. */
    const handleUpdateItemUnit = (id: string, unitName: string, price: number, unitId?: string) => {
        const sourceItem = currentTab.cart.find((item) => item.id === id);
        if (!sourceItem) return;

        const matchedUnit = sourceItem.product.unitPrices?.find(
            (u) => (unitId && u.unitId === unitId) || u.unitName === unitName
        );
        const nextConversionRate =
            Number(matchedUnit?.conversionRate) > 0 ? Number(matchedUnit!.conversionRate) : 1;
        const isBaseUnit = Boolean(matchedUnit?.isBaseUnit) || nextConversionRate === 1;

        const naturalNextId = buildCartLineId(
            sourceItem.product.id,
            sourceItem.batchId,
            unitId,
            unitName,
            isBaseUnit
        );
        const hasIdCollision = currentTab.cart.some((item) => item.id !== id && item.id === naturalNextId);
        const nextId = hasIdCollision ? id : naturalNextId;

        const updatedCart = currentTab.cart.map((item) => {
            if (item.id === id) {
                const discountVnd =
                    item.discountType === 'vnd'
                        ? item.discountPerItem
                        : Math.round((price * item.discountPerItem) / 100);
                const actualPrice = Math.max(0, price - discountVnd);
                return {
                    ...item,
                    id: nextId,
                    unit: unitName,
                    unitId,
                    conversionRate: nextConversionRate,
                    unitPrice: price,
                    actualPrice,
                    totalAmount: actualPrice * item.quantity,
                };
            }
            return item;
        });

        const violations = getCartStockViolations(updatedCart, effectiveHeldBonusByKey);
        if (violations[nextId]) {
            showToast(violations[nextId].message, 'error');
        }
        updateCurrentTab({ cart: updatedCart });
    };

    /** Xử lý nhấn Enter/quét mã vạch ở thanh tìm kiếm; nếu mã chưa có tại chi nhánh thì mở ngay Thêm nhanh hàng hóa. */
    const handleBarcodeSubmit = async () => {
        if (!searchQuery.trim()) return;
        const query = searchQuery.trim().toLowerCase();

        // 1. Kiểm tra chính xác Barcode hoặc SKU
        const exactMatch = products.find(
            (p) => p.barcode.toLowerCase() === query || p.sku.toLowerCase() === query
        );
        if (exactMatch) {
            handleAddToCart(exactMatch);
            setSearchQuery('');
            return;
        }

        // 2. Tìm danh sách sản phẩm khớp tên
        const matches = products.filter((p) => p.name.toLowerCase().includes(query));
        if (matches.length === 1) {
            handleAddToCart(matches[0]);
            setSearchQuery('');
            return;
        }

        // 3. Nhiều kết quả → giữ dropdown để chọn
        if (matches.length > 1) {
            return;
        }

        const rawKeyword = searchQuery.trim();
        setSearchQuery('');
        // Nếu mã vừa quét/nhập chưa có trong chi nhánh -> mở ngay form Thêm nhanh hàng hóa & tự gợi ý theo mã
        showToast(`Mã hàng "${rawKeyword}" chưa có tại chi nhánh — mở Thêm nhanh hàng hóa.`, 'info');
        setQuickAddProductName(rawKeyword);
    };

    // Tải cấu hình tích điểm thành viên từ Backend
    useEffect(() => {
        promotionApi.getLoyaltyConfig()
            .then((cfg) => {
                if (cfg) setLoyaltyConfig(cfg);
            })
            .catch(() => { });
    }, []);

    // Tổng hợp tiền & Chiết khấu (tự động trừ khuyến mãi chống conflict Best-Offer)
    const totalItemAmount = currentTab.cart.reduce((sum, item) => sum + item.totalAmount, 0);
    const manualOrderDiscount = Math.round((totalItemAmount * currentTab.orderDiscountPercent) / 100);
    const autoGiftEquivalentValue = giftItems.reduce((sum, g) => sum + (g.equivalentValue || 0), 0);
    const isManualDiscountWinning =
        manualOrderDiscount > 0 && manualOrderDiscount > Math.max(autoPromoDiscount, autoGiftEquivalentValue);
    const effectiveGiftItems = isManualDiscountWinning ? [] : giftItems;
    const effectivePromoLabels = isManualDiscountWinning
        ? [`Chiết khấu tay (${currentTab.orderDiscountPercent}%)`]
        : appliedPromotions;
    const effectivePromoId = isManualDiscountWinning ? undefined : appliedPromotionId;
    const orderDiscountAmount = Math.min(
        totalItemAmount,
        isManualDiscountWinning ? manualOrderDiscount : autoPromoDiscount
    );
    const couponDiscountAmount = Math.min(Math.max(0, totalItemAmount - orderDiscountAmount), voucherDiscount);
    const subTotalBeforePoints = Math.max(0, totalItemAmount - orderDiscountAmount - couponDiscountAmount);

    // Tính điểm thưởng theo cấu hình hệ thống (tôn trọng cờ allowPointsWithPromotions, isEnabled và KHÁCH LẺ KHÔNG TÍCH ĐIỂM)
    const isLoyaltyEnabled = loyaltyConfig ? loyaltyConfig.isEnabled : true;
    const isWalkInCustomer =
        !currentTab.customer ||
        currentTab.customer.code === 'KHACHLE' ||
        currentTab.customer.name.trim().toLowerCase() === 'khách lẻ' ||
        currentTab.customer.name.trim().toLowerCase() === 'khách hàng lẻ';

    const redemptionRatePoints = loyaltyConfig?.redemptionRatePoints || 1;
    const redemptionRateAmount = loyaltyConfig?.redemptionRateAmount || 1000;
    const minPointsRequired = loyaltyConfig?.minRedemptionPoints || 20;
    const maxRedemptionPercent = loyaltyConfig?.maxRedemptionPercent && loyaltyConfig.maxRedemptionPercent > 0
        ? Math.min(100, loyaltyConfig.maxRedemptionPercent)
        : 50;
    const isPointsBlockedByPromo =
        isLoyaltyEnabled &&
        loyaltyConfig?.allowPointsWithPromotions === false &&
        (orderDiscountAmount > 0 || couponDiscountAmount > 0 || effectiveGiftItems.length > 0);
    const maxPointsByInvoiceCap = Math.floor(
        ((subTotalBeforePoints * (maxRedemptionPercent / 100)) / redemptionRateAmount) * redemptionRatePoints
    );
    const maxPointsCanUse =
        isLoyaltyEnabled &&
            !isPointsBlockedByPromo &&
            !isWalkInCustomer &&
            currentTab.customer &&
            currentTab.customer.loyaltyPoints >= minPointsRequired
            ? Math.max(0, Math.min(currentTab.customer.loyaltyPoints, maxPointsByInvoiceCap))
            : 0;
    const isPointsEligible = maxPointsCanUse >= minPointsRequired && maxPointsCanUse > 0;
    const rawPointsInput = currentTab.pointsToRedeem ?? maxPointsCanUse;
    const effectivePointsToRedeem =
        isLoyaltyEnabled &&
            !isPointsBlockedByPromo &&
            !isWalkInCustomer &&
            currentTab.usePoints &&
            currentTab.customer &&
            isPointsEligible
            ? Math.max(0, Math.min(Math.floor(rawPointsInput), maxPointsCanUse))
            : 0;
    const isCustomPointsBelowMin =
        Boolean(currentTab.usePoints && isPointsEligible && effectivePointsToRedeem > 0 && effectivePointsToRedeem < minPointsRequired);
    const pointsDeduction =
        effectivePointsToRedeem >= minPointsRequired
            ? Math.round((effectivePointsToRedeem / redemptionRatePoints) * redemptionRateAmount)
            : 0;
    const finalAmount = Math.max(0, subTotalBeforePoints - pointsDeduction);

    // Thẩm định giỏ hàng tự động (Khuyến mãi bậc thang, Best-Offer không cộng dồn, mua X tặng Y, chiết khấu sản phẩm)
    useEffect(() => {
        if (!currentTab.cart || currentTab.cart.length === 0) {
            setAppliedPromotionId(undefined);
            setAppliedPromotions([]);
            setGiftItems([]);
            setAutoPromoDiscount(0);
            if (!currentTab.couponCode?.trim()) {
                setVoucherDiscount(0);
                setCouponStatusText('');
            }
            return;
        }

        let cancelled = false;
        const timer = setTimeout(() => {
            const items = currentTab.cart.map((c) => ({
                productId: c.product.id || 'aaaaaaaa-1111-1111-1111-111111111111',
                productName: c.product.name,
                unitPrice: c.unitPrice,
                quantity: c.quantity,
                conversionRate: c.conversionRate ?? 1,
                unit: c.unit,
            }));

            const payload = {
                items,
                subTotal: totalItemAmount,
                couponCode: currentTab.couponCode?.trim() || undefined,
                branchId: activeBranch.id || undefined,
                customerId: currentTab.customer?.id || undefined,
            };

            promotionApi
                .evaluateCart(payload)
                .catch(async () => {
                    // Fallback an toàn nếu backend đang chạy phiên bản cũ chưa map thuộc tính unit
                    const fallbackPayload = {
                        ...payload,
                        items: payload.items.map(({ unit, ...rest }) => rest),
                    };
                    return promotionApi.evaluateCart(fallbackPayload);
                })
                .then((res) => {
                    if (cancelled || !res) return;
                    setAppliedPromotionId(res.appliedPromotionId || undefined);
                    const promoLabels = (res.appliedPromotions || []).filter((p) => !p.startsWith('Voucher ['));
                    setAppliedPromotions(promoLabels);
                    setGiftItems(res.giftItems || []);

                    const effectiveVoucher = res.voucherResult?.isValid
                        ? Math.max(0, Math.round(res.voucherResult.discountAmount || 0))
                        : 0;
                    const autoDisc = Math.max(0, Math.round((res.totalDiscountAmount || 0) - effectiveVoucher));
                    setAutoPromoDiscount(autoDisc);

                    if (res.voucherResult) {
                        if (res.voucherResult.isValid) {
                            setVoucherDiscount(effectiveVoucher);
                            setCouponStatusText(res.voucherResult.message || 'Mã hợp lệ');
                        } else {
                            setVoucherDiscount(0);
                            setCouponStatusText(res.voucherResult.message || '');
                        }
                    }
                })
                .catch(() => { });
        }, 350);

        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
    }, [activeTabId, currentTab.cart, currentTab.couponCode, currentTab.customer?.id, totalItemAmount, activeBranch.id]);

    // Handler thẩm định mã Voucher độc lập
    // ── 4. Khuyến mãi, Voucher & Thanh toán ─────────────────────────────────────
    /** Kiểm tra và áp dụng mã voucher cho đơn hàng hiện tại. */
    const handleValidateCoupon = async () => {
        if (!currentTab.couponCode.trim()) return;
        try {
            setIsValidatingCoupon(true);
            const res = await promotionApi.validateVoucher(
                currentTab.couponCode.trim(),
                totalItemAmount,
                currentTab.customer?.id,
                orderDiscountAmount > 0
            );
            if (res?.isValid) {
                setVoucherDiscount(res.discountAmount);
                setCouponStatusText(res.message || 'Mã hợp lệ');
                showToast(`Áp dụng voucher ${res.code} thành công (-${res.discountAmount.toLocaleString('vi-VN')} đ)`);
            } else {
                const msg = res?.message || 'Mã voucher không tồn tại hoặc không hợp lệ';
                setVoucherDiscount(0);
                setCouponStatusText(msg);
                showToast(msg, 'error');
            }
        } catch (err: unknown) {
            const status = (err as { response?: { status?: number } })?.response?.status;
            const fallback = status === 404
                ? 'Mã voucher không tồn tại'
                : 'Không thể kiểm tra mã voucher lúc này, vui lòng thử lại';
            const displayMsg = extractPosApiError(err, fallback);
            setVoucherDiscount(0);
            setCouponStatusText(displayMsg);
            showToast(displayMsg, 'error');
        } finally {
            setIsValidatingCoupon(false);
        }
    };

    // Tạo dữ liệu hóa đơn in POS-58 và payload tạo đơn
    const getSplitSummary = (targetTotal: number) =>
        computeNormalizedSplitPayments(currentTab.splitPayment, targetTotal, isStoreOwner);

    /** Dựng đối tượng dữ liệu hóa đơn nhiệt POS-58 từ kết quả BE hoặc giỏ hàng hiện tại. */
    const buildReceiptData = (
        backendOrder?: Awaited<ReturnType<typeof posOrderApi.createOrder>>
    ): ReceiptData => {
        const resolvedFinalAmount = backendOrder?.finalAmount ?? finalAmount;
        const isMixedPayment = currentTab.paymentMethod === 'mixed' || backendOrder?.paymentMethod === 'MIXED';
        const computedSplit = getSplitSummary(resolvedFinalAmount);
        const receiptSplits: PaymentSplitItem[] | undefined = isMixedPayment
            ? (backendOrder?.paymentSplits?.length ? backendOrder.paymentSplits : computedSplit.splits)
            : undefined;
        const receiptDebtAmount = isMixedPayment
            ? (receiptSplits?.filter((s) => s.method === 'CREDIT').reduce((sum, s) => sum + s.amount, 0) ?? 0)
            : 0;
        const receiptCashAllocated = isMixedPayment
            ? (receiptSplits?.filter((s) => s.method === 'CASH').reduce((sum, s) => sum + s.amount, 0) ?? 0)
            : 0;

        let cashTenderedVal = resolvedFinalAmount;
        if (isMixedPayment) {
            cashTenderedVal = Math.max(computedSplit.cashTenderedForSplit, receiptCashAllocated);
        } else if (currentTab.paymentMethod === 'cash') {
            cashTenderedVal = currentTab.cashTendered >= resolvedFinalAmount ? currentTab.cashTendered : resolvedFinalAmount;
        } else if (currentTab.paymentMethod === 'debt') {
            cashTenderedVal = Math.min(resolvedFinalAmount, Math.max(0, backendOrder?.cashTendered ?? currentTab.cashTendered ?? 0));
        }

        const receiptItems = backendOrder?.items?.length
            ? backendOrder.items.map((bi) => ({
                name: bi.productName,
                quantity: bi.quantity,
                unitPrice: bi.isGift ? 0 : bi.unitPrice,
                totalAmount: bi.isGift ? 0 : bi.totalLineAmount,
                isGift: Boolean(bi.isGift),
            }))
            : [
                ...currentTab.cart.map((c) => ({
                    name: c.product.name,
                    quantity: c.quantity,
                    unitPrice: c.unitPrice,
                    totalAmount: c.totalAmount,
                    isGift: false,
                })),
                ...effectiveGiftItems.map((g) => ({
                    name: g.productName,
                    quantity: g.quantity,
                    unitPrice: 0,
                    totalAmount: 0,
                    isGift: true,
                })),
            ];

        const earnedPoints =
            isLoyaltyEnabled && !isWalkInCustomer && currentTab.customer && currentTab.paymentMethod !== 'debt'
                ? Math.floor(resolvedFinalAmount / (loyaltyConfig?.earningRateAmount || 10000)) *
                (loyaltyConfig?.earningPoints || 1)
                : 0;

        const receiptCustomer = currentTab.customer
            ? {
                name: currentTab.customer.name,
                phone: currentTab.customer.phone,
                address: currentTab.customer.address,
                loyaltyPoints: Math.max(0, currentTab.customer.loyaltyPoints - effectivePointsToRedeem) + earnedPoints,
            }
            : null;

        let debtAmount = 0;
        if (backendOrder?.debtAmount !== undefined && backendOrder.debtAmount > 0) {
            debtAmount = backendOrder.debtAmount;
        } else if (currentTab.paymentMethod === 'debt') {
            const prepaid = Math.min(resolvedFinalAmount, Math.max(0, currentTab.cashTendered || 0));
            debtAmount = Math.max(0, resolvedFinalAmount - prepaid);
        } else if (isMixedPayment) {
            debtAmount = receiptDebtAmount;
        }

        let paymentMethodText = 'Tiền mặt';
        if (isMixedPayment) {
            paymentMethodText = 'Thanh toán kết hợp';
        } else if (currentTab.paymentMethod === 'vietqr') {
            paymentMethodText = 'Chuyển khoản VietQR';
        } else if (currentTab.paymentMethod === 'debt') {
            paymentMethodText = cashTenderedVal > 0 ? 'Ghi nợ · Trả trước một phần' : 'Ghi nợ';
        }

        const receiptSubTotal =
            backendOrder?.totalAmount ??
            currentTab.cart.reduce((sum, item) => sum + item.totalAmount, 0);
        const receiptItemDiscount = backendOrder?.items?.length
            ? Math.round(backendOrder.items.reduce((sum, bi) => sum + (bi.isGift ? 0 : Number(bi.discountAmount || 0)), 0))
            : Math.round(
                currentTab.cart.reduce(
                    (sum, item) => sum + Math.max(0, item.unitPrice * item.quantity - item.totalAmount),
                    0
                )
            );
        const manualDisc = isManualDiscountWinning ? manualOrderDiscount : 0;
        const promoDisc = backendOrder?.promotionDiscountAmount ?? (isManualDiscountWinning ? 0 : autoPromoDiscount);
        const voucherDisc = backendOrder?.voucherDiscountAmount ?? couponDiscountAmount;
        const pointsDisc = backendOrder?.pointsDiscountAmount ?? pointsDeduction;

        const tenantHotline = (user as { tenantHotline?: string } | null)?.tenantHotline || '';
        return {
            orderCode: backendOrder?.orderCode || `HD${Math.floor(100000 + Math.random() * 900000)}`,
            createdAt: new Date().toLocaleString('vi-VN'),
            storeName: user?.tenantName || activeBranch.name || 'SIÊU THỊ THỰC PHẨM',
            storeAddress: activeBranch.address || '',
            storePhone: activeBranch.phone || tenantHotline,
            hotline: tenantHotline || activeBranch.phone || '',
            branchName: activeBranch.name,
            cashierName:
                user?.role === 'STORE_OWNER'
                    ? `Chủ cửa hàng: ${user?.fullName || 'Chủ cửa hàng'}`
                    : user?.fullName || 'Thu ngân POS',
            customer: receiptCustomer,
            items: receiptItems,
            totalItemAmount: receiptSubTotal,
            itemDiscountAmount: receiptItemDiscount,
            orderDiscountAmount: manualDisc + promoDisc,
            voucherDiscountAmount: voucherDisc,
            appliedVoucherCode: backendOrder?.appliedVoucherCode || currentTab.couponCode?.trim() || undefined,
            pointsRedeemed: backendOrder?.pointsRedeemed ?? effectivePointsToRedeem,
            pointsDiscountAmount: pointsDisc,
            appliedPromotionSummary: backendOrder?.appliedPromotionSummary || effectivePromoLabels.join('; ') || undefined,
            finalAmount: resolvedFinalAmount,
            paymentMethodText,
            paymentSplits: receiptSplits,
            cashTendered: cashTenderedVal,
            debtAmount: debtAmount > 0 ? debtAmount : undefined,
            giftStockWarning: backendOrder?.giftStockWarning || undefined,
        };
    };

    /** Dựng payload chuẩn OrderCreateRequest gửi lên API POST /api/v1/pos/orders. */
    const buildCreateOrderPayload = (
        debtNote?: string,
        managerBypass = false,
        isPendingPayment = false,
        paymentMethodOverride?: PaymentMethod
    ) => {
        const resolvedMethod: PaymentMethod = paymentMethodOverride ?? currentTab.paymentMethod;
        const isMixed = resolvedMethod === 'mixed';
        const paymentMethodBackend = PAYMENT_METHOD_TO_BE[resolvedMethod];

        const normalizedSplit = isMixed ? getSplitSummary(finalAmount) : null;
        let cashTenderedVal = finalAmount;
        if (isMixed) {
            cashTenderedVal = normalizedSplit?.cashTenderedForSplit ?? 0;
        } else if (resolvedMethod === 'cash') {
            cashTenderedVal = currentTab.cashTendered >= finalAmount ? currentTab.cashTendered : finalAmount;
        } else if (resolvedMethod === 'debt') {
            cashTenderedVal = Math.max(0, Math.round(currentTab.cashTendered || 0));
        }

        const effectiveCustomerId =
            currentTab.customer?.id && isValidGuid(currentTab.customer.id) ? currentTab.customer.id : null;
        const totalOrderDiscount = orderDiscountAmount + couponDiscountAmount + pointsDeduction;

        const purchasedItems = mapCartItemsToOrderDtos(currentTab.cart, true);

        const giftOrderItems = effectiveGiftItems.map((g) => ({
            productId: g.productId,
            quantity: g.quantity,
            unitPrice: 0,
            discountAmount: 0,
            productName: g.productName,
            unitId: undefined,
            unitName: 'Cái',
            isGift: true,
            promotionId: g.promotionId || null,
        }));

        return {
            branchId: activeBranch.id,
            customerId: effectiveCustomerId,
            paymentMethod: paymentMethodBackend,
            paymentSplits: isMixed ? normalizedSplit?.splits : undefined,
            items: [...purchasedItems, ...giftOrderItems],
            cashTendered: cashTenderedVal,
            discountAmount: totalOrderDiscount,
            managerBypassCode: managerBypass ? 'OWNER_OVERRIDE' : null,
            note: debtNote || currentTab.note || null,
            creatorRole: user?.role || 'STAFF',
            cashierName:
                user?.role === 'STORE_OWNER'
                    ? `Chủ cửa hàng: ${user?.fullName || 'Chủ cửa hàng'}`
                    : user?.fullName || 'Thu ngân POS',
            pointsRedeemed: effectivePointsToRedeem,
            shiftId: isStoreOwner
                ? (ownerShiftMode === 'attach' ? currentShift?.id || null : null)
                : currentShift?.id || null,
            voucherCode: currentTab.couponCode.trim() || null,
            appliedPromotionId: !isManualDiscountWinning ? effectivePromoId : null,
            appliedPromotionSummary: effectivePromoLabels.length > 0 ? effectivePromoLabels.join('; ') : null,
            promotionDiscountAmount: !isManualDiscountWinning ? orderDiscountAmount : 0,
            voucherDiscountAmount: couponDiscountAmount,
            pointsDiscountAmount: pointsDeduction,
            isPendingPayment,
            holdOrderId: currentTab.holdOrderId || null,
        };
    };

    /** Kiểm tra cấu hình ngân hàng chi nhánh, tạo đơn giữ kho PendingPayment và mở modal mã VietQR động. */
    const handleStartVietQrPayment = async (qrAmountOverride?: number, methodOverride?: PaymentMethod) => {
        const effectiveQrMethod: PaymentMethod = methodOverride ?? (currentTab.paymentMethod === 'mixed' ? 'mixed' : 'vietqr');
        const targetQrAmount = qrAmountOverride !== undefined ? qrAmountOverride : finalAmount;
        unlockPaymentAudio();
        if (!isStoreOwner && !currentShift) {
            showToast('Quầy hiện chưa có ca làm việc nào đang mở. Vui lòng mở ca làm việc trước khi thanh toán!', 'warning');
            setIsOpenShiftModalOpen(true);
            return;
        }
        if (!isStoreOwner && !canSellInShift) {
            showToast(cashierEligibility?.reason || 'Không đủ điều kiện bán hàng trong ca hiện tại.', 'error');
            return;
        }
        if (!isStoreOwner && isShiftClosing) {
            showToast('Ca bán hàng đang kiểm đếm chốt ca (Closing). Tạm thời khóa thanh toán.', 'warning');
            return;
        }
        if (currentTab.cart.length === 0) {
            showToast('Giỏ hàng đang trống! Vui lòng thêm sản phẩm trước khi tạo mã VietQR.', 'warning');
            return;
        }
        const cartViolations = getCartStockViolations(currentTab.cart, effectiveHeldBonusByKey);
        const firstViolation = Object.values(cartViolations)[0];
        if (firstViolation) {
            showToast(firstViolation.message, 'error');
            return;
        }

        // Kiểm tra cấu hình VietQR của chi nhánh TRƯỚC khi tạo đơn PendingPayment (tránh sinh đơn rác & giữ tồn sai - DEF-SC19-002)
        let resolvedVerificationMode: 'SEPAY_AUTO' | 'MANUAL' = 'SEPAY_AUTO';
        try {
            const qrData = await posOrderApi.getPublicQrConfig({
                tenantId: user?.tenantId,
                branchId: activeBranch.id,
            });
            if (!qrData?.paymentAccountId || !qrData?.bankCode || !qrData?.bankAccountNumber || qrData?.isActive === false) {
                showToast('Chi nhánh chưa có tài khoản VietQR đang hoạt động. Vui lòng liên hệ chủ cửa hàng.', 'error');
                return;
            }
            resolvedVerificationMode =
                qrData.verificationMode === 'MANUAL' || qrData.isSepayEnabled === false
                    ? 'MANUAL'
                    : 'SEPAY_AUTO';
        } catch (cfgErr: unknown) {
            showToast(
                extractPosApiError(
                    cfgErr,
                    'Chi nhánh chưa cấu hình tài khoản nhận VietQR hợp lệ. Không tạo đơn chờ để tránh giữ tồn sai.'
                ),
                'error'
            );
            return;
        }

        // Kiểm tra đơn chờ thanh toán lưu trên tab (tránh tạo đơn trùng nếu khách đã chuyển tiền ở nền!)
        if (pendingPaymentOrder) {
            const isPendingNotExpired = Boolean(pendingPaymentOrder.qrExpiresAtMs && pendingPaymentOrder.qrExpiresAtMs > Date.now());
            const isSameBranch = !pendingPaymentOrder.branchId || pendingPaymentOrder.branchId === activeBranch.id;
            const isSameShift = !pendingPaymentOrder.shiftId || pendingPaymentOrder.shiftId === (currentShift?.id ?? null);
            let isServerStillPending = false;

            if (isSameBranch && isSameShift) {
                try {
                    const statusData = await posOrderApi.checkOrderPaymentStatus(pendingPaymentOrder.orderCode);
                    if (statusData?.isPaid) {
                        const hasUnrefundedOverpayment =
                            Math.max(0, Number(statusData.overpaidAmount ?? 0)) > 0 && !statusData.overpaidRefunded;
                        if (hasUnrefundedOverpayment) {
                            setIsVietQrOpen(true);
                        } else {
                            await executeCompleteCheckout(undefined, false);
                        }
                        return;
                    }
                    const serverStatus = String(statusData?.status || '').toLowerCase();
                    isServerStillPending = isPendingNotExpired && serverStatus === 'pendingpayment';
                } catch {
                    isServerStillPending = false;
                }
            }

            if (
                isServerStillPending &&
                pendingPaymentOrder.finalAmount === finalAmount &&
                (pendingPaymentOrder.qrAmount ?? pendingPaymentOrder.finalAmount) === targetQrAmount
            ) {
                if (pendingPaymentOrder.verificationMode !== resolvedVerificationMode) {
                    setPendingPaymentOrder({ ...pendingPaymentOrder, verificationMode: resolvedVerificationMode });
                }
                setIsVietQrOpen(true);
                return;
            }

            // Chỉ gọi hủy lên server nếu đơn cũ thật sự vẫn đang PendingPayment trên server (khác số tiền)
            if (isServerStillPending) {
                try {
                    await posOrderApi.cancelOrder(pendingPaymentOrder.id, {
                        reason: 'Cập nhật lại giỏ hàng trước khi thanh toán QR',
                        userRole: user?.role,
                    });
                } catch {
                    // ignore
                }
            }
            setPendingPaymentOrder(null);
        }

        try {
            if (holdSyncTimerRef.current) {
                window.clearTimeout(holdSyncTimerRef.current);
                holdSyncTimerRef.current = null;
            }
            isCheckoutSubmittingRef.current = true;
            const payload = buildCreateOrderPayload(undefined, false, true, effectiveQrMethod);
            const heldOrder = await posOrderApi.createOrder(payload);
            // BE đã chuyển holdOrderId sang đơn PendingPayment trong cùng transaction
            syncedHoldSigByTabRef.current.delete(currentTab.id);
            updateCurrentTab({ holdOrderId: undefined, heldQtyByKey: undefined });
            setPendingPaymentOrder({
                ...heldOrder,
                qrAmount: targetQrAmount,
                qrExpiresAtMs: Date.now() + 5 * 60 * 1000,
                verificationMode: resolvedVerificationMode,
                shiftId: currentShift?.id ?? null,
                branchId: activeBranch.id,
            });
            setIsVietQrOpen(true);
            showToast(
                effectiveQrMethod === 'mixed'
                    ? `Đã giữ hàng cho đơn ${heldOrder.orderCode} chờ xác nhận chuyển khoản ${targetQrAmount.toLocaleString('vi-VN')} đ!`
                    : `Đã giữ hàng cho đơn ${heldOrder.orderCode} chờ xác nhận thanh toán VietQR!`,
                'info'
            );
        } catch (apiErr: unknown) {
            showToast('Không thể giữ kho chờ thanh toán: ' + extractPosApiError(apiErr, 'Lỗi hệ thống'), 'error');
        } finally {
            isCheckoutSubmittingRef.current = false;
        }
    };

    /** Ẩn tạm modal VietQR (vẫn giữ đơn chờ chuyển khoản và nghe tiền về ngầm) để chuyển tab bán khách khác. */
    const handleDismissVietQrModal = () => {
        setIsVietQrOpen(false);
        if (pendingPaymentOrder) {
            showToast(
                `Đã ẩn mã QR — đơn ${pendingPaymentOrder.orderCode} vẫn giữ trạng thái chờ chuyển khoản. Bấm "+" để bán đơn khác hoặc bấm "THANH TOÁN" ở tab này để mở lại mã QR.`,
                'info'
            );
        }
    };

    /** Hủy đơn chờ chuyển khoản VietQR (chỉ đóng modal sau khi BE xác nhận hủy xong để giữ hiển thị lỗi nếu thất bại). */
    const handleCancelPendingVietQrPayment = async () => {
        if (!pendingPaymentOrder) {
            setIsVietQrOpen(false);
            return;
        }
        const orderToCancel = pendingPaymentOrder;
        try {
            await posOrderApi.cancelOrder(orderToCancel.id, {
                reason: 'Chưa xác nhận thanh toán / Khách hủy chuyển khoản VietQR',
                note: 'Hệ thống đã hoàn trả tồn kho giữ tạm.',
                userRole: user?.role,
            });
            setPendingPaymentOrder(null);
            setIsVietQrOpen(false);
            showToast(`Đã hủy đơn chờ ${orderToCancel.orderCode} và hoàn trả tồn kho về quầy!`, 'info');
            refreshBranchProducts(activeBranch.id);
        } catch (err: unknown) {
            const statusCode = (err as { response?: { status?: number } })?.response?.status;
            const msg = extractPosApiError(
                err,
                'Không thể hủy đơn chờ thanh toán. Vui lòng kiểm tra quyền hoặc thử lại.'
            );
            const lowerMsg = String(msg).toLowerCase();
            const isStaleOrder =
                lowerMsg.includes('đã bị hủy') ||
                lowerMsg.includes('không tìm thấy') ||
                statusCode === 404 ||
                (statusCode === 403 && Boolean(orderToCancel.qrExpiresAtMs && orderToCancel.qrExpiresAtMs <= Date.now()));
            if (isStaleOrder) {
                setPendingPaymentOrder(null);
                setIsVietQrOpen(false);
                showToast(`Đơn chờ ${orderToCancel.orderCode} đã hết hiệu lực hoặc đã bị hủy trước đó.`, 'info');
                refreshBranchProducts(activeBranch.id);
                return;
            }
            showToast(msg, 'error');
            throw err;
        }
    };

    /** Thực thi chốt đơn hàng lên BE (tạo mới, xác nhận VietQR, thu thiếu tiền mặt hoặc ghi nhận thối tiền thừa) và mở in bill. */
    const executeCompleteCheckout = async (
        debtNote?: string,
        managerBypass = false,
        options?: {
            remainingSettlementMethod?: 'BANK' | 'CASH';
            refundOverpayment?: boolean;
            /** Nếu true thì ném lại lỗi để caller (VD: VietQrModal) tự hiển thị lỗi và giữ nguyên modal. */
            rethrowError?: boolean;
        }
    ): Promise<boolean> => {
        let createdOrderCode: string | undefined;

        try {
            const isMixed = currentTab.paymentMethod === 'mixed';
            const isDebt = currentTab.paymentMethod === 'debt';
            const isBank = currentTab.paymentMethod === 'vietqr';
            const splitSummary = isMixed ? getSplitSummary(finalAmount) : null;
            const paymentMethod = isMixed ? 'MIXED' : isDebt ? 'CREDIT' : isBank ? 'BANK' : 'CASH';
            const isOwnerAttachingToShift = isStoreOwner && ownerShiftMode === 'attach' && Boolean(currentShift?.id);

            let backendOrder: Awaited<ReturnType<typeof posOrderApi.createOrder>>;
            if ((isBank || (isMixed && (splitSummary?.bankAmount ?? 0) > 0)) && pendingPaymentOrder) {
                try {
                    if (options?.refundOverpayment) {
                        backendOrder = await posOrderApi.refundOverpayment(pendingPaymentOrder.id);
                    } else {
                        backendOrder = await posOrderApi.confirmOrderPayment(
                            pendingPaymentOrder.id,
                            options?.remainingSettlementMethod
                                ? { remainingSettlementMethod: options.remainingSettlementMethod }
                                : undefined
                        );
                    }
                    setPendingPaymentOrder(null);
                } catch (confirmErr: unknown) {
                    const confirmStatus = (confirmErr as { response?: { status?: number } })?.response?.status;
                    const errCode = String(
                        (confirmErr as { response?: { data?: { errorCode?: string; code?: string } } })?.response?.data?.errorCode
                        || (confirmErr as { response?: { data?: { code?: string } } })?.response?.data?.code
                        || ''
                    ).toUpperCase();
                    if (confirmStatus === 404 || errCode === 'ORDER_CANCELLED' || errCode === 'ORDER_EXPIRED') {
                        setPendingPaymentOrder(null);
                        showToast('Đơn chờ chuyển khoản đã hết hạn hoặc bị hủy. Vui lòng bấm THANH TOÁN để tạo mã QR mới.', 'warning');
                        return false;
                    }
                    throw confirmErr;
                }
            } else {
                if (holdSyncTimerRef.current) {
                    window.clearTimeout(holdSyncTimerRef.current);
                    holdSyncTimerRef.current = null;
                }
                isCheckoutSubmittingRef.current = true;
                try {
                    const payload = buildCreateOrderPayload(debtNote, managerBypass, false);
                    backendOrder = await posOrderApi.createOrder(payload);
                } finally {
                    isCheckoutSubmittingRef.current = false;
                }
                syncedHoldSigByTabRef.current.delete(currentTab.id);
                updateCurrentTab({ holdOrderId: undefined, heldQtyByKey: undefined });
            }

            createdOrderCode = backendOrder.orderCode;

            let addedDebt = 0;
            if (backendOrder.debtAmount !== undefined && backendOrder.debtAmount > 0) {
                addedDebt = backendOrder.debtAmount;
            } else if (isMixed) {
                addedDebt = backendOrder.paymentSplits
                    ?.filter((s) => s.method === 'CREDIT')
                    .reduce((sum, s) => sum + s.amount, 0) ?? splitSummary?.debtAmount ?? 0;
            } else if (isDebt) {
                const prepaid = Math.min(backendOrder.finalAmount, Math.max(0, currentTab.cashTendered || 0));
                addedDebt = Math.max(0, backendOrder.finalAmount - prepaid);
            }

            if (addedDebt > 0 && currentTab.customer) {
                const updatedDebt = currentTab.customer.currentDebt + addedDebt;
                const updatedCustomer = {
                    ...currentTab.customer,
                    currentDebt: updatedDebt,
                    debtCount: (currentTab.customer.debtCount || 0) + 1,
                };

                setCustomers((prev) => prev.map((c) => (c.id === updatedCustomer.id ? updatedCustomer : c)));
                updateCurrentTab({ customer: updatedCustomer });
            }

            const receipt = buildReceiptData(backendOrder);
            if (createdOrderCode) {
                receipt.orderCode = createdOrderCode;
            }
            setReceiptData(receipt);
            setIsReceiptModalOpen(true);

            if (backendOrder.giftStockWarning) {
                showToast(`Đã thanh toán đơn ${receipt.orderCode}. Lưu ý: ${backendOrder.giftStockWarning}`, 'info');
            } else {
                showToast(`Đã thanh toán thành công đơn hàng ${receipt.orderCode}!`);
            }

            // Lưu đơn vào danh sách ca làm việc để tổng hợp doanh thu chốt ca
            if ((!isStoreOwner || isOwnerAttachingToShift) && currentShift?.id) {
                try {
                    const shiftKey = `mtgrms_shift_orders_${currentShift.id}`;
                    const currentList = JSON.parse(localStorage.getItem(shiftKey) || '[]');
                    currentList.push({
                        orderCode: receipt.orderCode,
                        finalAmount: receipt.finalAmount,
                        paymentMethod: paymentMethod,
                        createdAt: new Date().toISOString(),
                    });
                    localStorage.setItem(shiftKey, JSON.stringify(currentList));
                } catch { }
            }

            // Đồng bộ lại trạng thái ca và tiền lý thuyết
            checkShiftStatus();

            // Cập nhật lại danh mục sản phẩm và tồn kho tức thì sau khi trừ kho FEFO
            refreshBranchProducts(activeBranch.id);

            // Làm mới danh sách khách hàng (số dư điểm tích lũy & công nợ mới nhất) sau khi chốt đơn
            posOrderApi.getAllCustomers().then((freshCustomers) => {
                if (freshCustomers && freshCustomers.length > 0) {
                    setCustomers(freshCustomers);
                }
            }).catch(() => { });

            return true;
        } catch (apiErr: unknown) {
            if (options?.rethrowError) {
                throw apiErr;
            }
            console.warn('Backend createOrder error:', apiErr);
            const axiosErr = apiErr as { response?: { status?: number; data?: { message?: string } }; message?: string };
            const errMsg = axiosErr.response?.data?.message || axiosErr.message || String(apiErr);
            if (
                errMsg.includes('SHIFT_CLOSED_OR_INVALID') ||
                errMsg.includes('SHIFT_CLOSING_LOCKDOWN') ||
                errMsg.includes('Ca bán hàng được chọn đã kết thúc') ||
                errMsg.includes('chốt ca (Closing)')
            ) {
                if (isStoreOwner) {
                    setOwnerShiftMode('shiftless');
                    if (activeBranch?.id) {
                        sessionStorage.setItem(`mtgrms_owner_shift_mode_${activeBranch.id}`, 'shiftless');
                    }
                    showToast('Ca bán hàng vừa kết thúc hoặc đang kiểm đếm. Đã tự động chuyển sang chế độ bán riêng két sắt.', 'info');
                } else {
                    showToast('Ca bán hàng đã đóng hoặc đang kiểm đếm: ' + errMsg, 'error');
                }
            } else if (errMsg && errMsg.includes('tồn kho')) {
                showToast(`Cảnh báo kho: ${errMsg}`, 'warning');
            } else {
                showToast('Lỗi tạo đơn hàng: ' + errMsg, 'error');
            }
            return false;
        }
    };

    /** Kiểm tra điều kiện hợp lệ của ca, tồn kho, tiền mặt/nợ/kết hợp trước khi điều phối tạo QR hoặc chốt đơn ngay. */
    const handleCheckoutSubmit = () => {
        if (!isStoreOwner && !currentShift) {
            showToast('Quầy hiện chưa có ca làm việc nào đang mở. Vui lòng mở ca làm việc và kiểm đếm tiền đầu ca trước khi thanh toán đơn hàng!', 'warning');
            setIsOpenShiftModalOpen(true);
            return;
        }

        if (!isStoreOwner && !canSellInShift) {
            showToast(cashierEligibility?.reason || 'Không đủ điều kiện bán hàng trong ca hiện tại.', 'error');
            return;
        }

        if (!isStoreOwner && isShiftClosing) {
            showToast('Ca bán hàng của chi nhánh đang trong trạng thái kiểm đếm chốt ca (Closing). Hệ thống tạm thời khóa thanh toán đơn hàng trên mọi máy quầy.', 'warning');
            return;
        }

        if (currentTab.cart.length === 0) {
            showToast('Giỏ hàng đang trống! Vui lòng thêm sản phẩm trước khi thanh toán.', 'warning');
            return;
        }
        const cartViolations = getCartStockViolations(currentTab.cart, effectiveHeldBonusByKey);
        const firstViolation = Object.values(cartViolations)[0];
        if (firstViolation) {
            showToast(firstViolation.message, 'error');
            return;
        }

        const hasInvalidCartLine = currentTab.cart.some(
            (item) =>
                !Number.isFinite(item.quantity) ||
                item.quantity <= 0 ||
                item.quantity > 999 ||
                !Number.isFinite(item.unitPrice) ||
                item.unitPrice < 0 ||
                !Number.isFinite(item.actualPrice) ||
                item.actualPrice < 0
        );
        if (hasInvalidCartLine || !Number.isFinite(finalAmount) || finalAmount < 0) {
            showToast('Giỏ hàng có số lượng, đơn giá hoặc tổng tiền không hợp lệ. Vui lòng kiểm tra lại các mặt hàng.', 'error');
            return;
        }
        if (currentTab.note.trim().length > 500) {
            showToast('Ghi chú đơn hàng tối đa 500 ký tự.', 'warning');
            return;
        }

        if (
            currentTab.paymentMethod === 'cash' &&
            (!Number.isSafeInteger(currentTab.cashTendered) || currentTab.cashTendered < finalAmount)
        ) {
            showToast(
                `Tiền khách đưa (${currentTab.cashTendered.toLocaleString(
                    'vi-VN'
                )} đ) không đủ để thanh toán số tiền cần trả (${finalAmount.toLocaleString('vi-VN')} đ)!`,
                'warning'
            );
            return;
        }

        if (currentTab.paymentMethod === 'debt') {
            if (!isStoreOwner) {
                showToast('Chỉ chủ cửa hàng mới được phép thực hiện bán nợ!', 'error');
                return;
            }
            if (!currentTab.customer?.id || isWalkInCustomer) {
                showToast('Vui lòng tìm và chọn khách hàng định danh trước khi thực hiện bán nợ!', 'warning');
                return;
            }
            if (currentTab.cashTendered >= finalAmount && finalAmount > 0) {
                showToast('Tiền khách trả trước đã đủ tổng đơn. Vui lòng chọn phương thức Tiền mặt thay vì Ghi nợ!', 'warning');
                return;
            }
        }

        if (currentTab.paymentMethod === 'mixed') {
            const cashAmt = Math.max(0, Math.round(currentTab.splitPayment?.cashAmount ?? 0));
            const bankAmt = Math.max(0, Math.round(currentTab.splitPayment?.bankAmount ?? 0));
            const debtAmt = isStoreOwner ? Math.max(0, Math.round(currentTab.splitPayment?.debtAmount ?? 0)) : 0;
            const totalAllocated = cashAmt + bankAmt + debtAmt;

            if (debtAmt > 0 && (!isStoreOwner || !currentTab.customer?.id || isWalkInCustomer)) {
                showToast('Vui lòng chọn khách hàng định danh trước khi phân bổ tiền ghi nợ!', 'warning');
                return;
            }
            if (bankAmt + debtAmt > finalAmount) {
                showToast('Tổng tiền Chuyển khoản + Ghi nợ không được vượt quá số tiền khách cần trả!', 'warning');
                return;
            }
            if (totalAllocated < finalAmount) {
                showToast(
                    `Số tiền phân bổ (${totalAllocated.toLocaleString('vi-VN')} đ) chưa đủ số tiền cần trả (${finalAmount.toLocaleString('vi-VN')} đ)!`,
                    'warning'
                );
                return;
            }
            if (bankAmt > 0) {
                if (!pendingPaymentOrder) {
                    handleStartVietQrPayment(bankAmt, 'mixed');
                    return;
                }
                const expectedExisting = pendingPaymentOrder.qrAmount ?? pendingPaymentOrder.finalAmount;
                if (Math.abs(expectedExisting - bankAmt) > 1) {
                    showToast(
                        `Đơn chờ QR ${pendingPaymentOrder.orderCode} đang có số tiền chuyển khoản ${expectedExisting.toLocaleString('vi-VN')} đ. Hãy hủy đơn QR cũ trong màn QR trước khi đổi số tiền.`,
                        'warning'
                    );
                }
                setIsVietQrOpen(true);
                return;
            }
        }

        if (currentTab.paymentMethod === 'vietqr') {
            if (!pendingPaymentOrder) {
                handleStartVietQrPayment();
                return;
            }
            setIsVietQrOpen(true);
            return;
        }

        executeCompleteCheckout();
    };

    // ── 5. Thao tác dòng nhập tay & Modal ───────────────────────────────────────
    /** Thêm một dòng bán hàng nhập tay mới vào giỏ hàng hiện tại. */
    const handleAddManualSalesLine = () => {
        const manualId = `manual-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const blankItem: CartItem = {
            id: manualId,
            product: {
                id: manualId,
                sku: '',
                barcode: '',
                name: '',
                category: 'Khác',
                baseUnit: 'Cái',
                basePrice: 0,
                costPrice: 0,
                quantityOnHand: 9999,
                hasBatches: false,
            },
            unit: 'Cái',
            quantity: 1,
            unitPrice: 0,
            discountPerItem: 0,
            discountType: 'vnd',
            actualPrice: 0,
            totalAmount: 0,
        };
        updateCurrentTab({ cart: [...currentTab.cart, blankItem] });
    };

    /** Tự động tra cứu sản phẩm trên hệ thống khi nhập mã vạch/SKU ở dòng nhập tay. */
    const handleManualSkuLookup = async (id: string, rawCode: string) => {
        const code = rawCode.trim().toLowerCase();
        if (!code) return;
        try {
            const found = await posOrderApi.getProductByBarcode(rawCode.trim(), activeBranch.id);
            if (!found) return;

            const resolvedFoundId = found.id || found.productId || id;
            const rawUnitList = Array.isArray(found.unitPrices)
                ? found.unitPrices
                : Array.isArray(found.units)
                    ? found.units
                    : [];
            const unitPrices = rawUnitList.length > 0
                ? rawUnitList.map((u, idx) => ({
                    unitId: u.unitId || u.id || `${resolvedFoundId}-u-${idx}`,
                    unitName: u.unitName,
                    conversionRate: Number((u as { conversionFactor?: number | string }).conversionFactor ?? u.conversionRate ?? 1) || 1,
                    price: Number(u.price ?? 0),
                    barcode: u.barcode || undefined,
                    isBaseUnit: Boolean(u.isBaseUnit),
                }))
                : [
                    {
                        unitId: `${resolvedFoundId}-base`,
                        unitName: found.baseUnit || 'Cái',
                        conversionRate: 1,
                        price: Number(found.basePrice ?? found.retailPrice ?? 0),
                        barcode: found.barcode || undefined,
                        isBaseUnit: true,
                    },
                ];

            let matchedUnit = unitPrices.find((u) => found.matchedUnitId && u.unitId === found.matchedUnitId);
            if (!matchedUnit) {
                matchedUnit = unitPrices.find((u) => u.barcode && u.barcode.trim().toLowerCase() === code);
            }
            if (!matchedUnit) {
                matchedUnit = unitPrices.find((u) => u.isBaseUnit) || unitPrices[0];
            }

            const resolvedUnitName = matchedUnit?.unitName || found.baseUnit || 'Cái';
            const resolvedPrice = Number(matchedUnit?.price ?? found.basePrice ?? found.retailPrice ?? 0);
            const resolvedCost = Number(found.costPrice ?? 0);
            const nearestExpiry = found.nearestExpiryDate || found.expiryDate || undefined;
            const nearestBatch = found.nearestBatchCode || found.batchCode || undefined;
            const resolvedHasBatches = found.hasBatches !== false && Boolean(found.hasBatches || nearestExpiry);
            let resolvedCategory = 'Khác';
            if (found.categoryName) {
                resolvedCategory = found.categoryName;
            } else if (typeof found.category === 'string' && found.category) {
                resolvedCategory = found.category;
            } else if (found.category && typeof found.category === 'object' && found.category.name) {
                resolvedCategory = found.category.name;
            }

            setTabs((prevTabs) =>
                prevTabs.map((tab) =>
                    tab.id !== activeTabId
                        ? tab
                        : {
                            ...tab,
                            cart: tab.cart.map((item) => {
                                if (item.id !== id) return item;
                                return {
                                    ...item,
                                    matchedProductId: resolvedFoundId,
                                    unit: resolvedUnitName,
                                    unitId: matchedUnit?.unitId,
                                    conversionRate: matchedUnit?.conversionRate || 1,
                                    unitPrice: resolvedPrice,
                                    actualPrice: resolvedPrice,
                                    totalAmount: resolvedPrice * item.quantity,
                                    expiryDate: resolvedHasBatches ? (nearestExpiry || '') : undefined,
                                    batchCode: nearestBatch,
                                    product: {
                                        ...item.product,
                                        id: resolvedFoundId,
                                        sku: rawCode.trim(),
                                        barcode: found.barcode || rawCode.trim(),
                                        name: found.name || item.product.name,
                                        category: resolvedCategory,
                                        categoryName: resolvedCategory,
                                        costPrice: resolvedCost,
                                        baseUnit: found.baseUnit || resolvedUnitName,
                                        basePrice: Number(found.basePrice ?? found.retailPrice ?? resolvedPrice),
                                        quantityOnHand: Number(found.quantityOnHand ?? found.stockQuantity ?? 0),
                                        hasBatches: resolvedHasBatches,
                                        sellRawByWeight: Boolean(found.sellRawByWeight),
                                        fefoDiscountPercent: Number(found.fefoDiscountPercent ?? 0),
                                        expiryDate: nearestExpiry,
                                        unitPrices,
                                    },
                                };
                            }),
                        }
                )
            );
            showToast(`Đã tự động điền thông tin "${found.name}" từ hệ thống`, 'info');
        } catch {
            // Không tồn tại trong hệ thống -> giữ nguyên là sản phẩm nhập tay mới
        }
    };

    /** Cập nhật thông tin dòng hàng nhập tay và tự khớp nếu mã trùng danh mục chi nhánh. */
    const handleUpdateManualItem = (
        id: string,
        patch: Partial<{
            sku: string;
            name: string;
            category: string;
            unit: string;
            unitId?: string;
            conversionRate?: number;
            unitPrice: number;
            costPrice: number;
            hasBatches: boolean;
            expiryDate?: string;
        }>
    ) => {
        const findLocalProductByCode = (
            rawCode: string
        ): { product: Product; matchedUnit?: NonNullable<Product['unitPrices']>[number] } | null => {
            const code = rawCode.trim().toLowerCase();
            if (!code) return null;
            for (const p of products) {
                if (p.barcode?.trim().toLowerCase() === code || p.sku?.trim().toLowerCase() === code) {
                    const baseUnitOpt = p.unitPrices?.find((u) => u.isBaseUnit) || p.unitPrices?.[0];
                    return { product: p, matchedUnit: baseUnitOpt };
                }
                const unitMatch = p.unitPrices?.find(
                    (u) => u.barcode && u.barcode.trim().toLowerCase() === code
                );
                if (unitMatch) return { product: p, matchedUnit: unitMatch };
            }
            return null;
        };

        let autoMappedName: string | null = null;
        const nextCart = currentTab.cart.map((item) => {
            if (item.id !== id) return item;

            if (patch.sku !== undefined) {
                const hit = findLocalProductByCode(patch.sku);
                if (hit) {
                    const matched = hit.product;
                    const chosenUnit = hit.matchedUnit;
                    const resolvedUnit = chosenUnit?.unitName || matched.baseUnit || 'Cái';
                    const resolvedPrice = chosenUnit ? chosenUnit.price : matched.basePrice;
                    const resolvedHasBatches = Boolean(matched.hasBatches);
                    if (item.matchedProductId !== matched.id) {
                        autoMappedName = matched.name;
                    }
                    return {
                        ...item,
                        matchedProductId: matched.id,
                        unit: resolvedUnit,
                        unitId: chosenUnit?.unitId,
                        conversionRate: chosenUnit?.conversionRate ?? 1,
                        unitPrice: resolvedPrice,
                        actualPrice: resolvedPrice,
                        totalAmount: resolvedPrice * item.quantity,
                        batchId: matched.batchId,
                        batchCode: matched.batchCode,
                        expiryDate: resolvedHasBatches ? (matched.expiryDate || item.expiryDate || '') : undefined,
                        product: {
                            ...matched,
                            sku: patch.sku,
                            category: matched.categoryName || matched.category || 'Khác',
                        },
                    };
                }
            }

            const nextPrice = patch.unitPrice !== undefined ? Math.max(0, patch.unitPrice) : item.unitPrice;
            const nextCostPrice = patch.costPrice !== undefined ? Math.max(0, patch.costPrice) : item.product.costPrice;
            const nextCategory = patch.category !== undefined ? patch.category : item.product.category;
            const nextUnit = patch.unit !== undefined ? patch.unit : item.unit;
            const nextUnitId = patch.unitId !== undefined ? patch.unitId : item.unitId;
            const nextConversionRate =
                patch.conversionRate !== undefined ? patch.conversionRate : item.conversionRate;
            const nextName = patch.name !== undefined ? patch.name : item.product.name;
            const nextSku = patch.sku !== undefined ? patch.sku : item.product.sku;
            const nextHasBatches =
                patch.hasBatches !== undefined ? patch.hasBatches : item.product.hasBatches;
            const nextExpiryDate =
                patch.expiryDate !== undefined
                    ? patch.expiryDate || undefined
                    : nextHasBatches === false
                        ? undefined
                        : item.expiryDate;
            const clearMatch = patch.sku !== undefined && Boolean(item.matchedProductId);

            return {
                ...item,
                matchedProductId: clearMatch ? undefined : item.matchedProductId,
                unit: nextUnit,
                unitId: clearMatch ? undefined : nextUnitId,
                conversionRate: clearMatch ? 1 : nextConversionRate,
                unitPrice: nextPrice,
                actualPrice: nextPrice,
                totalAmount: nextPrice * item.quantity,
                expiryDate: nextExpiryDate,
                product: {
                    ...item.product,
                    id: clearMatch ? item.id : item.product.id,
                    sku: nextSku,
                    name: nextName,
                    category: nextCategory,
                    costPrice: nextCostPrice,
                    baseUnit: nextUnit,
                    basePrice: nextPrice,
                    hasBatches: nextHasBatches,
                    expiryDate: nextExpiryDate,
                    unitPrices: clearMatch ? undefined : item.product.unitPrices,
                },
            };
        });

        updateCurrentTab({ cart: nextCart });
        if (autoMappedName) {
            showToast(`Đã tự động điền thông tin "${autoMappedName}" từ hệ thống`, 'info');
        }
    };

    /** Mở modal chọn ĐVT cho 1 dòng sản phẩm trong giỏ hàng. */
    const handleOpenUnitSelectForItem = (item: CartItem) => {
        setUnitSelectContext({
            product: item.product,
            batchContext: item.batchId
                ? {
                    batchId: item.batchId,
                    batchCode: item.batchCode,
                    expiryDate: item.expiryDate,
                    discountPercent: item.fefoDiscountPercent,
                    availableQty: item.availableQty,
                }
                : item.fefoDiscountPercent && item.fefoDiscountPercent > 0
                    ? { discountPercent: item.fefoDiscountPercent }
                    : undefined,
        });
    };

    /** Thêm sản phẩm đã chọn ĐVT từ modal vào giỏ hàng. */
    const handleSelectUnitFromModal = (prod: Product, unit: PosUnitOption) => {
        const bc = unitSelectContext?.batchContext;
        setUnitSelectContext(null);
        const added = handleAddToCart(
            prod,
            bc?.batchId,
            bc?.batchCode,
            bc?.expiryDate,
            bc?.discountPercent || 0,
            undefined,
            bc?.availableQty,
            unit
        );
        if (added && bc?.batchCode) {
            const unitClean = unit.unitName.replace(/\s*\([^)]*\)/g, '').trim();
            showToast(
                `Đã thêm 1 ${unitClean} "${prod.name}" từ lô ${bc.batchCode}${bc.discountPercent ? `, giảm ${bc.discountPercent}%` : ''}`,
                'success'
            );
        }
    };

    /** Gán lô cho dòng hàng đang chọn hoặc thêm sản phẩm theo lô từ modal Tra cứu lô. */
    const handleSelectBatchFromLookup = (
        prod: Product,
        batchId?: string,
        batchCode?: string,
        expDate?: string,
        discountPercent?: number,
        _unusedPackage?: unknown,
        availableQty?: number
    ) => {
        const closeLookup = () => {
            setIsInventoryLookupOpen(false);
            setInventoryLookupProduct(null);
            setInventoryLookupCartItemId(null);
        };

        if (inventoryLookupCartItemId && batchId) {
            const appliedDiscount = discountPercent && discountPercent > 0 ? discountPercent : 0;
            const proposedCart = currentTab.cart.map((item) => {
                if (item.id !== inventoryLookupCartItemId) return item;
                const nextActualPrice = item.unitPrice * (1 - appliedDiscount / 100);
                return {
                    ...item,
                    batchId,
                    batchCode,
                    expiryDate: expDate || item.expiryDate,
                    availableQty,
                    fefoDiscountPercent: appliedDiscount,
                    discountType: 'percent' as const,
                    discountPerItem: appliedDiscount,
                    actualPrice: nextActualPrice,
                    totalAmount: Math.round(nextActualPrice * item.quantity),
                    product: {
                        ...item.product,
                        batchId,
                        batchCode,
                        expiryDate: expDate || item.product.expiryDate,
                    },
                };
            });
            const violations = getCartStockViolations(proposedCart, effectiveHeldBonusByKey);
            if (violations[inventoryLookupCartItemId]) {
                showToast(violations[inventoryLookupCartItemId].message, 'error');
                return;
            }
            updateCurrentTab({ cart: proposedCart });
            closeLookup();
            showToast(
                `Đã chọn lô ${batchCode} cho "${prod.name}"${appliedDiscount ? ` (-${appliedDiscount}%)` : ''}`,
                'success'
            );
            return;
        }

        const added = handleAddToCart(prod, batchId, batchCode, expDate, discountPercent, undefined, availableQty);
        closeLookup();
        if (!added) return;
        let appliedDiscount = 0;
        if (discountPercent && discountPercent > 0) {
            appliedDiscount = discountPercent;
        } else if (!batchId) {
            appliedDiscount = prod.fefoDiscountPercent || 0;
        }
        showToast(
            batchCode
                ? `Đã thêm "${prod.name}" từ lô ${batchCode}${appliedDiscount ? `, giảm ${appliedDiscount}%` : ''}`
                : `Đã thêm "${prod.name}" theo FEFO tự động${appliedDiscount ? ` (-${appliedDiscount}%)` : ''}`,
            'success'
        );
    };

    /** Đóng modal hóa đơn sau khi thanh toán xong và làm mới giỏ hàng cho đơn tiếp theo. */
    const handleCloseReceiptModal = () => {
        setIsReceiptModalOpen(false);
        syncedHoldSigByTabRef.current.delete(currentTab.id);
        updateCurrentTab({
            cart: [],
            customer: null,
            orderDiscountPercent: 0,
            couponCode: '',
            usePoints: false,
            note: '',
            cashTendered: 0,
            paymentMethod: 'cash',
            splitPayment: undefined,
            holdOrderId: undefined,
            heldQtyByKey: undefined,
        });
    };

    // ── 6. Dữ liệu hiển thị & JSX ───────────────────────────────────────────────
    const cartStockViolations = getCartStockViolations(currentTab.cart, effectiveHeldBonusByKey);
    const totalItemQuantity = currentTab.cart.reduce((sum, item) => sum + item.quantity, 0);
    // Xác định lý do chặn bán hàng và tiêu đề banner trạng thái ca bằng if/else rõ ràng
    let shiftBlockedReason: string | undefined;
    let shiftBlockedTooltip: string | undefined;
    let shiftBlockedBannerTitle = 'Không trong ca làm việc';

    if (!isStoreOwner) {
        if (isShiftClosing) {
            shiftBlockedReason = 'Ca đang chốt';
            shiftBlockedTooltip = 'Ca đang kiểm đếm chốt ca.';
        } else if (!canSellInShift) {
            if (cashierEligibility?.reasonCode === 'NOT_CHECKED_IN') {
                shiftBlockedReason = 'Chưa chấm công vào ca';
                shiftBlockedBannerTitle = 'Chưa chấm công vào ca';
            } else if (cashierEligibility?.reasonCode === 'SHIFT_EXPIRED_NEED_OT') {
                shiftBlockedReason = 'Ca đã hết giờ';
                shiftBlockedBannerTitle = 'Ca làm việc đã hết giờ';
            } else {
                shiftBlockedReason = 'Ngoài ca trực';
                shiftBlockedBannerTitle = 'Không trong ca làm việc';
            }
            shiftBlockedTooltip =
                cashierEligibility?.reason || 'Không đủ điều kiện bán hàng trong ca hiện tại.';
        }
    }

    const unitSelectModalState = useMemo(() => {
        const ctx = unitSelectContext;
        if (!ctx) return { effectiveBatchContext: undefined, alreadyInCartBaseQty: 0 };

        const allProdInCart = currentTab.cart.reduce((sum, item) => {
            if (item.id.startsWith('manual-') || item.product.id !== ctx.product.id) return sum;
            return sum + Math.max(0, Number(item.quantity) || 0) * resolveCartItemConversionRate(item);
        }, 0);

        const heldProdBonus = Math.max(0, Number(effectiveHeldBonusByKey?.[ctx.product.id]) || 0);
        if (ctx.batchContext?.batchId) {
            const sameBatchInCart = currentTab.cart.reduce((sum, item) => {
                if (item.id.startsWith('manual-')) return sum;
                if (item.product.id !== ctx.product.id || item.batchId !== ctx.batchContext?.batchId) return sum;
                return sum + Math.max(0, Number(item.quantity) || 0) * resolveCartItemConversionRate(item);
            }, 0);
            const otherBatchesInCart = Math.max(0, allProdInCart - sameBatchInCart);
            const heldBatchBonus = Math.max(0, Number(effectiveHeldBonusByKey?.[`${ctx.product.id}::${ctx.batchContext.batchId}`]) || 0);
            const effectiveProdStock = ctx.product.quantityOnHand + heldProdBonus;
            const rawBatchAvail = (ctx.batchContext.availableQty ?? ctx.product.quantityOnHand) + heldBatchBonus;
            const cappedAvail = Math.min(rawBatchAvail, Math.max(0, effectiveProdStock - otherBatchesInCart));
            return {
                effectiveBatchContext: { ...ctx.batchContext, availableQty: cappedAvail },
                alreadyInCartBaseQty: sameBatchInCart,
            };
        }

        return {
            effectiveBatchContext:
                heldProdBonus > 0
                    ? { ...ctx.batchContext, availableQty: ctx.product.quantityOnHand + heldProdBonus }
                    : ctx.batchContext,
            alreadyInCartBaseQty: allProdInCart,
        };
    }, [unitSelectContext, currentTab.cart, effectiveHeldBonusByKey]);

    return (
        <div className="pos-page-wrapper">
            {/* 1. Header Toolbar */}
            <PosHeader
                onOpenInventoryLookup={() => {
                    setInventoryLookupProduct(null);
                    setInventoryLookupCartItemId(null);
                    setIsInventoryLookupOpen(true);
                }}
                onOpenAddProductModal={(prefill) => setQuickAddProductName(prefill ?? '')}
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                onBarcodeSubmit={handleBarcodeSubmit}
                products={products}
                onSelectProduct={handleAddToCart}
                tabs={tabs}
                activeTabId={activeTabId}
                onSelectTab={setActiveTabId}
                onCloseTab={handleCloseTab}
                onAddTab={handleAddTab}
                currentShift={currentShift}
                onOpenCashMovement={() => setIsCashMovementModalOpen(true)}
                // [Đóng ca] Nút Đóng ca trên thanh Header POS
                onOpenCloseShift={() => setIsCloseShiftModalOpen(true)}
                onNotify={showToast}
                // [Mở ca] Nút Mở ca trên thanh Header POS (kiểm tra quyền HR trước khi mở modal)
                onOpenShift={() => {
                    if (!isStoreOwner && !canOpenShift) {
                        showToast(cashierEligibility?.reason || 'Không đủ điều kiện mở ca.', 'error');
                        return;
                    }
                    setIsOpenShiftModalOpen(true);
                }}
            />

            {/* [Mở ca / Đóng ca] Các banner trạng thái ca: chưa mở ca, bị khóa/hết giờ cần OT (vẫn cho Đóng ca), sắp hết ca */}
            {!isStoreOwner && !currentShift && canOpenShift && (
                <div className="pos-shift-banner pos-shift-banner--warning">
                    <div className="pos-shift-banner-content">
                        <AlertTriangle size={18} className="pos-shift-banner-icon" />
                        <div>
                            <strong className="pos-shift-banner-title">Chưa mở ca bán hàng</strong>
                            <span className="pos-shift-banner-sub">Mở ca để bắt đầu bán.</span>
                        </div>
                    </div>
                    <button type="button" className="pos-btn-primary pos-shift-banner-action" onClick={() => setIsOpenShiftModalOpen(true)}>
                        Mở ca
                    </button>
                </div>
            )}

            {!isStoreOwner && cashierEligibility && !canSellInShift && (
                <div className="pos-shift-banner pos-shift-banner--danger">
                    <div className="pos-shift-banner-content">
                        <ShieldAlert size={18} className="pos-shift-banner-icon" />
                        <div>
                            <strong className="pos-shift-banner-title">{shiftBlockedBannerTitle}</strong>
                            <span className="pos-shift-banner-sub">
                                {cashierEligibility.reason || 'Bạn chưa có lịch trực hợp lệ tại chi nhánh này.'}
                            </span>
                        </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                        {cashierEligibility.reasonCode === 'NOT_CHECKED_IN' && (
                            <button
                                type="button"
                                className="pos-btn-primary pos-shift-banner-action"
                                onClick={() => navigate('/employee/attendance')}
                            >
                                Chấm công
                            </button>
                        )}
                        {cashierEligibility.reasonCode === 'SHIFT_EXPIRED_NEED_OT' && (
                            <>
                                <button
                                    type="button"
                                    className="pos-shift-lockdown-btn"
                                    onClick={() => navigate('/employee/attendance')}
                                >
                                    Gửi OT
                                </button>
                                {currentShift && canCloseShift && (
                                    <button
                                        type="button"
                                        className="pos-btn-primary pos-shift-banner-action"
                                        onClick={() => setIsCloseShiftModalOpen(true)}
                                    >
                                        Đóng ca
                                    </button>
                                )}
                            </>
                        )}
                        {cashierEligibility.reasonCode !== 'NOT_CHECKED_IN' &&
                            cashierEligibility.reasonCode !== 'SHIFT_EXPIRED_NEED_OT' && (
                                <span className="pos-shift-banner-lock-badge">Khóa bán hàng</span>
                            )}
                    </div>
                </div>
            )}

            {!isStoreOwner && currentShift && canSellInShift && !isShiftClosing && shiftEndingSoonLabel && (
                <div className="pos-shift-banner pos-shift-banner--warning">
                    <div className="pos-shift-banner-content">
                        <Clock size={18} className="pos-shift-banner-icon" />
                        <span>
                            Ca kết thúc lúc <strong>{shiftEndingSoonLabel}</strong>. Gửi OT nếu cần bán tiếp.
                        </span>
                    </div>
                    <button
                        type="button"
                        className="pos-shift-lockdown-btn"
                        onClick={() => navigate('/employee/attendance')}
                    >
                        Gửi OT
                    </button>
                </div>
            )}

            {!isStoreOwner && isShiftClosing && (
                <div className="pos-shift-lockdown-bar">
                    <div className="pos-shift-banner-content">
                        <AlertOctagon size={18} className="pos-shift-banner-icon" />
                        <span>
                            <strong>Ca đang kiểm đếm chốt ca.</strong> Tạm khóa thanh toán đơn mới.
                        </span>
                    </div>
                    <button type="button" className="pos-shift-lockdown-btn" onClick={() => setIsCloseShiftModalOpen(true)}>
                        Tiếp tục chốt ca
                    </button>
                </div>
            )}

            {/* 2. Main Body Split */}
            <div className={`pos-main-body ${isCatalogModalOpen ? 'is-normal-mode' : ''}`}>
                {/* Cột trái: Giỏ hàng */}
                <div className="pos-left-column">
                    <PosCartTable
                        cart={currentTab.cart}
                        onUpdateQuantity={handleUpdateQuantity}
                        onRemoveItem={handleRemoveItem}
                        onUpdateItemUnit={handleUpdateItemUnit}
                        onOpenInventoryLookup={(product, cartItemId) => {
                            setInventoryLookupProduct(product ?? null);
                            setInventoryLookupCartItemId(cartItemId ?? null);
                            setIsInventoryLookupOpen(true);
                        }}
                        onDuplicateItemLine={handleDuplicateCartLine}
                        onClearItemBatch={handleClearItemBatch}
                        onOpenUnitSelect={handleOpenUnitSelectForItem}
                        onAddSalesLine={handleAddManualSalesLine}
                        categories={branchCategories}
                        onManualSkuLookup={handleManualSkuLookup}
                        onUpdateManualItem={handleUpdateManualItem}
                        orderNote={currentTab.note}
                        onOrderNoteChange={(note) => updateCurrentTab({ note })}
                        stockViolations={cartStockViolations}
                        heldBonusByKey={effectiveHeldBonusByKey}
                    />
                </div>

                {/* Cột phải: Bán thường (Danh sách sản phẩm inline) hoặc Bán nhanh (Thanh toán) */}
                <div className="pos-right-column">
                    {isCatalogModalOpen ? (
                        <PosInlineCatalogPanel
                            products={products}
                            categories={branchCategories}
                            onAddToCart={handleAddToCart}
                            finalAmount={finalAmount}
                            totalItemQuantity={totalItemQuantity}
                            onProceedToPayment={() => setIsCatalogModalOpen(false)}
                            customer={currentTab.customer}
                            onSelectCustomer={(cust) => updateCurrentTab({ customer: cust })}
                            onOpenAddCustomerModal={() => setIsAddCustomerOpen(true)}
                            customerSearchList={customers}
                            onClose={() => setIsCatalogModalOpen(false)}
                        />
                    ) : (
                        <PosPaymentPanel
                            customer={currentTab.customer}
                            onSelectCustomer={(cust) => updateCurrentTab({ customer: cust })}
                            onOpenAddCustomerModal={() => setIsAddCustomerOpen(true)}
                            totalItemAmount={totalItemAmount}
                            totalItemQuantity={totalItemQuantity}
                            orderDiscountPercent={currentTab.orderDiscountPercent}
                            orderDiscountAmount={orderDiscountAmount}
                            couponCode={currentTab.couponCode}
                            onCouponCodeChange={(code) => {
                                updateCurrentTab({ couponCode: code });
                                setVoucherDiscount(0);
                                setCouponStatusText('');
                            }}
                            couponDiscountAmount={couponDiscountAmount}
                            onValidateCoupon={handleValidateCoupon}
                            isValidatingCoupon={isValidatingCoupon}
                            couponStatusText={couponStatusText}
                            usePoints={currentTab.usePoints}
                            onToggleUsePoints={(use) =>
                                updateCurrentTab({
                                    usePoints: use,
                                    pointsToRedeem: use ? maxPointsCanUse : undefined,
                                })
                            }
                            pointsDeduction={pointsDeduction}
                            pointsToRedeem={currentTab.usePoints ? (currentTab.pointsToRedeem ?? maxPointsCanUse) : maxPointsCanUse}
                            maxPointsCanUse={maxPointsCanUse}
                            maxRedemptionPercent={maxRedemptionPercent}
                            onPointsToRedeemChange={(pts) => updateCurrentTab({ pointsToRedeem: pts })}
                            isCustomPointsBelowMin={isCustomPointsBelowMin}
                            minPointsRequired={minPointsRequired}
                            isPointsBlockedByPromo={isPointsBlockedByPromo}
                            isLoyaltyEnabled={isLoyaltyEnabled}
                            appliedPromotions={effectivePromoLabels}
                            giftItems={effectiveGiftItems}
                            paymentMethod={currentTab.paymentMethod}
                            onPaymentMethodChange={(pm) => {
                                if (pm === 'debt') {
                                    updateCurrentTab({ paymentMethod: pm, cashTendered: 0 });
                                } else {
                                    updateCurrentTab({ paymentMethod: pm });
                                }
                            }}
                            cashTendered={currentTab.cashTendered}
                            onCashTenderedChange={(val) => updateCurrentTab({ cashTendered: val })}
                            splitPayment={currentTab.splitPayment}
                            onSplitPaymentChange={(next) => updateCurrentTab({ splitPayment: next })}
                            onOpenVietQrModal={handleStartVietQrPayment}
                            onSubmitCheckout={handleCheckoutSubmit}
                            customerSearchList={customers}
                            isCheckoutDisabled={Boolean(shiftBlockedReason)}
                            disabledReason={shiftBlockedReason}
                            disabledTooltip={shiftBlockedTooltip}
                        />
                    )}
                </div>
            </div>

            {/* 2b. Bottom Footer Bar (Chế độ bán & Chi nhánh) */}
            <footer className="pos-kv-footer">
                <div className="pos-kv-footer-modes">
                    <button
                        type="button"
                        className={`pos-kv-footer-mode ${!isCatalogModalOpen ? 'active' : ''}`}
                        onClick={() => setIsCatalogModalOpen(false)}
                    >
                        <Zap size={14} />
                        <span>Bán nhanh</span>
                    </button>
                    <button
                        type="button"
                        className={`pos-kv-footer-mode ${isCatalogModalOpen ? 'active' : ''}`}
                        onClick={() => setIsCatalogModalOpen(true)}
                    >
                        <Clock size={14} />
                        <span>Bán thường</span>
                    </button>
                </div>

                <div className="pos-kv-footer-right">
                    <PosBranchPopover
                        branches={availableBranches}
                        selectedBranchId={activeBranch.id || availableBranches[0]?.id || ''}
                        activeBranchName={activeBranch.name}
                        canSwitch={isStoreOwner}
                        onSelectBranch={handleSelectBranch}
                    />
                </div>
            </footer>

            {/* Modal nhập nhanh tồn kho tại quầy cho sản phẩm đã có nhưng đang hết tồn (tự lấy giá vốn từ Products.CostPrice) */}
            {quickStockInTarget && (
                <div
                    className="pos-modal-overlay"
                    onClick={(e) => {
                        if (e.target === e.currentTarget && !isQuickStockInSaving) {
                            setQuickStockInTarget(null);
                            setQuickStockInError(null);
                        }
                    }}
                >
                    <div className="pos-modal-dialog pos-kv-clean-modal" style={{ maxWidth: 420 }}>
                        <div className="pos-kv-clean-modal-header">
                            <h3>Nhập nhanh tồn kho</h3>
                            <button
                                type="button"
                                className="pos-kv-clean-modal-close"
                                onClick={() => {
                                    setQuickStockInTarget(null);
                                    setQuickStockInError(null);
                                }}
                                disabled={isQuickStockInSaving}
                                aria-label="Đóng"
                            >
                                ×
                            </button>
                        </div>
                        <form
                            onSubmit={async (e) => {
                                e.preventDefault();
                                if (isQuickStockInSaving) return;
                                setQuickStockInError(null);
                                const rawQty = Number(quickStockInQty);
                                const parsedQty = quickStockInTarget.sellRawByWeight
                                    ? Math.round(rawQty * 1000) / 1000
                                    : Math.floor(rawQty);
                                if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
                                    const errMsg = 'Số lượng nhập phải lớn hơn 0.';
                                    setQuickStockInError(errMsg);
                                    showToast(errMsg, 'error');
                                    return;
                                }
                                const parsedCost = quickStockInCost.trim() === '' ? undefined : Number(quickStockInCost);
                                if (parsedCost !== undefined && (!Number.isFinite(parsedCost) || parsedCost < 0)) {
                                    const errMsg = 'Giá vốn không hợp lệ.';
                                    setQuickStockInError(errMsg);
                                    showToast(errMsg, 'error');
                                    return;
                                }
                                const trimmedExpiry = quickStockInExpiry.trim();
                                try {
                                    setIsQuickStockInSaving(true);
                                    const updatedProd = await posOrderApi.quickStockInProduct(quickStockInTarget.id, {
                                        branchId: activeBranch.id,
                                        quantity: parsedQty,
                                        costPrice: parsedCost,
                                        expiryDate: quickStockInTarget.hasBatches && trimmedExpiry ? trimmedExpiry : null,
                                    });
                                    setProducts((prev) => [updatedProd, ...prev.filter((p) => p.id !== updatedProd.id)]);
                                    setQuickStockInTarget(null);
                                    setQuickStockInError(null);
                                    handleAddToCart(updatedProd);
                                    showToast(`Đã nhập ${parsedQty} ${updatedProd.baseUnit} "${updatedProd.name}" và thêm vào đơn.`, 'success');
                                } catch (err: unknown) {
                                    const errMsg = extractPosApiError(err, 'Không thể nhập tồn kho.');
                                    setQuickStockInError(errMsg);
                                    showToast(errMsg, 'error');
                                } finally {
                                    setIsQuickStockInSaving(false);
                                }
                            }}
                        >
                            <div className="pos-kv-clean-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                                <div style={{ fontSize: 13, lineHeight: 1.5, color: '#475569' }}>
                                    <b>{quickStockInTarget.name}</b> hiện đã hết hàng.
                                </div>
                                {quickStockInError && (
                                    <div
                                        role="alert"
                                        style={{
                                            padding: '10px 12px',
                                            borderRadius: 6,
                                            border: '1px solid #fecaca',
                                            backgroundColor: '#fef2f2',
                                            color: '#b91c1c',
                                            fontSize: 13,
                                            lineHeight: 1.45,
                                        }}
                                    >
                                        {quickStockInError}
                                    </div>
                                )}
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                                    <label htmlFor="quick-stock-in-qty" style={{ fontSize: 13, fontWeight: 600, color: '#1e293b' }}>
                                        Số lượng ({quickStockInTarget.baseUnit}) *
                                    </label>
                                    <input
                                        id="quick-stock-in-qty"
                                        type="number"
                                        min={quickStockInTarget.sellRawByWeight ? 0.01 : 1}
                                        step={quickStockInTarget.sellRawByWeight ? 'any' : 1}
                                        value={quickStockInQty}
                                        onChange={(e) => {
                                            setQuickStockInQty(e.target.value);
                                            if (quickStockInError) setQuickStockInError(null);
                                        }}
                                        style={{
                                            width: '100%',
                                            height: 36,
                                            padding: '6px 10px',
                                            border: '1px solid #cbd5e1',
                                            borderRadius: 6,
                                            fontSize: 13,
                                            color: '#0f172a',
                                            backgroundColor: '#ffffff',
                                            boxSizing: 'border-box',
                                        }}
                                        autoFocus
                                    />
                                </div>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                                    <label htmlFor="quick-stock-in-cost" style={{ fontSize: 13, fontWeight: 600, color: '#1e293b' }}>
                                        Giá vốn / {quickStockInTarget.baseUnit}
                                    </label>
                                    <input
                                        id="quick-stock-in-cost"
                                        type="number"
                                        min={0}
                                        step={1}
                                        value={quickStockInCost}
                                        onChange={(e) => {
                                            setQuickStockInCost(e.target.value);
                                            if (quickStockInError) setQuickStockInError(null);
                                        }}
                                        placeholder={quickStockInTarget.costPrice > 0 ? String(quickStockInTarget.costPrice) : '0'}
                                        style={{
                                            width: '100%',
                                            height: 36,
                                            padding: '6px 10px',
                                            border: '1px solid #cbd5e1',
                                            borderRadius: 6,
                                            fontSize: 13,
                                            color: '#0f172a',
                                            backgroundColor: '#ffffff',
                                            boxSizing: 'border-box',
                                        }}
                                    />
                                </div>
                                {quickStockInTarget.hasBatches && (
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                                        <label htmlFor="quick-stock-in-expiry" style={{ fontSize: 13, fontWeight: 600, color: '#1e293b' }}>
                                            Hạn sử dụng
                                        </label>
                                        <input
                                            id="quick-stock-in-expiry"
                                            type="date"
                                            value={quickStockInExpiry}
                                            onChange={(e) => {
                                                setQuickStockInExpiry(e.target.value);
                                                if (quickStockInError) setQuickStockInError(null);
                                            }}
                                            style={{
                                                width: '100%',
                                                height: 36,
                                                padding: '6px 10px',
                                                border: '1px solid #cbd5e1',
                                                borderRadius: 6,
                                                fontSize: 13,
                                                color: '#0f172a',
                                                backgroundColor: '#ffffff',
                                                boxSizing: 'border-box',
                                            }}
                                        />
                                    </div>
                                )}
                            </div>
                            <div className="pos-kv-clean-modal-footer">
                                <button
                                    type="button"
                                    className="pos-kv-btn-cancel"
                                    onClick={() => {
                                        setQuickStockInTarget(null);
                                        setQuickStockInError(null);
                                    }}
                                    disabled={isQuickStockInSaving}
                                >
                                    Đóng
                                </button>
                                <button type="submit" className="pos-kv-btn-save" disabled={isQuickStockInSaving}>
                                    {isQuickStockInSaving ? 'Đang nhập...' : 'Nhập & thêm'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* 3. Các Modals Nghiệp Vụ */}
            <QuickAddProductModal
                isOpen={quickAddProductName !== null}
                branchId={activeBranch.id}
                initialName={quickAddProductName ?? ''}
                onClose={() => setQuickAddProductName(null)}
                onCreated={(newProd) => {
                    setProducts((prev) => [newProd, ...prev.filter((p) => p.id !== newProd.id)]);
                    setSearchQuery('');
                    handleAddToCart(newProd);
                    showToast(`Đã thêm nhanh "${newProd.name}" (tồn ${newProd.quantityOnHand}) vào đơn hàng!`);
                }}
            />

            <PosUnitSelectModal
                isOpen={Boolean(unitSelectContext)}
                product={unitSelectContext?.product ?? null}
                batchContext={unitSelectModalState.effectiveBatchContext}
                alreadyInCartBaseQty={unitSelectModalState.alreadyInCartBaseQty}
                onClose={() => setUnitSelectContext(null)}
                onSelectUnit={handleSelectUnitFromModal}
                onSelectMultipleUnits={(prod, selections) => {
                    if (handleAddMultipleUnitsToCart(prod, selections, unitSelectContext?.batchContext)) {
                        setUnitSelectContext(null);
                    }
                }}
            />

            <AddCustomerModal
                isOpen={isAddCustomerOpen}
                onClose={() => setIsAddCustomerOpen(false)}
                onSave={(newCust) => {
                    setCustomers((prev) => [newCust, ...prev.filter((c) => c.id !== newCust.id && c.phone !== newCust.phone)]);
                    updateCurrentTab({ customer: newCust });
                    showToast(`Đã lưu khách hàng "${newCust.name}" vào CSDL thành công!`);
                    posOrderApi.getAllCustomers().then((apiCusts) => {
                        if (apiCusts && apiCusts.length > 0) setCustomers(apiCusts);
                    }).catch(() => { });
                }}
            />

            <VietQrModal
                isOpen={isVietQrOpen}
                branchId={activeBranch.id}
                orderCode={pendingPaymentOrder?.orderCode || ''}
                amount={pendingPaymentOrder?.qrAmount ?? pendingPaymentOrder?.finalAmount ?? finalAmount}
                expiresAtMs={pendingPaymentOrder?.qrExpiresAtMs}
                realtimePaymentEvent={realtimePaymentEvent}
                onClose={handleDismissVietQrModal}
                onCancelOrder={pendingPaymentOrder ? handleCancelPendingVietQrPayment : undefined}
                onConfirmAndPrint={async () => {
                    await executeCompleteCheckout(undefined, false, { rethrowError: true });
                    setIsVietQrOpen(false);
                }}
                onSettleRemainingByCash={async () => {
                    await executeCompleteCheckout(undefined, false, {
                        remainingSettlementMethod: 'CASH',
                        rethrowError: true,
                    });
                    setIsVietQrOpen(false);
                }}
                onRefundOverpaymentAndPrint={async () => {
                    await executeCompleteCheckout(undefined, false, {
                        refundOverpayment: true,
                        rethrowError: true,
                    });
                    setIsVietQrOpen(false);
                }}
            />

            <PosInventoryLookupModal
                isOpen={isInventoryLookupOpen}
                onClose={() => {
                    setIsInventoryLookupOpen(false);
                    setInventoryLookupProduct(null);
                    setInventoryLookupCartItemId(null);
                }}
                currentBranchId={activeBranch.id}
                currentBranchName={activeBranch.name}
                products={products}
                lockedProduct={inventoryLookupProduct}
                cart={currentTab.cart}
                onSelectBatchToCart={handleSelectBatchFromLookup}
            />

            <PosReceiptModal
                isOpen={isReceiptModalOpen}
                receiptData={receiptData}
                onClose={handleCloseReceiptModal}
            />

            {/* 4. [Mở ca / Đóng ca] Modals Quản lý Ca POS & Phân Quyền (ẩn đối với Chủ cửa hàng / Admin) */}
            {/* [Mở ca] Modal nhập tiền mặt đầu ca & mở ca mới */}
            {!isStoreOwner && (
                <EmployeeOpenWorkShiftModal
                    isOpen={isOpenShiftModalOpen}
                    branchId={activeBranch.id}
                    branchName={activeBranch.name}
                    activeSchedule={cashierEligibility?.activeSchedule}
                    canCancel={true}
                    onCancel={() => setIsOpenShiftModalOpen(false)}
                    onShiftOpened={(openedSummary) => {
                        setIsOpenShiftModalOpen(false);
                        showToast(`Đã mở ${openedSummary.shiftName} (${openedSummary.shiftCode}).`);
                        void checkShiftStatus({ suppressAutoOpenModal: true });
                    }}
                />
            )}

            {!isStoreOwner && currentShift && (
                <CashMovementModal
                    isOpen={isCashMovementModalOpen}
                    shift={currentShift}
                    onClose={() => setIsCashMovementModalOpen(false)}
                    onMovementAdded={() => {
                        showToast('Đã ghi nhận phiếu thu/chi két!');
                        checkShiftStatus();
                    }}
                />
            )}

            {/* [Đóng ca] Modal chốt ca 2 bước & phiếu bàn giao két */}
            {!isStoreOwner && currentShift && (
                <EmployeeCloseWorkShiftModal
                    isOpen={isCloseShiftModalOpen}
                    shiftId={currentShift.id}
                    branchName={activeBranch.name}
                    onClose={() => {
                        setIsCloseShiftModalOpen(false);
                        checkShiftStatus();
                    }}
                    onShiftClosed={(_closed) => {
                        setCurrentShift(null);
                        setIsCloseShiftModalOpen(false);
                        setIsOpenShiftModalOpen(false);
                        showToast('Đã chốt ca làm việc.');
                        setConfirmDialog({
                            title: 'Đã chốt ca POS',
                            message: 'Chuyển sang trang Chấm công để Check-out ra ca?',
                            confirmLabel: 'Đi Check-out',
                            onConfirm: () => {
                                setConfirmDialog(null);
                                navigate('/employee/attendance');
                            },
                        });
                        void checkShiftStatus({ suppressAutoOpenModal: true });
                    }}
                />
            )}

            {toast && (
                <AdminToast
                    toast={toast}
                    onClose={() => {
                        if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
                        setToast(null);
                    }}
                />
            )}

            <ConfirmDialog
                isOpen={Boolean(confirmDialog)}
                title={confirmDialog?.title}
                message={confirmDialog?.message || ''}
                confirmLabel={confirmDialog?.confirmLabel}
                variant={confirmDialog?.variant}
                onConfirm={() => confirmDialog?.onConfirm()}
                onCancel={() => setConfirmDialog(null)}
            />
        </div>
    );
};
