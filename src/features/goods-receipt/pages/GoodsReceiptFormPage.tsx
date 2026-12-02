import { useState, useEffect, useCallback } from 'react';
import type { FC } from 'react';
import { useNavigate, useParams, useSearchParams, useLocation } from 'react-router-dom';
import {
  PackageCheck,
  ArrowLeft,
  Loader2,
} from 'lucide-react';
import type {
  GrnItemDetail,
  GrnStatus,
  PaymentMethod,
  PaymentTerm,
  PoLookupOption,
  UserRole,
} from '../types/grn.types';
import { goodsReceiptApi, type BackendGoodsReceiptDto } from '../api/goodsReceiptApi';
import { branchApi } from '../../purchase-order/api/branchApi';
import { GrnFormHeaderCard, type GrnBranchOption } from '../components/form/GrnFormHeaderCard';
import { GrnProductEntryTable } from '../components/form/GrnProductEntryTable';
import { GrnFormFooter } from '../components/form/GrnFormFooter';
import { GrnMismatchConfirmModal } from '../components/form/GrnMismatchConfirmModal';
import { GrnPrintPreviewModal } from '../components/form/GrnPrintPreviewModal';
import { GrnCreateBatchModal } from '../components/form/GrnCreateBatchModal';
import { AdminToast, type ToastState } from '../../admin/components';
import { useAuthStore } from '../../../stores/useAuthStore';
import {
  formatDeliveryDateGateMessage,
  isDeliveryDateReached,
  toDeliveryDateKey,
} from '../../purchase-order/lib/deliveryDateGate';
import '../../purchase-order/purchase-order.css';

const mapPaymentMethod = (method: PaymentMethod): string => {
  if (method === 'Cash') return 'CASH';
  if (method === 'Bank') return 'BANK';
  return 'AP';
};

const toDateInput = (value?: string | null): string => {
  if (!value) return '';
  const s = String(value);
  return s.length >= 10 ? s.slice(0, 10) : s;
};

/** Tự sinh mã lô: BAT-{SKU}-{YYYYMMDD}[-n] · đổi hàng dùng BAT-EX-… để không trùng lô trả */
const generateBatchCode = (productCode: string, lotIndex = 1, isExchange = false): string => {
  const now = new Date();
  const ymd = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('');
  const sku = (productCode || 'SKU').replace(/\s+/g, '').slice(0, 12).toUpperCase() || 'SKU';
  const base = isExchange ? `BAT-EX-${sku}-${ymd}` : `BAT-${sku}-${ymd}`;
  return lotIndex > 1 ? `${base}-${lotIndex}` : base;
};

const mapDtoToItems = (dto: BackendGoodsReceiptDto): GrnItemDetail[] =>
  (dto.lines ?? []).map((l) => {
    const manageBatch = !!(
      l.hasBatches ||
      l.batchCode ||
      l.manufactureDate ||
      l.expiryDate
    );
    return {
      id: l.id,
      productId: l.productId,
      purchaseOrderDetailId: l.purchaseOrderDetailId,
      productCode: l.productCode,
      productName: l.productName,
      unit: l.unit,
      orderedQty: l.orderedQty,
      receivedQty: l.acceptedQty ?? l.deliveredQty,
      acceptedQty: l.acceptedQty ?? l.deliveredQty,
      rejectedQty: l.rejectedQty ?? 0,
      shortageQty: l.shortageQty,
      differenceQty: l.differenceQty,
      unitPrice: l.unitPrice,
      lineTotal: l.lineAmount,
      batchCode: l.batchCode || (manageBatch ? generateBatchCode(l.productCode) : ''),
      manufactureDate: toDateInput(l.manufactureDate),
      expiryDate: toDateInput(l.expiryDate),
      hasBatches: l.hasBatches,
      manageBatch,
      isSplitLine: false,
      rejectionReason: l.rejectionReason as any,
      rejectionNote: l.rejectionNote,
      note: l.note,
    };
  });

export const GoodsReceiptFormPage: FC<{ defaultRole?: UserRole }> = ({
  defaultRole = 'store_owner',
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();

  const roleParam = searchParams.get('role') as UserRole | null;
  const role: UserRole = roleParam || defaultRole;
  const employeeBranchId = searchParams.get('branch') || '';
  const authUserFullName = useAuthStore((s) => s.user?.fullName);

  const isCreateMode = !id || id === 'create';
  const isConfirmMode = location.pathname.endsWith('/confirm');
  const isEditMode = location.pathname.includes('/edit');
  const [receiptStatus, setReceiptStatus] = useState<string>('');

  const listPath =
    role === 'employee'
      ? `/employee/goods-receipts?branch=${encodeURIComponent(employeeBranchId)}&role=employee`
      : '/store-owner/goods-receipts';

  const [availablePos, setAvailablePos] = useState<PoLookupOption[]>([]);
  const [branches, setBranches] = useState<GrnBranchOption[]>([]);
  const [selectedPoId, setSelectedPoId] = useState<string>('');
  const [supplierId, setSupplierId] = useState<string>('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  /** Khóa khi lưu, khi xem chi tiết (:id mà không phải confirm/edit), hoặc khi phiếu đã COMPLETED/CANCELLED */
  const isReadOnly =
    isSaving ||
    (!isCreateMode && !isConfirmMode && !isEditMode) ||
    (!isCreateMode && !!receiptStatus && receiptStatus !== 'DRAFT');

  const [grnNo, setGrnNo] = useState<string>('(Tự sinh khi lưu)');
  const [branchId, setBranchId] = useState<string>(employeeBranchId || '');
  const [poReference, setPoReference] = useState<string>(
    () => searchParams.get('poCode') || searchParams.get('po') || ''
  );
  const [supplierName, setSupplierName] = useState('');
  const [supplierCode, setSupplierCode] = useState('');
  const [receiptTime, setReceiptTime] = useState<string>(() => {
    const now = new Date();
    const d = String(now.getDate()).padStart(2, '0');
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const y = now.getFullYear();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    return `${d}/${m}/${y} ${hh}:${mm}`;
  });
  const [invoiceNo, setInvoiceNo] = useState('');
  const [createdBy, setCreatedBy] = useState<string>(
    () => authUserFullName?.trim() || (role === 'employee' ? 'Nhân viên kho' : 'Chủ cửa hàng')
  );
  const [paymentTerm, setPaymentTerm] = useState<PaymentTerm>('30');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [notes, setNotes] = useState('');
  const [poDeliveryDate, setPoDeliveryDate] = useState<string | null>(null);
  const [items, setItems] = useState<GrnItemDetail[]>([]);
  const [newBatchItemId, setNewBatchItemId] = useState<string>();
  const newBatchItem = items.find((item) => item.id === newBatchItemId);
  // GRN không nhập CK/VAT lúc nhận — luôn 0; BE còn field nên vẫn gửi 0.
  const discountAmount = 0;
  const vatPercent = 0;

  const [isMismatchModalOpen, setIsMismatchModalOpen] = useState(false);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const showToast = (message: string, type: ToastState['type'] = 'success') => {
    setToast({ id: Date.now().toString(), message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const loadExisting = useCallback(async () => {
    if (!id || id === 'create') return;
    setIsLoading(true);
    try {
      const dto = await goodsReceiptApi.getGoodsReceiptById(id);
      if (!dto) {
        showToast('Không tìm thấy phiếu nhập kho.', 'error');
        navigate(listPath);
        return;
      }
      setReceiptStatus(dto.status || '');
      setGrnNo(dto.code);
      setBranchId(dto.branchId);
      setPoReference(dto.purchaseOrderCode || '');
      setSelectedPoId(dto.purchaseOrderId || '');
      setSupplierId(dto.supplierId);
      setSupplierName(dto.supplierName);
      setSupplierCode(dto.supplierCode);
      setInvoiceNo(dto.invoiceNo || '');
      setNotes(dto.note || '');
      if (dto.receivedAtUtc) {
        const d = new Date(dto.receivedAtUtc);
        const day = String(d.getDate()).padStart(2, '0');
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const year = d.getFullYear();
        const hh = String(d.getHours()).padStart(2, '0');
        const mm = String(d.getMinutes()).padStart(2, '0');
        setReceiptTime(`${day}/${month}/${year} ${hh}:${mm}`);
      }
      if (dto.receiverName || dto.confirmedByName) {
        setCreatedBy((dto.receiverName || dto.confirmedByName || '').trim() || '—');
      } else if (authUserFullName?.trim()) {
        setCreatedBy(authUserFullName.trim());
      } else {
        setCreatedBy('—');
      }
      if (dto.paymentMethod) {
        setPaymentMethod(dto.paymentMethod as PaymentMethod);
      }
      setItems(mapDtoToItems(dto));
      if (dto.status && dto.status !== 'DRAFT' && (isConfirmMode || isEditMode)) {
        showToast('Phiếu này không còn ở trạng thái nháp — chuyển sang xem chi tiết.', 'info');
        navigate(
          role === 'employee'
            ? `/employee/goods-receipts/${id}?branch=${encodeURIComponent(employeeBranchId)}&role=employee`
            : `/store-owner/goods-receipts/${id}`
        );
      }
    } catch (err: any) {
      showToast(err.message || 'Không thể tải phiếu nhập kho.', 'error');
    } finally {
      setIsLoading(false);
    }
  }, [id, listPath, navigate, isConfirmMode, isEditMode, role, employeeBranchId]);

  const loadPoLookup = useCallback(async () => {
    if (!isCreateMode) return;

    const paramPoCode = searchParams.get('poCode');
    const paramPoIdRaw = searchParams.get('po');
    // Chỉ nhận GUID đầy đủ — tránh JSON.stringify(order) / id cắt cụt từ link cũ
    const paramPoId =
      paramPoIdRaw &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(paramPoIdRaw)
        ? paramPoIdRaw
        : null;

    // Gắn mã PO từ URL ngay — tránh select trống trong lúc chờ API / khi PO chưa có trong lookup
    if (paramPoCode) {
      setPoReference(paramPoCode);
    }

    try {
      const branchFilter = role === 'employee' && employeeBranchId ? employeeBranchId : undefined;
      const pos = await goodsReceiptApi.getPoLookup(branchFilter);

      const matched = pos.find(
        (p) =>
          (paramPoId && p.id.toLowerCase() === paramPoId.toLowerCase()) ||
          (paramPoCode != null && paramPoCode !== '' && p.poCode === paramPoCode)
      );

      if (matched) {
        setAvailablePos(pos);
        setPoReference(matched.poCode);
        setSelectedPoId(matched.id);
        setPoDeliveryDate(toDeliveryDateKey(matched.expectedDeliveryDate));
        return;
      }

      // PO deep-link chưa nằm trong lookup → vẫn hiện mã trên select + load chi tiết theo id
      if (paramPoId) {
        const stubPos =
          paramPoCode && !pos.some((p) => p.poCode === paramPoCode)
            ? [
                {
                  id: paramPoId,
                  poCode: paramPoCode,
                  branchId: '',
                  branchName: '',
                  supplierId: '',
                  supplierName: '',
                  supplierCode: '',
                  orderDate: '',
                  expectedDeliveryDate: '',
                  items: [],
                } as PoLookupOption,
                ...pos,
              ]
            : pos;
        setAvailablePos(stubPos);
        if (paramPoCode) setPoReference(paramPoCode);
        setSelectedPoId(paramPoId);
        return;
      }

      setAvailablePos(pos);
      if (paramPoCode) {
        setPoReference(paramPoCode);
        showToast(
          `Không tìm thấy đơn mua hàng ${paramPoCode} đủ điều kiện nhập kho (đã có phiếu nháp/hoàn tất hoặc trạng thái chưa cho phép).`,
          'error'
        );
      }
    } catch (err: any) {
      showToast(err.message || 'Không thể tải danh sách đơn mua hàng.', 'error');
    }
  }, [isCreateMode, role, employeeBranchId, searchParams]);

  useEffect(() => {
    const loadBranches = async () => {
      try {
        const res = await branchApi.getBranches({ status: 'active', pageIndex: 1, pageSize: 100 });
        const options = (res.items ?? []).map((b) => ({
          id: b.id,
          label: `${b.code || ''} — ${b.name}`.trim(),
        }));
        setBranches(options);
        if (!branchId && options[0] && role !== 'employee') {
          setBranchId(options[0].id);
        }
      } catch (err: any) {
        showToast(err.message || 'Không thể tải danh sách chi nhánh.', 'error');
      }
    };
    void loadBranches();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    void loadExisting();
  }, [loadExisting]);

  useEffect(() => {
    void loadPoLookup();
  }, [loadPoLookup]);

  useEffect(() => {
    // Phiếu đã tồn tại: không reload từ PO (sẽ lỗi PO_HAS_ACTIVE_RECEIPT)
    if (!selectedPoId || !isCreateMode) return;
    let cancelled = false;

    const loadDetails = async () => {
      try {
        const details = await goodsReceiptApi.getPoReceiptDetails(selectedPoId);
        if (!details || cancelled) return;

        // Deep-link ?po=&poCode= : luôn gắn mã PO gốc (kể cả khi PO chưa nằm trong po-lookup)
        if (details.code) {
          setPoReference(details.code);
          setAvailablePos((prev) => {
            if (prev.some((p) => p.id === details.id || p.poCode === details.code)) return prev;
            return [
              {
                id: details.id,
                poCode: details.code,
                branchId: details.branchId,
                branchName: details.branchName || details.branchCode || '',
                supplierId: details.supplierId,
                supplierName: details.supplierName,
                supplierCode: details.supplierCode,
                orderDate: '',
                expectedDeliveryDate: '',
                items: [],
              },
              ...prev,
            ];
          });
        }

        const deliveryKey = toDeliveryDateKey(details.deliveryDate);
        setPoDeliveryDate(deliveryKey);
        if (!isDeliveryDateReached(deliveryKey)) {
          showToast(formatDeliveryDateGateMessage(deliveryKey), 'warning');
          navigate(listPath);
          return;
        }

        setSupplierId(details.supplierId);
        setSupplierName(details.supplierName);
        setSupplierCode(details.supplierCode);
        // Chi nhánh nhận lấy từ PO; employee chỉ override khi URL có ?branch=
        setBranchId(
          role === 'employee' && employeeBranchId ? employeeBranchId : details.branchId
        );
        const isExchangePo =
          String(details.sourceType || '').toUpperCase() === 'SUPPLIER_RETURN';
        setItems(
          details.items.map((it, idx) => {
            const manageBatch = !!it.hasBatches;
            return {
              id: it.purchaseOrderDetailId,
              productId: it.productId,
              purchaseOrderDetailId: it.purchaseOrderDetailId,
              productCode: it.productCode,
              productName: it.productName,
              unit: it.unit,
              hasBatches: it.hasBatches,
              manageBatch,
              isSplitLine: false,
              orderedQty: it.orderedQty,
              receivedQty: it.orderedQty,
              acceptedQty: it.orderedQty,
              rejectedQty: 0,
              shortageQty: 0,
              differenceQty: 0,
              unitPrice: it.unitPrice,
              lineTotal: it.orderedQty * it.unitPrice,
              // Đổi hàng: luôn BAT-EX-… — không dùng BAT-SKU-ngày trùng lô hàng trả cận hạn
              batchCode: manageBatch
                ? generateBatchCode(it.productCode, idx + 1, isExchangePo)
                : '',
              manufactureDate: '',
              expiryDate: '',
            };
          })
        );
      } catch (err: any) {
        showToast(err.response?.data?.message || err.message || 'Không thể tải chi tiết đơn mua hàng.', 'error');
      }
    };

    void loadDetails();
    return () => {
      cancelled = true;
    };
  }, [selectedPoId, isCreateMode, role, employeeBranchId, listPath, navigate]);

  const handleItemChange = (itemId: string, field: keyof GrnItemDetail, value: any) => {
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== itemId) return it;
        const updated = { ...it, [field]: value };
        if (field === 'receivedQty') {
          const received = Number(value) || 0;
          updated.receivedQty = received;
          updated.acceptedQty = received;
          updated.rejectedQty = 0;
          updated.shortageQty = Math.max(0, updated.orderedQty - received);
          updated.differenceQty = received - updated.orderedQty;
          updated.lineTotal = received * updated.unitPrice;
        }
        // RULE-02: giá nhận = giá PO — không cho sửa unitPrice trên form
        if (field === 'unitPrice') {
          return it;
        }
        if (field === 'manageBatch') {
          if (value) {
            if (!updated.batchCode?.trim()) {
              const lotIndex =
                prev.filter(
                  (x) =>
                    String(x.purchaseOrderDetailId || x.productId) ===
                      String(updated.purchaseOrderDetailId || updated.productId) &&
                    !!x.manageBatch
                ).length + 1;
              updated.batchCode = generateBatchCode(updated.productCode, lotIndex);
            }
          } else {
            updated.batchCode = '';
            updated.manufactureDate = '';
            updated.expiryDate = '';
          }
        }
        // Ngày SX không được lớn hơn ngày hiện tại (không chọn ngày tương lai); HSD không được trước ngày SX
        if (field === 'manufactureDate') {
          const mfg = String(value || '');
          const todayVn = new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
          if (mfg && mfg > todayVn) {
            showToast('Ngày sản xuất không được chọn ngày trong tương lai (chỉ chọn hôm nay trở về trước).', 'error');
            return it;
          }
          if (mfg && updated.expiryDate && updated.expiryDate < mfg) {
            updated.expiryDate = '';
          }
        }
        if (field === 'expiryDate') {
          const exp = String(value || '');
          const mfg = updated.manufactureDate || '';
          if (exp && mfg && exp < mfg) {
            return it;
          }
        }
        return updated;
      })
    );
  };

  const handleSplitLot = (itemId: string, batch: {
    batchCode: string;
    manufactureDate: string;
    expiryDate: string;
  }) => {
    if (items.some((item) => item.productId === newBatchItem?.productId &&
      item.batchCode?.trim().toLowerCase() === batch.batchCode.toLowerCase())) {
      showToast('Mã lô đã có trên phiếu nhập này.', 'warning');
      return;
    }
    setItems((prev) => {
      const src = prev.find((it) => it.id === itemId);
      if (!src) return prev;
      const isManaged = Boolean(src.hasBatches ?? src.manageBatch);
      const newRow: GrnItemDetail = {
        ...src,
        id: `${src.purchaseOrderDetailId || src.productId}-split-${Date.now()}`,
        isSplitLine: true,
        hasBatches: isManaged,
        manageBatch: isManaged,
        receivedQty: 0,
        acceptedQty: 0,
        rejectedQty: 0,
        shortageQty: src.orderedQty,
        differenceQty: -src.orderedQty,
        lineTotal: 0,
        ...batch,
        rejectionReason: undefined,
      };
      const idx = prev.findIndex((it) => it.id === itemId);
      const next = [...prev];
      next.splice(idx + 1, 0, newRow);
      return next;
    });
    setNewBatchItemId(undefined);
    showToast('Đã thêm dòng lô cùng mã hàng. Điều chỉnh SL từng dòng (tổng ≤ SL đặt).', 'success');
  };

  const handleRemoveRow = (itemId: string) => {
    setItems((prev) => {
      const target = prev.find((it) => it.id === itemId);
      if (!target) return prev;
      const key = String(target.purchaseOrderDetailId || target.productId || target.productCode);
      const siblings = prev.filter(
        (it) => String(it.purchaseOrderDetailId || it.productId || it.productCode) === key
      );
      if (siblings.length <= 1) {
        showToast('Không thể xóa dòng gốc từ đơn mua hàng. Chỉ xóa được dòng tách lô.', 'error');
        return prev;
      }
      return prev.filter((it) => it.id !== itemId);
    });
  };

  const handlePoChange = (poCode: string) => {
    setPoReference(poCode);
    const matched = availablePos.find((p) => p.poCode === poCode);
    setSelectedPoId(matched?.id || '');
    if (!matched) {
      setItems([]);
      setSupplierId('');
      setSupplierName('');
      setSupplierCode('');
    }
  };

  const validateForm = (): boolean => {
    if (!selectedPoId || !poReference) {
      showToast('Vui lòng chọn đơn mua hàng nguồn trước khi hoàn tất!', 'error');
      return false;
    }
    if (!branchId) {
      showToast('Thiếu chi nhánh nhận hàng.', 'error');
      return false;
    }
    if (items.length === 0) {
      showToast('Danh sách hàng nhập không được để trống!', 'error');
      return false;
    }
    if (!isDeliveryDateReached(poDeliveryDate)) {
      showToast(formatDeliveryDateGateMessage(poDeliveryDate), 'warning');
      return false;
    }

    const groups = new Map<string, typeof items>();
    for (const it of items) {
      const key = String(it.purchaseOrderDetailId || it.productId || it.productCode);
      const list = groups.get(key) || [];
      list.push(it);
      groups.set(key, list);
    }

    for (const [, rows] of groups) {
      const ordered = rows[0].orderedQty;
      const sumReceived = rows.reduce((s, r) => s + (r.receivedQty || 0), 0);
      if (sumReceived > ordered) {
        showToast(
          `${rows[0].productCode}: tổng thực nhận các lô (${sumReceived}) vượt SL đặt (${ordered}).`,
          'error'
        );
        return false;
      }
      if (sumReceived < ordered) {
        const hasReason = rows.some((r) => !!r.rejectionReason);
        if (!hasReason) {
          showToast(
            `${rows[0].productCode}: thực nhận (${sumReceived}) < SL đặt (${ordered}) — bắt buộc chọn lý do từ chối/thiếu.`,
            'error'
          );
          return false;
        }
      }
    }

    const todayVn = new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
    for (const it of items) {
      const isBatch = Boolean(it.hasBatches ?? it.manageBatch);
      if (isBatch && (it.receivedQty || 0) > 0) {
        if (!it.manufactureDate?.trim()) {
          showToast(`${it.productCode}: đang quản lý theo lô — bắt buộc Ngày sản xuất.`, 'error');
          return false;
        }
        if (it.manufactureDate.trim() > todayVn) {
          showToast(
            `${it.productCode}: Ngày sản xuất không được chọn ngày trong tương lai (chỉ chọn hôm nay trở về trước).`,
            'error'
          );
          return false;
        }
        if (!it.expiryDate?.trim()) {
          showToast(`${it.productCode}: đang quản lý theo lô — bắt buộc Hạn sử dụng.`, 'error');
          return false;
        }
      }
    }

    return true;
  };

  const buildCreateCommand = (autoComplete: boolean) => ({
    purchaseOrderId: selectedPoId,
    supplierId,
    branchId,
    invoiceNo: invoiceNo || undefined,
    discountAmount,
    vatPercent,
    paymentMethod: mapPaymentMethod(paymentMethod),
    note: notes || undefined,
    autoComplete,
    lines: items.map((it) => {
      const delivered = it.receivedQty || 0;
      const key = String(it.purchaseOrderDetailId || it.productId || it.productCode);
      const siblings = items.filter(
        (x) => String(x.purchaseOrderDetailId || x.productId || x.productCode) === key
      );
      const ordered = siblings[0]?.orderedQty ?? it.orderedQty;
      const sumReceived = siblings.reduce((s, r) => s + (r.receivedQty || 0), 0);
      const isShort = sumReceived < ordered;
      const isFirstInGroup = siblings[0]?.id === it.id;
      const rejected = isFirstInGroup && isShort ? ordered - sumReceived : 0;
      const groupReason =
        siblings.find((r) => r.rejectionReason)?.rejectionReason || it.rejectionReason;
      const isBatch = Boolean(it.hasBatches ?? it.manageBatch);
      return {
        productId: it.productId,
        purchaseOrderDetailId: it.purchaseOrderDetailId,
        orderedQty: it.orderedQty,
        deliveredQty: delivered + rejected,
        acceptedQty: delivered,
        rejectedQty: rejected,
        unitPrice: it.unitPrice,
        manageBatch: isBatch,
        batchCode: isBatch ? it.batchCode || undefined : undefined,
        manufactureDate: isBatch ? it.manufactureDate || undefined : undefined,
        expiryDate: isBatch ? it.expiryDate || undefined : undefined,
        rejectionReason: isShort ? groupReason || 'SHORT_DELIVERY' : undefined,
        rejectionNote: it.rejectionNote,
        note: it.note,
      };
    }),
  });

  const submitReceipt = async (autoComplete: boolean, redirectToReturn = false) => {
    if (!validateForm()) return;
    setIsSaving(true);
    try {
      const command = buildCreateCommand(false);
      let saved: BackendGoodsReceiptDto;

      if (!isCreateMode && id && receiptStatus === 'DRAFT') {
        saved = await goodsReceiptApi.updateDraftGoodsReceipt(id, command);
        if (autoComplete) {
          saved = await goodsReceiptApi.completeGoodsReceipt(saved.id, notes);
        }
      } else {
        saved = await goodsReceiptApi.createGoodsReceipt(buildCreateCommand(autoComplete));
      }

      const hasAutoReturn = autoComplete && !!saved.createdReturnCode;
      showToast(
        autoComplete
          ? hasAutoReturn
            ? `Hoàn tất nhập kho ${saved.code} & Đã lập Phiếu trả hàng ${saved.createdReturnCode} (Từ chối nhận hàng — Tài xế chở về ngay)!`
            : `Hoàn tất nhập kho ${saved.code}. Tồn kho đã được cập nhật.`
          : `Đã lưu nháp phiếu ${saved.code}.`,
        'success'
      );
      setTimeout(() => {
        if (redirectToReturn && saved.createdReturnId) {
          navigate(`/store-owner/supplier-returns/${saved.createdReturnId}`);
        } else if (redirectToReturn) {
          navigate('/store-owner/supplier-returns');
        } else {
          navigate(listPath);
        }
      }, 950);
    } catch (err: any) {
      showToast(err.response?.data?.message || err.message || 'Lưu phiếu nhập kho thất bại.', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveDraft = () => {
    void submitReceipt(false);
  };

  const executeCompleteReceipt = (_forcedStatus?: GrnStatus, redirectToReturn = false) => {
    void submitReceipt(true, redirectToReturn);
  };

  const hasGroupMismatch = () => {
    const groups = new Map<string, { ordered: number; accepted: number }>();
    for (const it of items) {
      const key = String(it.purchaseOrderDetailId || it.productId || it.productCode);
      const cur = groups.get(key) || { ordered: it.orderedQty, accepted: 0 };
      cur.accepted += (it.acceptedQty ?? it.receivedQty) || 0;
      groups.set(key, cur);
    }
    return [...groups.values()].some((g) => g.accepted !== g.ordered);
  };

  const handleComplete = () => {
    if (!validateForm()) return;
    if (hasGroupMismatch()) {
      setIsMismatchModalOpen(true);
      return;
    }
    executeCompleteReceipt('CONFIRMED');
  };

  const handleCompleteAndPrint = () => {
    if (!validateForm()) return;
    if (hasGroupMismatch()) {
      setIsMismatchModalOpen(true);
      return;
    }
    setIsPrintModalOpen(true);
  };

  if (isLoading) {
    return (
      <div style={{ padding: 48, display: 'flex', justifyContent: 'center', gap: 8, color: '#64748b' }}>
        <Loader2 size={18} className="animate-spin" />
        Đang tải phiếu nhập kho...
      </div>
    );
  }

  return (
    <div
      style={{
        padding: '8px 12px 10px',
        backgroundColor: '#ffffff',
        height: 'calc(100vh - 60px)',
        maxHeight: 'calc(100vh - 60px)',
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        overflow: 'hidden',
      }}
    >
      <AdminToast toast={toast} onClose={() => setToast(null)} />

      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
        <button
          type="button"
          onClick={() => navigate(listPath)}
          style={{
            width: 34,
            height: 34,
            borderRadius: 8,
            border: '1px solid #cbd5e1',
            backgroundColor: '#ffffff',
            color: '#334155',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
          }}
          title="Quay lại danh sách phiếu nhập kho"
        >
          <ArrowLeft size={16} />
        </button>

        <div>
          <h1
            style={{
              fontSize: 18,
              fontWeight: 800,
              color: '#0f172a',
              margin: 0,
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <PackageCheck size={20} color="#0d9488" />
            <span>
              {isConfirmMode
                ? `Xác nhận nhập kho — ${grnNo}`
                : isEditMode
                  ? `Sửa phiếu nhập kho ${grnNo}`
                  : isCreateMode
                    ? 'Lập phiếu nhập kho từ đơn mua hàng'
                    : `Chi tiết phiếu nhập kho ${grnNo}`}
            </span>
            {isSaving && <Loader2 size={16} className="animate-spin" color="#0d9488" />}
          </h1>
        </div>
      </div>

      {/* Header + bảng + footer trang: chỉ bảng mặt hàng scroll dọc */}
      <div
        style={{
          flex: 1,
          minHeight: 0,
          backgroundColor: '#ffffff',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          gap: 0,
        }}
      >
        <div style={{ flexShrink: 0 }}>
          <GrnFormHeaderCard
            grnNo={grnNo}
            branchId={branchId}
            poReference={poReference}
            availablePos={availablePos}
            branches={branches}
            supplierName={supplierName}
            supplierCode={supplierCode}
            receiptTime={receiptTime}
            invoiceNo={invoiceNo}
            createdBy={createdBy}
            paymentTerm={paymentTerm}
            paymentMethod={paymentMethod}
            role={role}
            employeeBranchId={employeeBranchId}
            readOnly={isReadOnly || !isCreateMode}
            onBranchChange={setBranchId}
            onPoChange={handlePoChange}
            onInvoiceNoChange={setInvoiceNo}
            onPaymentTermChange={setPaymentTerm}
            onPaymentMethodChange={setPaymentMethod}
          />
          {(() => {
            const totalGrnValue = items.reduce((sum, it) => sum + (Number(it.lineTotal) || 0), 0);
            const isCashOver5M = totalGrnValue >= 5_000_000 && paymentMethod === 'Cash';
            const isMissingInvoice = totalGrnValue > 0 && !invoiceNo.trim();
            if (!isCashOver5M && !isMissingInvoice) return null;
            return (
              <div
                role="alert"
                style={{
                  marginTop: 6,
                  padding: '8px 12px',
                  borderRadius: 8,
                  backgroundColor: '#FEF2F2',
                  border: '1px solid #FCA5A5',
                  color: '#991B1B',
                  fontSize: '0.8rem',
                  lineHeight: 1.45,
                }}
              >
                <strong>⚠️ Cảnh báo tuân thủ thuế (Điều 6 NĐ 68/2026):</strong>{' '}
                {isCashOver5M && (
                  <span>
                    Phiếu nhập có tổng giá trị <strong>{totalGrnValue.toLocaleString('vi-VN')} đ</strong> (≥ 5.000.000 đ) đang chọn thanh toán <strong>Tiền mặt</strong> — có rủi ro bị loại khỏi chi phí được trừ nếu không có chứng từ thanh toán không dùng tiền mặt (Chuyển khoản / Công nợ thanh toán qua ngân hàng).{' '}
                  </span>
                )}
                {isMissingInvoice && (
                  <span>
                    Chưa nhập <strong>Số hóa đơn đầu vào (InvoiceNo)</strong> — phiếu nhập sẽ được đưa vào danh sách cảnh báo thiếu chứng từ ở phân hệ Thuế.
                  </span>
                )}
              </div>
            );
          })()}
        </div>

        <GrnProductEntryTable
          items={items}
          readOnly={isReadOnly}
          onItemChange={handleItemChange}
          onRemoveRow={handleRemoveRow}
          onSplitLot={setNewBatchItemId}
        />

        <GrnFormFooter
          notes={notes}
          readOnly={isReadOnly}
          isSaving={isSaving}
          hidePrint
          onNotesChange={setNotes}
          onCancel={() => navigate(listPath)}
          onSaveDraft={handleSaveDraft}
          onCompleteAndPrint={handleCompleteAndPrint}
          onComplete={handleComplete}
        />
      </div>

      <GrnMismatchConfirmModal
        isOpen={isMismatchModalOpen}
        mismatchedItems={items.filter(
          (it) => (it.receivedQty || 0) !== it.orderedQty
        )}
        onClose={() => setIsMismatchModalOpen(false)}
        onConfirm={(redirectToReturn) => {
          setIsMismatchModalOpen(false);
          executeCompleteReceipt('MISMATCH', redirectToReturn);
        }}
      />

      {newBatchItem && (
        <GrnCreateBatchModal
          isOpen
          productCode={newBatchItem.productCode}
          productName={newBatchItem.productName}
          existingCount={items.filter((item) => item.productId === newBatchItem.productId).length}
          onClose={() => setNewBatchItemId(undefined)}
          onSubmit={(batch) => handleSplitLot(newBatchItem.id, batch)}
        />
      )}
      <GrnPrintPreviewModal
        isOpen={isPrintModalOpen}
        grnNo={grnNo}
        items={items}
        onClose={() => {
          setIsPrintModalOpen(false);
          executeCompleteReceipt();
        }}
        onPrint={() => {
          showToast(`Đã gửi lệnh in ${items.length} bộ tem nhãn tới máy in mã vạch!`, 'success');
          setIsPrintModalOpen(false);
          executeCompleteReceipt();
        }}
      />
    </div>
  );
};

export default GoodsReceiptFormPage;
