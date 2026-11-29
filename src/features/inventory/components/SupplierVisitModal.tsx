import { useState, useEffect, useMemo } from 'react';
import type { FC, ChangeEvent, CSSProperties } from 'react';
import {
  X,
  Truck,
  Download,
  Upload,
  Printer,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  RefreshCw,
  Plus,
  Edit3,
  ArrowLeft,
  Loader2,
} from 'lucide-react';
import {
  supplierVisitApi,
  type SupplierVisitSupplierOption,
  type SupplierVisitScope,
  type SupplierVisitPreviewResult,
  type SupplierVisitLineInput,
  type ConfirmSupplierVisitResult,
} from '../api/supplierVisitApi';

interface SupplierVisitModalProps {
  isOpen: boolean;
  onClose: () => void;
  suppliers: SupplierVisitSupplierOption[];
  branchId?: string;
  branchName?: string;
  onSuccess: () => void;
}

const formatVnd = (n: number) => `${Math.round(n || 0).toLocaleString('vi-VN')}đ`;

const toDateInputVal = (iso?: string | null): string => {
  if (!iso) return '';
  return iso.slice(0, 10);
};

const escapeHtml = (str: string) =>
  String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const nowrapThLeft: CSSProperties = {
  padding: '9px 10px',
  whiteSpace: 'nowrap',
  textAlign: 'left',
  fontWeight: 700,
};

const nowrapThRight: CSSProperties = {
  padding: '9px 10px',
  whiteSpace: 'nowrap',
  textAlign: 'right',
  fontWeight: 700,
};

export const SupplierVisitModal: FC<SupplierVisitModalProps> = ({
  isOpen,
  onClose,
  suppliers,
  branchId,
  branchName,
  onSuccess,
}) => {
  const [step, setStep] = useState<'SCOPE' | 'PREVIEW' | 'DONE'>('SCOPE');
  const [selectedSupplierId, setSelectedSupplierId] = useState<string>('');
  const [scope, setScope] = useState<SupplierVisitScope | null>(null);
  const [isLoadingScope, setIsLoadingScope] = useState(false);

  const [selectedRestockIds, setSelectedRestockIds] = useState<Set<string>>(new Set());
  const [selectedBatchIds, setSelectedBatchIds] = useState<Set<string>>(new Set());
  const [showOtherProducts, setShowOtherProducts] = useState(false);
  const [showOtherBatches, setShowOtherBatches] = useState(false);

  const [editableLines, setEditableLines] = useState<SupplierVisitLineInput[]>([]);
  const [preview, setPreview] = useState<SupplierVisitPreviewResult | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string>('');

  const [paymentMethod, setPaymentMethod] = useState<'AP' | 'CASH' | 'BANK'>('AP');
  const [referenceNo, setReferenceNo] = useState('');
  const [attachmentUrl, setAttachmentUrl] = useState('');
  const [visitNote, setVisitNote] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState('');
  const [doneResult, setDoneResult] = useState<ConfirmSupplierVisitResult | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setStep('SCOPE');
    setScope(null);
    setPreview(null);
    setEditableLines([]);
    setErrorBanner('');
    setDoneResult(null);
    setPaymentMethod('AP');
    setReferenceNo('');
    setAttachmentUrl('');
    setVisitNote('');
    setShowOtherProducts(false);
    setShowOtherBatches(false);
    setIdempotencyKey(`${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);

    if (suppliers.length > 0 && !selectedSupplierId) {
      setSelectedSupplierId(suppliers[0].id);
    }
  }, [isOpen, suppliers]);

  useEffect(() => {
    if (!isOpen || !selectedSupplierId) return;
    let cancelled = false;

    (async () => {
      setIsLoadingScope(true);
      setErrorBanner('');
      try {
        const data = await supplierVisitApi.getScope(selectedSupplierId, branchId);
        if (cancelled) return;
        setScope(data);
        setSelectedRestockIds(new Set(data.lowStockItems.map((x) => x.productId)));
        setSelectedBatchIds(new Set(data.nearExpiryBatches.map((x) => x.branchStockId)));
      } catch (err: any) {
        if (!cancelled) {
          setScope(null);
          setErrorBanner(err?.message || 'Không tải được dữ liệu nhà cung cấp.');
        }
      } finally {
        if (!cancelled) setIsLoadingScope(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isOpen, selectedSupplierId, branchId]);

  const allRestockPool = useMemo(() => {
    if (!scope) return [];
    return showOtherProducts
      ? [...scope.lowStockItems, ...scope.otherSupplierProducts]
      : scope.lowStockItems;
  }, [scope, showOtherProducts]);

  const allBatchPool = useMemo(() => {
    if (!scope) return [];
    return showOtherBatches
      ? [...scope.nearExpiryBatches, ...(scope.otherReturnableBatches || [])]
      : scope.nearExpiryBatches;
  }, [scope, showOtherBatches]);

  // Tính toán tổng tiền trực tiếp theo thời gian thực khi người dùng gõ trên bảng
  const liveFinancials = useMemo(() => {
    const restockAmt = editableLines.reduce(
      (sum, l) => sum + (Number(l.restockQty) || 0) * (Number(l.importUnitPrice) || 0),
      0
    );
    const exchangeAdj = editableLines.reduce(
      (sum, l) => sum + (Number(l.exchangeFeeOrDiff) || 0),
      0
    );
    const net = restockAmt + exchangeAdj;
    const currentDebt = preview?.summary.currentSupplierDebt ?? scope?.currentDebt ?? 0;
    return {
      totalRestockAmount: restockAmt,
      totalExchangeAdjustment: exchangeAdj,
      netPayableAmount: net,
      currentSupplierDebt: currentDebt,
      projectedDebtIfCredit: currentDebt + net,
    };
  }, [editableLines, preview, scope]);

  if (!isOpen) return null;

  const toggleRestock = (productId: string) => {
    setSelectedRestockIds((prev) => {
      const next = new Set(prev);
      if (next.has(productId)) next.delete(productId);
      else next.add(productId);
      return next;
    });
  };

  const toggleBatch = (stockId: string) => {
    setSelectedBatchIds((prev) => {
      const next = new Set(prev);
      if (next.has(stockId)) next.delete(stockId);
      else next.add(stockId);
      return next;
    });
  };

  const buildInitialLinesFromSelection = (): SupplierVisitLineInput[] => {
    if (!scope) return [];
    const productLookup = new Map(
      [...scope.lowStockItems, ...scope.otherSupplierProducts].map((p) => [p.productId, p])
    );
    const batchLookup = new Map(
      [...scope.nearExpiryBatches, ...(scope.otherReturnableBatches || [])].map((b) => [
        b.branchStockId,
        b,
      ])
    );

    const lines: SupplierVisitLineInput[] = [];
    let rowNo = 1;

    selectedRestockIds.forEach((pid) => {
      const p = productLookup.get(pid);
      if (!p) return;
      const defaultStockId =
        p.defaultReturnBranchStockId && !selectedBatchIds.has(p.defaultReturnBranchStockId)
          ? p.defaultReturnBranchStockId
          : undefined;
      lines.push({
        rowNumber: rowNo++,
        lineType: 'RESTOCK',
        productId: p.productId,
        productCode: p.productCode,
        branchStockId: defaultStockId,
        oldBatchCode: defaultStockId ? p.defaultReturnBatchCode ?? undefined : undefined,
        restockQty: p.suggestedRestockQty,
        importUnitPrice: p.agreedUnitPrice,
        newExpiryDate: null,
        returnQty: 0,
        exchangeReceivedQty: 0,
        exchangeNewExpiryDate: null,
        exchangeFeeOrDiff: 0,
        note: '',
      });
    });

    selectedBatchIds.forEach((sid) => {
      const b = batchLookup.get(sid);
      if (!b) return;
      lines.push({
        rowNumber: rowNo++,
        lineType: 'EXCHANGE',
        productId: b.productId,
        productCode: b.productCode,
        branchStockId: b.branchStockId,
        oldBatchCode: b.batchCode,
        restockQty: 0,
        importUnitPrice: b.agreedUnitPrice,
        newExpiryDate: null,
        returnQty: b.maxReturnableQty,
        exchangeReceivedQty: b.maxReturnableQty,
        exchangeNewExpiryDate: null,
        exchangeFeeOrDiff: 0,
        note: 'Đổi/trả tại quầy',
      });
    });

    return lines;
  };

  const printPaperWorksheet = (rowsToPrint: {
    sku: string;
    name: string;
    unit: string;
    batchInfo: string;
    maxReturn: number;
    refPrice: number;
    suggestRestock: number;
  }[]) => {
    if (!scope) return;
    const nowStr = new Date().toLocaleString('vi-VN');
    const html = `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>Phiếu làm việc Sales NCC - ${escapeHtml(scope.supplierCode)}</title>
  <style>
    @page { size: A4 landscape; margin: 10mm; }
    body { font-family: Arial, Helvetica, sans-serif; color: #0f172a; margin: 0; font-size: 12px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0f766e; padding-bottom: 8px; margin-bottom: 10px; }
    .title { font-size: 17px; font-weight: 700; color: #0f766e; text-transform: uppercase; }
    .meta { font-size: 12px; line-height: 1.5; margin-top: 4px; }
    .guide { background: #f8fafc; border: 1px solid #cbd5e1; padding: 6px 10px; border-radius: 4px; margin-bottom: 10px; font-size: 11.5px; }
    table { width: 100%; border-collapse: collapse; }
    th, td { border: 1px solid #64748b; padding: 6px 6px; font-size: 11.5px; }
    th { background: #e2e8f0; font-weight: 700; white-space: nowrap; text-align: center; }
    .write-cell { min-width: 68px; height: 24px; background: #ffffff; }
    .right { text-align: right; }
    .center { text-align: center; }
    .muted { color: #64748b; font-size: 10.5px; }
    .signatures { display: flex; justify-content: space-around; margin-top: 24px; text-align: center; }
    .sig-box { width: 260px; }
    .sig-title { font-weight: 700; margin-bottom: 58px; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="title">Phiếu Kiểm Đếm, Bổ Sung &amp; Đổi Trả Hàng Với Sales NCC</div>
      <div class="meta">
        <strong>Cửa hàng:</strong> ${escapeHtml(scope.branchName)} (${escapeHtml(scope.branchCode)}) &nbsp;|&nbsp;
        <strong>Nhà cung cấp:</strong> ${escapeHtml(scope.supplierName)} (${escapeHtml(scope.supplierCode)})
      </div>
    </div>
    <div style="text-align:right; font-size:11.5px;">
      <div><strong>Ngày in:</strong> ${escapeHtml(nowStr)}</div>
      <div>Số phiếu tham chiếu: ........................</div>
    </div>
  </div>
  <div class="guide">
    <strong>Hướng dẫn dành cho Sales NCC:</strong> Ghi số lượng thực tế theo <strong>ĐVT cơ bản</strong> của từng dòng. Sau khi hai bên ký xác nhận, nhân viên cửa hàng nhập lại đúng số liệu trên phiếu này vào hệ thống.
  </div>
  <table>
    <thead>
      <tr>
        <th>TT</th>
        <th>Mã hàng</th>
        <th>Tên sản phẩm / Lô hiện có</th>
        <th>ĐVT</th>
        <th>Tồn tối đa đổi</th>
        <th>Giá tham chiếu</th>
        <th>SL nhập thêm</th>
        <th>Đơn giá nhập</th>
        <th>HSD lô mới</th>
        <th>SL thu hồi</th>
        <th>SL đổi bù</th>
        <th>HSD đổi bù</th>
        <th>Phụ thu/Bù (+/-)</th>
      </tr>
    </thead>
    <tbody>
      ${rowsToPrint
        .map(
          (r, i) => `
        <tr>
          <td class="center">${i + 1}</td>
          <td><strong>${escapeHtml(r.sku)}</strong></td>
          <td>
            <div>${escapeHtml(r.name)}</div>
            ${r.batchInfo ? `<div class="muted">${escapeHtml(r.batchInfo)}</div>` : ''}
          </td>
          <td class="center">${escapeHtml(r.unit)}</td>
          <td class="right">${r.maxReturn > 0 ? r.maxReturn : 0}</td>
          <td class="right">${r.refPrice > 0 ? r.refPrice.toLocaleString('vi-VN') : '—'}</td>
          <td class="write-cell right">${r.suggestRestock > 0 ? `<span class="muted">(Gợi ý: ${r.suggestRestock})</span>` : ''}</td>
          <td class="write-cell right"></td>
          <td class="write-cell center"></td>
          <td class="write-cell right"></td>
          <td class="write-cell right"></td>
          <td class="write-cell center"></td>
          <td class="write-cell right"></td>
        </tr>`
        )
        .join('')}
    </tbody>
  </table>
  <div class="signatures">
    <div class="sig-box">
      <div class="sig-title">Nhân viên Sales NCC</div>
      <div>(Ký &amp; ghi rõ họ tên)</div>
    </div>
    <div class="sig-box">
      <div class="sig-title">Đại diện Cửa hàng</div>
      <div>(Ký &amp; ghi rõ họ tên)</div>
    </div>
  </div>
</body>
</html>`;

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (doc) {
      doc.open();
      doc.write(html);
      doc.close();
      setTimeout(() => {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
        setTimeout(() => {
          if (document.body.contains(iframe)) {
            document.body.removeChild(iframe);
          }
        }, 2000);
      }, 250);
    }
  };

  const handlePrintAndOpenEntry = async () => {
    if (!scope) return;
    if (selectedRestockIds.size === 0 && selectedBatchIds.size === 0) {
      setErrorBanner('Vui lòng tick chọn ít nhất 1 sản phẩm hoặc 1 lô hàng để in phiếu giấy A4.');
      return;
    }

    const lines = buildInitialLinesFromSelection();
    setIsProcessing(true);
    setErrorBanner('');
    try {
      const res = await supplierVisitApi.previewLines({
        supplierId: selectedSupplierId,
        branchId,
        lines,
      });
      setEditableLines(lines);
      setPreview(res);
      setStep('PREVIEW');

      printPaperWorksheet(
        res.rows.map((r) => ({
          sku: r.productCode,
          name: r.productName,
          unit: r.baseUnit,
          batchInfo: r.oldBatchCode
            ? `Lô: ${r.oldBatchCode}${r.oldExpiryDate ? ` • HSD: ${toDateInputVal(r.oldExpiryDate)}` : ''}`
            : '',
          maxReturn: r.maxReturnableQty,
          refPrice: r.agreedUnitPrice,
          suggestRestock: r.restockQty,
        }))
      );
    } catch (err: any) {
      setErrorBanner(err?.message || 'Không khởi tạo được phiếu in.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleReprintFromPreview = () => {
    if (!preview) return;
    printPaperWorksheet(
      preview.rows.map((r, idx) => {
        const edit = editableLines[idx];
        return {
          sku: r.productCode,
          name: r.productName,
          unit: r.baseUnit,
          batchInfo: r.oldBatchCode
            ? `Lô: ${r.oldBatchCode}${r.oldExpiryDate ? ` • HSD: ${toDateInputVal(r.oldExpiryDate)}` : ''}`
            : '',
          maxReturn: r.maxReturnableQty,
          refPrice: r.agreedUnitPrice,
          suggestRestock: edit ? edit.restockQty : r.restockQty,
        };
      })
    );
  };

  const handleExportExcel = async () => {
    if (!selectedSupplierId) return;
    if (selectedRestockIds.size === 0 && selectedBatchIds.size === 0) {
      setErrorBanner('Vui lòng tick chọn ít nhất 1 sản phẩm cần nhập thêm hoặc 1 lô cận hạn để xuất Excel.');
      return;
    }

    setIsProcessing(true);
    setErrorBanner('');
    try {
      const { blob, fileName } = await supplierVisitApi.exportExcel({
        supplierId: selectedSupplierId,
        branchId,
        restockProductIds: Array.from(selectedRestockIds),
        exchangeBranchStockIds: Array.from(selectedBatchIds),
      });

      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', fileName);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setErrorBanner(err?.message || 'Lỗi xuất file Excel.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleOpenManualEntry = async () => {
    if (!scope) return;
    if (selectedRestockIds.size === 0 && selectedBatchIds.size === 0) {
      setErrorBanner('Vui lòng tick chọn ít nhất 1 dòng sản phẩm hoặc lô hàng.');
      return;
    }

    const lines = buildInitialLinesFromSelection();
    setIsProcessing(true);
    setErrorBanner('');
    try {
      const res = await supplierVisitApi.previewLines({
        supplierId: selectedSupplierId,
        branchId,
        lines,
      });
      setEditableLines(lines);
      setPreview(res);
      setStep('PREVIEW');
    } catch (err: any) {
      setErrorBanner(err?.message || 'Không khởi tạo được bảng nhập liệu.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleUploadExcel = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !selectedSupplierId) return;

    setIsProcessing(true);
    setErrorBanner('');
    try {
      const res = await supplierVisitApi.importPreview(selectedSupplierId, file, branchId);
      setPreview(res);
      setEditableLines(
        res.rows.map((r) => ({
          rowNumber: r.rowNumber,
          lineType: r.lineType === 'EXCHANGE' ? 'EXCHANGE' : 'RESTOCK',
          productId: r.productId ?? undefined,
          productCode: r.productCode,
          branchStockId: r.branchStockId ?? undefined,
          oldBatchCode: r.oldBatchCode ?? undefined,
          restockQty: r.restockQty,
          importUnitPrice: r.importUnitPrice,
          newExpiryDate: r.newExpiryDate ?? null,
          returnQty: r.returnQty,
          exchangeReceivedQty: r.exchangeReceivedQty,
          exchangeNewExpiryDate: r.exchangeNewExpiryDate ?? null,
          exchangeFeeOrDiff: r.exchangeFeeOrDiff,
          note: r.note ?? '',
        }))
      );
      setStep('PREVIEW');
    } catch (err: any) {
      setErrorBanner(err?.message || 'Lỗi khi đọc file Excel.');
    } finally {
      setIsProcessing(false);
    }
  };

  const updateEditableField = (idx: number, patch: Partial<SupplierVisitLineInput>) => {
    setEditableLines((prev) => prev.map((line, i) => (i === idx ? { ...line, ...patch } : line)));
  };

  const handleRevalidateLines = async () => {
    if (!selectedSupplierId) return;
    setIsProcessing(true);
    setErrorBanner('');
    try {
      const res = await supplierVisitApi.previewLines({
        supplierId: selectedSupplierId,
        branchId,
        lines: editableLines,
      });
      setPreview(res);
    } catch (err: any) {
      setErrorBanner(err?.message || 'Không kiểm tra lại được dữ liệu.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleConfirm = async () => {
    if (!selectedSupplierId) return;
    setIsProcessing(true);
    setErrorBanner('');
    try {
      const recheck = await supplierVisitApi.previewLines({
        supplierId: selectedSupplierId,
        branchId,
        lines: editableLines,
      });
      setPreview(recheck);
      if (!recheck.canConfirm) {
        setErrorBanner(
          recheck.globalErrors[0] ||
            recheck.rows.find((r) => r.level === 'ERROR')?.messages[0] ||
            'Còn dòng dữ liệu báo lỗi đỏ. Vui lòng chỉnh sửa trước khi xác nhận.'
        );
        return;
      }

      const result = await supplierVisitApi.confirm({
        supplierId: selectedSupplierId,
        branchId,
        paymentMethod,
        referenceNo: referenceNo.trim() || undefined,
        attachmentUrl: attachmentUrl.trim() || undefined,
        note: visitNote.trim() || undefined,
        idempotencyKey,
        lines: editableLines,
      });

      setDoneResult(result);
      setStep('DONE');
      onSuccess();
    } catch (err: any) {
      setErrorBanner(err?.message || 'Xác nhận hoàn tất thất bại.');
    } finally {
      setIsProcessing(false);
    }
  };

  const netPayable = liveFinancials.netPayableAmount;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        background: 'rgba(15, 23, 42, 0.55)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
    >
      <div
        style={{
          background: '#ffffff',
          borderRadius: 12,
          width: '96vw',
          maxWidth: 1380,
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 24px 48px rgba(15, 23, 42, 0.25)',
          overflow: 'hidden',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '14px 20px',
            background: '#0f766e',
            color: '#ffffff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Truck size={20} />
            <div>
              <div style={{ fontSize: 16, fontWeight: 700 }}>
                Sales NCC đến — Nhập bổ sung &amp; Đổi hàng cận hạn tại quầy
              </div>
              {branchName && (
                <div style={{ fontSize: 12, opacity: 0.92 }}>Chi nhánh: {branchName}</div>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              background: 'rgba(255,255,255,0.16)',
              border: 'none',
              color: '#fff',
              borderRadius: 6,
              padding: 6,
              cursor: 'pointer',
            }}
          >
            <X size={18} />
          </button>
        </div>

        {errorBanner && (
          <div
            style={{
              margin: '12px 20px 0',
              padding: '10px 14px',
              background: '#fef2f2',
              border: '1px solid #fecaca',
              borderRadius: 8,
              color: '#991b1b',
              fontSize: 13,
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <AlertCircle size={16} />
            <span>{errorBanner}</span>
          </div>
        )}

        {/* Body */}
        <div style={{ padding: '16px 20px', overflowY: 'auto', flex: 1 }}>
          {step === 'SCOPE' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 12,
                  alignItems: 'flex-end',
                  justifyContent: 'space-between',
                  background: '#f8fafc',
                  padding: 14,
                  borderRadius: 10,
                  border: '1px solid #e2e8f0',
                }}
              >
                <div style={{ minWidth: 300, flex: 1 }}>
                  <label
                    style={{
                      display: 'block',
                      fontSize: 12,
                      fontWeight: 700,
                      color: '#334155',
                      marginBottom: 6,
                    }}
                  >
                    1. Chọn Nhà cung cấp đang ghé cửa hàng
                  </label>
                  <select
                    value={selectedSupplierId}
                    onChange={(e) => setSelectedSupplierId(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '8px 12px',
                      borderRadius: 8,
                      border: '1px solid #cbd5e1',
                      fontSize: 13,
                      fontWeight: 600,
                    }}
                  >
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.code} — {s.name} (Nợ hiện tại: {formatVnd(s.currentDebt)})
                      </option>
                    ))}
                  </select>
                </div>

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="po-btn po-btn-primary"
                    onClick={handlePrintAndOpenEntry}
                    disabled={isProcessing || isLoadingScope}
                    style={{ background: '#0f766e', color: '#fff', border: 'none' }}
                    title="In phiếu giấy A4 cho Sales đi kiểm quầy ghi số lượng, sau đó nhập lại ngay trên màn hình"
                  >
                    <Printer size={14} />
                    <span>In phiếu giấy A4 &amp; Nhập lại</span>
                  </button>

                  <button
                    type="button"
                    className="po-btn po-btn-secondary"
                    onClick={handleOpenManualEntry}
                    disabled={isProcessing || isLoadingScope}
                  >
                    <Edit3 size={14} />
                    <span>Nhập số liệu trực tiếp</span>
                  </button>

                  <button
                    type="button"
                    className="po-btn po-btn-secondary"
                    onClick={handleExportExcel}
                    disabled={isProcessing || isLoadingScope}
                  >
                    <Download size={14} />
                    <span>Xuất Excel</span>
                  </button>

                  <label
                    className="po-btn po-btn-secondary"
                    style={{
                      cursor: isProcessing ? 'not-allowed' : 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                    }}
                  >
                    <Upload size={14} />
                    <span>Import Excel</span>
                    <input
                      type="file"
                      accept=".xlsx"
                      onChange={handleUploadExcel}
                      disabled={isProcessing}
                      style={{ display: 'none' }}
                    />
                  </label>
                </div>
              </div>

              {isLoadingScope && (
                <div style={{ padding: 32, textAlign: 'center', color: '#64748b' }}>
                  <Loader2 size={22} className="animate-spin" style={{ margin: '0 auto 8px' }} />
                  <div>Đang tải danh mục sản phẩm &amp; lô hàng của nhà cung cấp...</div>
                </div>
              )}

              {scope && !isLoadingScope && (
                <>
                  {/* Bảng A: Sản phẩm nhập thêm */}
                  <div style={{ border: '1px solid #e2e8f0', borderRadius: 10, overflow: 'hidden' }}>
                    <div
                      style={{
                        padding: '10px 14px',
                        background: '#f0fdfa',
                        borderBottom: '1px solid #ccfbf1',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 8,
                      }}
                    >
                      <div style={{ fontWeight: 700, fontSize: 13, color: '#0f766e' }}>
                        A. Sản phẩm cần nhập thêm của {scope.supplierName} ({selectedRestockIds.size}/
                        {allRestockPool.length} đã chọn)
                      </div>
                      {scope.otherSupplierProducts.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setShowOtherProducts((v) => !v)}
                          style={{
                            fontSize: 12,
                            color: '#0f766e',
                            background: '#ffffff',
                            border: '1px solid #99f6e4',
                            borderRadius: 6,
                            padding: '4px 10px',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            fontWeight: 600,
                          }}
                        >
                          <Plus size={13} />
                          <span>
                            {showOtherProducts
                              ? 'Chỉ hiện hàng sắp hết'
                              : `Thêm SP khác của NCC (${scope.otherSupplierProducts.length})`}
                          </span>
                        </button>
                      )}
                    </div>

                    <div style={{ maxHeight: 220, overflowX: 'auto', overflowY: 'auto' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
                        <thead>
                          <tr style={{ background: '#f8fafc', color: '#475569' }}>
                            <th style={{ ...nowrapThLeft, width: 44 }}>Chọn</th>
                            <th style={nowrapThLeft}>Mã hàng</th>
                            <th style={nowrapThLeft}>Tên sản phẩm</th>
                            <th style={nowrapThLeft}>ĐVT cơ bản</th>
                            <th style={nowrapThRight}>Tồn khả dụng</th>
                            <th style={nowrapThRight}>Tồn tối thiểu</th>
                            <th style={nowrapThRight}>Tối đa đổi/trả</th>
                            <th style={nowrapThRight}>Gợi ý nhập</th>
                            <th style={nowrapThRight}>Giá sỉ NCC</th>
                          </tr>
                        </thead>
                        <tbody>
                          {allRestockPool.length === 0 ? (
                            <tr>
                              <td
                                colSpan={9}
                                style={{ padding: 16, textAlign: 'center', color: '#64748b' }}
                              >
                                Không có sản phẩm sắp hết hàng cho NCC này.
                              </td>
                            </tr>
                          ) : (
                            allRestockPool.map((item) => (
                              <tr key={item.productId} style={{ borderTop: '1px solid #f1f5f9' }}>
                                <td style={{ padding: '7px 12px' }}>
                                  <input
                                    type="checkbox"
                                    checked={selectedRestockIds.has(item.productId)}
                                    onChange={() => toggleRestock(item.productId)}
                                  />
                                </td>
                                <td style={{ padding: '7px 10px', fontWeight: 600, whiteSpace: 'nowrap' }}>
                                  {item.productCode}
                                </td>
                                <td style={{ padding: '7px 10px' }}>
                                  {item.productName}{' '}
                                  {!item.isLowStock && (
                                    <span
                                      style={{
                                        fontSize: 11,
                                        padding: '1px 6px',
                                        borderRadius: 4,
                                        background: '#e2e8f0',
                                        color: '#475569',
                                      }}
                                    >
                                      Đủ tồn
                                    </span>
                                  )}
                                </td>
                                <td style={{ padding: '7px 10px', whiteSpace: 'nowrap' }}>
                                  {item.baseUnit}
                                </td>
                                <td
                                  style={{
                                    padding: '7px 10px',
                                    textAlign: 'right',
                                    fontWeight: 700,
                                    color: item.isLowStock ? '#dc2626' : '#0f172a',
                                  }}
                                >
                                  {item.availableQty}
                                </td>
                                <td style={{ padding: '7px 10px', textAlign: 'right' }}>
                                  {item.minStock}
                                </td>
                                <td style={{ padding: '7px 10px', textAlign: 'right' }}>
                                  {item.maxReturnableQty ?? 0}
                                </td>
                                <td style={{ padding: '7px 10px', textAlign: 'right', fontWeight: 600 }}>
                                  {item.suggestedRestockQty}
                                </td>
                                <td style={{ padding: '7px 10px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                                  {formatVnd(item.agreedUnitPrice)}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Bảng B: Lô hàng cận hạn / đổi trả */}
                  <div style={{ border: '1px solid #fde68a', borderRadius: 10, overflow: 'hidden' }}>
                    <div
                      style={{
                        padding: '10px 14px',
                        background: '#fffbeb',
                        borderBottom: '1px solid #fde68a',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 8,
                      }}
                    >
                      <div style={{ fontWeight: 700, fontSize: 13, color: '#92400e' }}>
                        B. Lô hàng cận hạn / đổi trả của {scope.supplierName} ({selectedBatchIds.size}/
                        {allBatchPool.length} đã chọn)
                      </div>
                      {(scope.otherReturnableBatches?.length ?? 0) > 0 && (
                        <button
                          type="button"
                          onClick={() => setShowOtherBatches((v) => !v)}
                          style={{
                            fontSize: 12,
                            color: '#92400e',
                            background: '#ffffff',
                            border: '1px solid #fcd34d',
                            borderRadius: 6,
                            padding: '4px 10px',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            fontWeight: 600,
                          }}
                        >
                          <Plus size={13} />
                          <span>
                            {showOtherBatches
                              ? 'Chỉ hiện lô cận hạn'
                              : `Hiện thêm lô/tồn khác đang có (${scope.otherReturnableBatches?.length || 0})`}
                          </span>
                        </button>
                      )}
                    </div>
                    <div style={{ maxHeight: 220, overflowX: 'auto', overflowY: 'auto' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
                        <thead>
                          <tr style={{ background: '#fefce8', color: '#713f12' }}>
                            <th style={{ ...nowrapThLeft, width: 44 }}>Chọn</th>
                            <th style={nowrapThLeft}>Mã hàng</th>
                            <th style={nowrapThLeft}>Tên sản phẩm</th>
                            <th style={nowrapThLeft}>Mã lô</th>
                            <th style={nowrapThLeft}>HSD</th>
                            <th style={nowrapThRight}>Thời hạn còn lại</th>
                            <th style={nowrapThRight}>Tối đa đổi/trả</th>
                          </tr>
                        </thead>
                        <tbody>
                          {allBatchPool.length === 0 ? (
                            <tr>
                              <td
                                colSpan={7}
                                style={{ padding: 16, textAlign: 'center', color: '#64748b' }}
                              >
                                Không có lô hàng cận hạn nào của {scope.supplierName}.
                              </td>
                            </tr>
                          ) : (
                            allBatchPool.map((b) => (
                              <tr key={b.branchStockId} style={{ borderTop: '1px solid #fef3c7' }}>
                                <td style={{ padding: '7px 12px' }}>
                                  <input
                                    type="checkbox"
                                    checked={selectedBatchIds.has(b.branchStockId)}
                                    onChange={() => toggleBatch(b.branchStockId)}
                                  />
                                </td>
                                <td style={{ padding: '7px 10px', fontWeight: 600, whiteSpace: 'nowrap' }}>
                                  {b.productCode}
                                </td>
                                <td style={{ padding: '7px 10px' }}>
                                  <div>{b.productName}</div>
                                  {b.hasMultipleSuppliers && (
                                    <div
                                      style={{
                                        marginTop: 2,
                                        fontSize: 11,
                                        color: '#b45309',
                                        fontWeight: 600,
                                      }}
                                    >
                                      ⚠️ SP nhiều NCC — chỉ đổi đúng lô này (tối đa{' '}
                                      {b.maxReturnableQty} {b.baseUnit})
                                    </div>
                                  )}
                                </td>
                                <td style={{ padding: '7px 10px', fontFamily: 'monospace', whiteSpace: 'nowrap' }}>
                                  {b.batchCode}
                                </td>
                                <td style={{ padding: '7px 10px', whiteSpace: 'nowrap' }}>
                                  {b.expiryDate ? toDateInputVal(b.expiryDate) : 'Không HSD'}
                                </td>
                                <td
                                  style={{
                                    padding: '7px 10px',
                                    textAlign: 'right',
                                    fontWeight: 700,
                                    whiteSpace: 'nowrap',
                                    color:
                                      !b.expiryDate || b.daysLeft > 30
                                        ? '#475569'
                                        : b.daysLeft <= 0
                                          ? '#dc2626'
                                          : '#d97706',
                                  }}
                                >
                                  {!b.expiryDate
                                    ? 'Tồn thường'
                                    : b.daysLeft <= 0
                                      ? `Quá hạn ${Math.abs(b.daysLeft)} ngày`
                                      : `${b.daysLeft} ngày`}
                                </td>
                                <td style={{ padding: '7px 10px', textAlign: 'right', fontWeight: 700, whiteSpace: 'nowrap' }}>
                                  {b.maxReturnableQty} {b.baseUnit}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {step === 'PREVIEW' && preview && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 8,
                }}
              >
                <button
                  type="button"
                  className="po-btn po-btn-secondary"
                  onClick={() => setStep('SCOPE')}
                >
                  <ArrowLeft size={14} />
                  <span>Quay lại chọn phạm vi</span>
                </button>

                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="po-btn po-btn-secondary"
                    onClick={handleReprintFromPreview}
                  >
                    <Printer size={14} />
                    <span>In lại phiếu giấy A4</span>
                  </button>

                  <label
                    className="po-btn po-btn-secondary"
                    style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}
                  >
                    <Upload size={14} />
                    <span>Upload file Excel</span>
                    <input
                      type="file"
                      accept=".xlsx"
                      onChange={handleUploadExcel}
                      style={{ display: 'none' }}
                    />
                  </label>

                  <button
                    type="button"
                    className="po-btn po-btn-secondary"
                    onClick={handleRevalidateLines}
                    disabled={isProcessing}
                  >
                    <RefreshCw size={14} />
                    <span>Kiểm tra hợp lệ</span>
                  </button>
                </div>
              </div>

              {preview.globalErrors.length > 0 && (
                <div
                  style={{
                    padding: '10px 14px',
                    background: '#fef2f2',
                    border: '1px solid #fecaca',
                    borderRadius: 8,
                    color: '#991b1b',
                    fontSize: 12.5,
                  }}
                >
                  {preview.globalErrors.map((g, idx) => (
                    <div key={idx}>• {g}</div>
                  ))}
                </div>
              )}

              {/* Lưới nhập liệu & đối soát từ phiếu giấy / Excel */}
              <div style={{ border: '1px solid #cbd5e1', borderRadius: 10, overflowX: 'auto' }}>
                <table style={{ width: '100%', minWidth: 1180, borderCollapse: 'collapse', fontSize: 12 }}>
                  <thead>
                    <tr style={{ background: '#0f766e', color: '#fff' }}>
                      <th style={nowrapThLeft}>TT</th>
                      <th style={nowrapThLeft}>Loại</th>
                      <th style={nowrapThLeft}>Sản phẩm / Lô hiện có</th>
                      <th style={nowrapThLeft}>ĐVT</th>
                      <th style={nowrapThLeft}>SL nhập</th>
                      <th style={nowrapThLeft}>Giá nhập</th>
                      <th style={nowrapThLeft}>HSD nhập mới</th>
                      <th style={nowrapThLeft}>SL thu hồi</th>
                      <th style={nowrapThLeft}>SL đổi bù</th>
                      <th style={nowrapThLeft}>HSD đổi bù</th>
                      <th style={nowrapThLeft}>Phụ thu/Bù (+/-)</th>
                      <th style={nowrapThRight}>Thành tiền</th>
                      <th style={nowrapThLeft}>Kiểm tra</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.rows.map((row, idx) => {
                      const edit = editableLines[idx] || row;
                      const isExchangePrimary = edit.lineType === 'EXCHANGE';
                      const canReturnFromShelf = row.maxReturnableQty > 0;
                      const bg =
                        row.level === 'ERROR'
                          ? '#fef2f2'
                          : row.level === 'WARNING'
                            ? '#fffbeb'
                            : '#f0fdf4';
                      const linePayable =
                        (Number(edit.restockQty) || 0) * (Number(edit.importUnitPrice) || 0) +
                        (Number(edit.exchangeFeeOrDiff) || 0);

                      return (
                        <tr
                          key={`${row.rowNumber}-${idx}`}
                          style={{ background: bg, borderTop: '1px solid #e2e8f0' }}
                        >
                          <td style={{ padding: '7px 10px', fontWeight: 700 }}>{idx + 1}</td>
                          <td style={{ padding: '7px 10px', fontWeight: 700, whiteSpace: 'nowrap' }}>
                            {isExchangePrimary ? (
                              <span style={{ color: '#b45309' }}>ĐỔI/TRẢ</span>
                            ) : (
                              <span style={{ color: '#0f766e' }}>NHẬP MỚI</span>
                            )}
                          </td>
                          <td style={{ padding: '7px 10px', minWidth: 185 }}>
                            <div style={{ fontWeight: 700 }}>{row.productCode}</div>
                            <div>{row.productName}</div>
                            <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                              {canReturnFromShelf
                                ? `${row.oldBatchCode ? `Lô: ${row.oldBatchCode} • ` : ''}Tồn kệ tối đa đổi: ${row.maxReturnableQty} ${row.baseUnit}`
                                : 'Tồn kệ hiện tại: 0 (chưa có hàng cũ để thu hồi)'}
                            </div>
                          </td>
                          <td style={{ padding: '7px 10px', whiteSpace: 'nowrap' }}>{row.baseUnit}</td>
                          <td style={{ padding: '7px 10px' }}>
                            <input
                              type="number"
                              min={0}
                              value={edit.restockQty}
                              onChange={(e) =>
                                updateEditableField(idx, { restockQty: Number(e.target.value) })
                              }
                              style={{
                                width: 68,
                                padding: '5px 6px',
                                borderRadius: 6,
                                border: '1px solid #cbd5e1',
                                background: '#fff',
                              }}
                            />
                          </td>
                          <td style={{ padding: '7px 10px' }}>
                            <input
                              type="number"
                              min={0}
                              value={edit.importUnitPrice}
                              onChange={(e) =>
                                updateEditableField(idx, {
                                  importUnitPrice: Number(e.target.value),
                                })
                              }
                              style={{
                                width: 88,
                                padding: '5px 6px',
                                borderRadius: 6,
                                border: '1px solid #cbd5e1',
                                background: '#fff',
                              }}
                            />
                          </td>
                          <td style={{ padding: '7px 10px' }}>
                            {row.hasBatches ? (
                              <input
                                type="date"
                                value={toDateInputVal(edit.newExpiryDate)}
                                onChange={(e) =>
                                  updateEditableField(idx, {
                                    newExpiryDate: e.target.value || null,
                                  })
                                }
                                style={{
                                  padding: '4px 6px',
                                  borderRadius: 6,
                                  border: '1px solid #cbd5e1',
                                  background: '#fff',
                                }}
                              />
                            ) : (
                              <span style={{ color: '#94a3b8' }}>Không HSD</span>
                            )}
                          </td>
                          <td style={{ padding: '7px 10px' }}>
                            <input
                              type="number"
                              min={0}
                              max={canReturnFromShelf ? row.maxReturnableQty : 0}
                              disabled={!canReturnFromShelf}
                              title={
                                canReturnFromShelf
                                  ? `Nhập số lượng thu hồi (tối đa ${row.maxReturnableQty} ${row.baseUnit})`
                                  : 'Sản phẩm hiện có tồn = 0 tại cửa hàng nên không có hàng cũ để thu hồi'
                              }
                              value={edit.returnQty}
                              onChange={(e) =>
                                updateEditableField(idx, { returnQty: Number(e.target.value) })
                              }
                              style={{
                                width: 68,
                                padding: '5px 6px',
                                borderRadius: 6,
                                border: '1px solid #cbd5e1',
                                background: canReturnFromShelf ? '#fff' : '#f1f5f9',
                                color: canReturnFromShelf ? '#0f172a' : '#94a3b8',
                                cursor: canReturnFromShelf ? 'text' : 'not-allowed',
                              }}
                            />
                          </td>
                          <td style={{ padding: '7px 10px' }}>
                            <input
                              type="number"
                              min={0}
                              disabled={!canReturnFromShelf}
                              title={
                                canReturnFromShelf
                                  ? 'Nhập số lượng hàng mới Sales giao bù cho phần thu hồi'
                                  : 'Sản phẩm hiện có tồn = 0 tại cửa hàng nên không có hàng cũ để đổi bù'
                              }
                              value={edit.exchangeReceivedQty}
                              onChange={(e) =>
                                updateEditableField(idx, {
                                  exchangeReceivedQty: Number(e.target.value),
                                })
                              }
                              style={{
                                width: 68,
                                padding: '5px 6px',
                                borderRadius: 6,
                                border: '1px solid #cbd5e1',
                                background: canReturnFromShelf ? '#fff' : '#f1f5f9',
                                color: canReturnFromShelf ? '#0f172a' : '#94a3b8',
                                cursor: canReturnFromShelf ? 'text' : 'not-allowed',
                              }}
                            />
                          </td>
                          <td style={{ padding: '7px 10px' }}>
                            {row.hasBatches ? (
                              <input
                                type="date"
                                disabled={!canReturnFromShelf || (Number(edit.exchangeReceivedQty) || 0) <= 0}
                                value={toDateInputVal(edit.exchangeNewExpiryDate)}
                                onChange={(e) =>
                                  updateEditableField(idx, {
                                    exchangeNewExpiryDate: e.target.value || null,
                                  })
                                }
                                style={{
                                  padding: '4px 6px',
                                  borderRadius: 6,
                                  border: '1px solid #cbd5e1',
                                  background:
                                    canReturnFromShelf && (Number(edit.exchangeReceivedQty) || 0) > 0
                                      ? '#fff'
                                      : '#f1f5f9',
                                }}
                              />
                            ) : (
                              <span style={{ color: '#94a3b8' }}>Không HSD</span>
                            )}
                          </td>
                          <td style={{ padding: '7px 10px' }}>
                            <input
                              type="number"
                              disabled={!canReturnFromShelf}
                              value={edit.exchangeFeeOrDiff}
                              onChange={(e) =>
                                updateEditableField(idx, {
                                  exchangeFeeOrDiff: Number(e.target.value),
                                })
                              }
                              style={{
                                width: 88,
                                padding: '5px 6px',
                                borderRadius: 6,
                                border: '1px solid #cbd5e1',
                                background: canReturnFromShelf ? '#fff' : '#f1f5f9',
                                color: canReturnFromShelf ? '#0f172a' : '#94a3b8',
                              }}
                            />
                          </td>
                          <td style={{ padding: '7px 10px', textAlign: 'right', fontWeight: 700, whiteSpace: 'nowrap' }}>
                            {formatVnd(linePayable)}
                          </td>
                          <td style={{ padding: '7px 10px', minWidth: 190 }}>
                            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 5 }}>
                              {row.level === 'ERROR' ? (
                                <AlertCircle size={14} color="#dc2626" style={{ flexShrink: 0, marginTop: 2 }} />
                              ) : row.level === 'WARNING' ? (
                                <AlertTriangle size={14} color="#d97706" style={{ flexShrink: 0, marginTop: 2 }} />
                              ) : (
                                <CheckCircle2 size={14} color="#16a34a" style={{ flexShrink: 0, marginTop: 2 }} />
                              )}
                              <span>{row.messages.join(' ')}</span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Khối đối soát tài chính thời gian thực */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                  gap: 12,
                  background: '#f8fafc',
                  padding: 14,
                  borderRadius: 10,
                  border: '1px solid #cbd5e1',
                }}
              >
                <div>
                  <div style={{ fontSize: 12, color: '#64748b' }}>Tổng giá trị hàng nhập thêm</div>
                  <div style={{ fontSize: 18, fontWeight: 700, color: '#0f172a' }}>
                    {formatVnd(liveFinancials.totalRestockAmount)}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 12, color: '#64748b' }}>Phụ thu / Chênh lệch đổi trả</div>
                  <div
                    style={{
                      fontSize: 18,
                      fontWeight: 700,
                      color:
                        liveFinancials.totalExchangeAdjustment > 0
                          ? '#dc2626'
                          : liveFinancials.totalExchangeAdjustment < 0
                            ? '#16a34a'
                            : '#0f172a',
                    }}
                  >
                    {liveFinancials.totalExchangeAdjustment > 0 ? '+' : ''}
                    {formatVnd(liveFinancials.totalExchangeAdjustment)}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 12, color: '#64748b' }}>
                    {netPayable >= 0 ? 'Tổng thực tế cần thanh toán / ghi nợ' : 'Tổng NCC giảm nợ / hoàn lại'}
                  </div>
                  <div style={{ fontSize: 20, fontWeight: 800, color: '#0f766e' }}>
                    {formatVnd(Math.abs(netPayable))}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 12, color: '#64748b' }}>Dư nợ NCC sau giao dịch</div>
                  <div style={{ fontSize: 16, fontWeight: 700, color: '#334155' }}>
                    {paymentMethod === 'AP'
                      ? formatVnd(liveFinancials.projectedDebtIfCredit)
                      : `${formatVnd(liveFinancials.currentSupplierDebt)} (Không đổi)`}
                  </div>
                </div>
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                  gap: 12,
                }}
              >
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 4 }}>
                    Hình thức thanh toán
                  </label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as 'AP' | 'CASH' | 'BANK')}
                    style={{
                      width: '100%',
                      padding: '8px 10px',
                      borderRadius: 8,
                      border: '1px solid #cbd5e1',
                      fontSize: 13,
                      fontWeight: 600,
                    }}
                  >
                    {netPayable >= 0 ? (
                      <>
                        <option value="AP">Ghi nợ công nợ NCC</option>
                        <option value="CASH">Đã trả ngay — Tiền mặt</option>
                        <option value="BANK">Đã trả ngay — Chuyển khoản</option>
                      </>
                    ) : (
                      <>
                        <option value="AP">Giảm trừ công nợ NCC</option>
                        <option value="CASH">NCC hoàn tiền mặt tại quầy</option>
                        <option value="BANK">NCC hoàn tiền chuyển khoản</option>
                      </>
                    )}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 4 }}>
                    Số phiếu giấy / Mã tham chiếu
                  </label>
                  <input
                    type="text"
                    placeholder="VD: PG-VNM-2711"
                    value={referenceNo}
                    onChange={(e) => setReferenceNo(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '8px 10px',
                      borderRadius: 8,
                      border: '1px solid #cbd5e1',
                      fontSize: 13,
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 4 }}>
                    Link ảnh chụp phiếu ký nhận (tùy chọn)
                  </label>
                  <input
                    type="text"
                    placeholder="https://..."
                    value={attachmentUrl}
                    onChange={(e) => setAttachmentUrl(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '8px 10px',
                      borderRadius: 8,
                      border: '1px solid #cbd5e1',
                      fontSize: 13,
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 4 }}>
                    Ghi chú giao dịch
                  </label>
                  <input
                    type="text"
                    placeholder="Ghi chú thêm nếu có..."
                    value={visitNote}
                    onChange={(e) => setVisitNote(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '8px 10px',
                      borderRadius: 8,
                      border: '1px solid #cbd5e1',
                      fontSize: 13,
                    }}
                  />
                </div>
              </div>
            </div>
          )}

          {step === 'DONE' && doneResult && (
            <div style={{ padding: '24px 12px', textAlign: 'center' }}>
              <CheckCircle2 size={48} color="#16a34a" style={{ margin: '0 auto 12px' }} />
              <h3 style={{ fontSize: 18, fontWeight: 800, color: '#0f172a', marginBottom: 6 }}>
                Đã hoàn tất cập nhật Tồn kho, Lô FEFO &amp; Công nợ NCC!
              </h3>
              <p style={{ fontSize: 13.5, color: '#475569', marginBottom: 16 }}>
                Toàn bộ dữ liệu nhập hàng bổ sung và đổi trả đã được ghi nhận đồng bộ.
              </p>
              <div
                style={{
                  maxWidth: 520,
                  margin: '0 auto',
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: 10,
                  padding: 16,
                  textAlign: 'left',
                  fontSize: 13,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                {doneResult.goodsReceiptCode && (
                  <div>
                    • Phiếu nhập kho trực tiếp: <strong>{doneResult.goodsReceiptCode}</strong>
                  </div>
                )}
                {doneResult.supplierReturnCode && (
                  <div>
                    • Phiếu đổi/trả hàng NCC: <strong>{doneResult.supplierReturnCode}</strong>
                  </div>
                )}
                <div>
                  • Tiền hàng nhập mới: <strong>{formatVnd(doneResult.totalRestockAmount)}</strong>
                </div>
                <div>
                  • Phụ thu / Bù trừ đổi trả:{' '}
                  <strong>{formatVnd(doneResult.totalExchangeAdjustment)}</strong>
                </div>
                <div>
                  • Dư nợ NCC sau giao dịch: <strong>{formatVnd(doneResult.supplierDebtAfter)}</strong>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          style={{
            padding: '12px 20px',
            borderTop: '1px solid #e2e8f0',
            background: '#f8fafc',
            display: 'flex',
            justifyContent: 'flex-end',
            gap: 10,
          }}
        >
          {step === 'PREVIEW' && (
            <button
              type="button"
              onClick={handleConfirm}
              disabled={isProcessing}
              style={{
                background: '#0f766e',
                color: '#ffffff',
                border: 'none',
                borderRadius: 8,
                padding: '9px 18px',
                fontWeight: 700,
                fontSize: 13.5,
                cursor: isProcessing ? 'not-allowed' : 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              {isProcessing && <Loader2 size={15} className="animate-spin" />}
              <span>Xác nhận hoàn tất &amp; Ghi sổ</span>
            </button>
          )}
          <button type="button" className="po-btn po-btn-secondary" onClick={onClose}>
            {step === 'DONE' ? 'Đóng' : 'Hủy'}
          </button>
        </div>
      </div>
    </div>
  );
};
