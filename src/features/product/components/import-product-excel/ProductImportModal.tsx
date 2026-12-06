import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent, FC } from 'react';
import {
  X,
  Upload,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Loader2,
  Info,
  ArrowLeft,
} from 'lucide-react';
import {
  productApi,
  type InitialImportOptions,
  type InitialImportResult,
} from '../../api/productApi';
import { useBranchScope, type ActiveBranchInfo } from '../../../../hooks/useBranchScope';
import './ProductImportModal.css';

interface ProductImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImported: (result: InitialImportResult) => void;
}

const MAX_EXCEL_FILE_BYTES = 10 * 1024 * 1024;

const DEFAULT_OPTIONS: InitialImportOptions = {
  replaceDuplicateName: false,
  replaceDuplicateBarcode: false,
  updateStock: false,
  updateCostPrice: false,
  updateDescription: false,
};

const ACTION_META = {
  CREATE: { label: 'Tạo mới', cls: 'pim-badge--create' },
  UPDATE: { label: 'Ghi đè', cls: 'pim-badge--update' },
  ERROR: { label: 'Lỗi', cls: 'pim-badge--error' },
} as const;

function formatActiveBranchLabel(branch: ActiveBranchInfo): string {
  if (branch.id === 'ALL') {
    return '';
  }
  if (branch.code) {
    return `${branch.code} - ${branch.name}`;
  }
  return branch.name;
}

function validateSelectedExcelFile(file: File, branchId: string): string | null {
  if (!branchId) {
    return 'Vui lòng chọn chi nhánh trên thanh Top bar trước khi nhập Excel.';
  }
  if (!file.name.toLowerCase().endsWith('.xlsx')) {
    return 'Chỉ hỗ trợ file Excel định dạng .xlsx.';
  }
  if (file.size > MAX_EXCEL_FILE_BYTES) {
    return 'File Excel vượt quá giới hạn 10MB.';
  }
  return null;
}

export const ProductImportModal: FC<ProductImportModalProps> = ({
  isOpen,
  onClose,
  onImported,
}) => {
  const { scopedBranchId, topbarBranch } = useBranchScope();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [options, setOptions] = useState<InitialImportOptions>(DEFAULT_OPTIONS);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [importResult, setImportResult] = useState<InitialImportResult | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const activeBranchLabel = formatActiveBranchLabel(topbarBranch);

  useEffect(() => {
    setSelectedFile(null);
    setImportResult(null);
    setErrorMessage('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, [scopedBranchId]);

  if (!isOpen) {
    return null;
  }

  const handleClose = () => {
    if (isBusy) return;
    setSelectedFile(null);
    setImportResult(null);
    setErrorMessage('');
    setOptions(DEFAULT_OPTIONS);
    onClose();
  };

  const handleDownloadTemplate = async () => {
    if (isBusy) return;
    setIsBusy(true);
    setErrorMessage('');
    try {
      await productApi.downloadInitialImportTemplate();
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || err?.message || 'Không thể tải file mẫu.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const pickedFile = event.target.files?.[0];
    event.target.value = '';
    if (!pickedFile) return;

    const validationError = validateSelectedExcelFile(pickedFile, scopedBranchId);
    if (validationError) {
      setErrorMessage(validationError);
      return;
    }

    setSelectedFile(pickedFile);
    setIsBusy(true);
    setErrorMessage('');
    try {
      const preview = await productApi.importInitialInventory(pickedFile, scopedBranchId, true, options);
      setImportResult(preview);
    } catch (err: any) {
      setImportResult(null);
      setErrorMessage(err?.response?.data?.message || err?.message || 'Không đọc được file Excel.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleConfirmImport = async () => {
    if (!selectedFile || !scopedBranchId || isBusy) return;
    setIsBusy(true);
    setErrorMessage('');
    try {
      const committed = await productApi.importInitialInventory(selectedFile, scopedBranchId, false, options);
      setImportResult(committed);
      onImported(committed);
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || err?.message || 'Nhập Excel thất bại.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleBackToOptions = () => {
    setImportResult(null);
    setSelectedFile(null);
    setErrorMessage('');
  };

  const canConfirmImport = Boolean(
    importResult && importResult.isPreview && importResult.applicableCount > 0 && !isBusy
  );

  const renderOptionsForm = () => (
    <div className="pim-options-list">
      <div className="pim-option-group">
        <div className="pim-option-heading">
          <span>
            Xử lý <em>trùng</em> mã hàng/mã vạch, <em>khác</em> tên hàng hóa?
          </span>
        </div>
        <label className="pim-radio-label">
          <input
            type="radio"
            name="replaceDuplicateName"
            className="pim-radio-input"
            checked={!options.replaceDuplicateName}
            onChange={() => setOptions((prev) => ({ ...prev, replaceDuplicateName: false }))}
          />
          <span>Báo lỗi và dừng import</span>
        </label>
        <label className="pim-radio-label">
          <input
            type="radio"
            name="replaceDuplicateName"
            className="pim-radio-input"
            checked={options.replaceDuplicateName}
            onChange={() => setOptions((prev) => ({ ...prev, replaceDuplicateName: true }))}
          />
          <span>Thay thế tên hàng cũ bằng tên hàng mới</span>
        </label>
      </div>

      <div className="pim-option-group">
        <div className="pim-option-heading">
          <span>Xử lý trùng mã vạch, khác mã hàng?</span>
          <span title="Áp dụng khi file có mã vạch đã thuộc 1 sản phẩm khác trong chi nhánh">
            <Info size={14} color="var(--blue-primary, #0f766e)" />
          </span>
        </div>
        <label className="pim-radio-label">
          <input
            type="radio"
            name="replaceDuplicateBarcode"
            className="pim-radio-input"
            checked={!options.replaceDuplicateBarcode}
            onChange={() => setOptions((prev) => ({ ...prev, replaceDuplicateBarcode: false }))}
          />
          <span>Báo lỗi và dừng import</span>
        </label>
        <label className="pim-radio-label">
          <input
            type="radio"
            name="replaceDuplicateBarcode"
            className="pim-radio-input"
            checked={options.replaceDuplicateBarcode}
            onChange={() => setOptions((prev) => ({ ...prev, replaceDuplicateBarcode: true }))}
          />
          <span>Thay thế mã hàng cũ bằng mã hàng mới</span>
        </label>
      </div>

      <div className="pim-option-group">
        <div className="pim-option-heading">
          <span>Cập nhật tồn kho?</span>
          <span title="Sản phẩm tạo mới luôn khởi tạo tồn đầu kỳ. Tùy chọn này quyết định có ghi đè tồn kho của sản phẩm đã tồn tại hay không.">
            <Info size={14} color="var(--blue-primary, #0f766e)" />
          </span>
        </div>
        <label className="pim-radio-label">
          <input
            type="radio"
            name="updateStock"
            className="pim-radio-input"
            checked={!options.updateStock}
            onChange={() => setOptions((prev) => ({ ...prev, updateStock: false }))}
          />
          <span>Không</span>
        </label>
        <label className="pim-radio-label">
          <input
            type="radio"
            name="updateStock"
            className="pim-radio-input"
            checked={options.updateStock}
            onChange={() => setOptions((prev) => ({ ...prev, updateStock: true }))}
          />
          <span>Có</span>
        </label>
      </div>

      <div className="pim-option-group">
        <div className="pim-option-heading">
          <span>Cập nhật giá vốn?</span>
        </div>
        <label className="pim-radio-label">
          <input
            type="radio"
            name="updateCostPrice"
            className="pim-radio-input"
            checked={!options.updateCostPrice}
            onChange={() => setOptions((prev) => ({ ...prev, updateCostPrice: false }))}
          />
          <span>Không</span>
        </label>
        <label className="pim-radio-label">
          <input
            type="radio"
            name="updateCostPrice"
            className="pim-radio-input"
            checked={options.updateCostPrice}
            onChange={() => setOptions((prev) => ({ ...prev, updateCostPrice: true }))}
          />
          <span>Có</span>
        </label>
      </div>

      <div className="pim-option-group">
        <div className="pim-option-heading">
          <span>Cập nhật mô tả?</span>
        </div>
        <label className="pim-radio-label">
          <input
            type="radio"
            name="updateDescription"
            className="pim-radio-input"
            checked={!options.updateDescription}
            onChange={() => setOptions((prev) => ({ ...prev, updateDescription: false }))}
          />
          <span>Không</span>
        </label>
        <label className="pim-radio-label">
          <input
            type="radio"
            name="updateDescription"
            className="pim-radio-input"
            checked={options.updateDescription}
            onChange={() => setOptions((prev) => ({ ...prev, updateDescription: true }))}
          />
          <span>Có</span>
        </label>
      </div>
    </div>
  );

  const renderPreviewTable = (result: InitialImportResult) => (
    <div className="pim-preview-container">
      <div className="pim-summary-bar">
        <span className="pim-stat-create">Tạo mới: {result.createCount}</span>
        <span className="pim-stat-update">Ghi đè: {result.updateCount}</span>
        <span className="pim-stat-error">Lỗi: {result.errorCount}</span>
      </div>

      {!result.isPreview && (
        <div className="pim-success-banner">
          <CheckCircle2 size={16} />
          <span>
            Đã nhập xong: {result.createCount} tạo mới, {result.updateCount} ghi đè
            {result.errorCount > 0 ? `, bỏ qua ${result.errorCount} dòng lỗi` : ''}.
          </span>
        </div>
      )}

      <div className="pim-table-wrap">
        <table className="pim-table">
          <thead>
            <tr>
              <th>Dòng</th>
              <th>Mã hàng</th>
              <th>Tên hàng</th>
              <th className="pim-num">Giá vốn</th>
              <th className="pim-num">Giá bán</th>
              <th className="pim-num">Tồn kho</th>
              <th className="pim-center">HSD</th>
              <th className="pim-center">Trạng thái</th>
              <th>Ghi chú</th>
            </tr>
          </thead>
          <tbody>
            {result.rows.map((row) => {
              const meta = ACTION_META[row.action];
              const isErrorRow = row.action === 'ERROR';
              return (
                <tr
                  key={`${row.rowNumber}-${row.productCode}`}
                  className={isErrorRow ? 'pim-row-error' : undefined}
                >
                  <td>{row.rowNumber}</td>
                  <td className="pim-code-cell">{row.productCode}</td>
                  <td className="pim-name-cell">{row.productName}</td>
                  <td className="pim-num">
                    {row.costPrice != null ? `${Math.round(row.costPrice).toLocaleString('vi-VN')}đ` : '—'}
                  </td>
                  <td className="pim-num">
                    <strong>{Math.round(row.sellingPrice).toLocaleString('vi-VN')}đ</strong>
                  </td>
                  <td className="pim-num">
                    {row.initialStock > 0 ? (
                      <>
                        <strong>{row.initialStock.toLocaleString('vi-VN')}</strong> {row.baseUnit}
                      </>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="pim-center">{row.expiryDateDisplay || '—'}</td>
                  <td className="pim-center">
                    <span className={`pim-badge ${meta.cls}`}>{meta.label}</span>
                  </td>
                  <td>
                    <div className={isErrorRow ? 'pim-msg-error' : 'pim-msg-normal'}>
                      {row.message}
                    </div>
                    {row.warningMessage && (
                      <div className="pim-warning">
                        <AlertTriangle size={12} />
                        <span>{row.warningMessage}</span>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );

  const renderFooterActions = () => {
    if (!importResult) {
      return (
        <button
          type="button"
          className="po-btn po-btn-primary pim-primary-btn"
          disabled={isBusy || !scopedBranchId}
          onClick={() => fileInputRef.current?.click()}
        >
          {isBusy ? <Loader2 size={15} className="animate-spin" /> : <Upload size={15} />}
          <span>Chọn file dữ liệu</span>
        </button>
      );
    }

    if (importResult.isPreview) {
      return (
        <>
          <button
            type="button"
            className="po-btn po-btn-secondary"
            disabled={isBusy}
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload size={14} />
            <span>Chọn file khác</span>
          </button>
          <button
            type="button"
            className="po-btn po-btn-primary pim-primary-btn"
            disabled={!canConfirmImport}
            onClick={handleConfirmImport}
          >
            {isBusy ? <Loader2 size={15} className="animate-spin" /> : <CheckCircle2 size={15} />}
            <span>Xác nhận nhập ({importResult.applicableCount} SP)</span>
          </button>
        </>
      );
    }

    return null;
  };

  const closeButtonLabel = importResult && !importResult.isPreview ? 'Đóng' : 'Hủy';

  return (
    <div className="pim-backdrop" onClick={handleClose}>
      <div className="pim-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="pim-header">
          <div>
            <div className="pim-header-title">
              <strong>Nhập hàng hóa từ file dữ liệu</strong>{' '}
              <span className="pim-header-sub">
                (Tải về file mẫu:{' '}
                <button
                  type="button"
                  className="pim-template-link"
                  onClick={handleDownloadTemplate}
                  disabled={isBusy}
                >
                  Excel file
                </button>
                )
              </span>
            </div>
            {activeBranchLabel && (
              <div className="pim-branch-meta">
                Chi nhánh áp dụng (Top bar): <strong>{activeBranchLabel}</strong>
              </div>
            )}
          </div>
          <button
            type="button"
            className="pim-close-btn"
            onClick={handleClose}
            disabled={isBusy}
            title="Đóng"
          >
            <X size={18} />
          </button>
        </div>

        <div className="pim-body">
          {errorMessage && (
            <div className="pim-error-banner">
              <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>{errorMessage}</span>
            </div>
          )}

          {importResult ? renderPreviewTable(importResult) : renderOptionsForm()}

          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx"
            onChange={handleFileChange}
            style={{ display: 'none' }}
          />
        </div>

        <div className="pim-footer">
          <div>
            {importResult && importResult.isPreview && (
              <button
                type="button"
                className="po-btn po-btn-secondary"
                disabled={isBusy}
                onClick={handleBackToOptions}
              >
                <ArrowLeft size={14} />
                <span>Tùy chọn</span>
              </button>
            )}
          </div>

          <div className="pim-footer-right">
            <button
              type="button"
              className="po-btn po-btn-secondary"
              disabled={isBusy}
              onClick={handleClose}
            >
              {closeButtonLabel}
            </button>
            {renderFooterActions()}
          </div>
        </div>
      </div>
    </div>
  );
};
