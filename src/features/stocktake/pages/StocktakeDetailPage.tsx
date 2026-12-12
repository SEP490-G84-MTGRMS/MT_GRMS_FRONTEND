import { useState, useEffect, useCallback } from 'react';
import type { FC } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Edit3,
  Printer,
  UserCheck,
  AlertTriangle,
  BarChart3,
} from 'lucide-react';
import { AdminToast, type ToastState } from '../../admin/components';
import { useBranchScope } from '../../../hooks/useBranchScope';
import { stocktakeApi } from '../api/stocktakeApi';
import { getStocktakeReasonMeta } from '../utils/stocktakeReasonTypes';
import type { StocktakeDetail } from '../types/stocktake.types';
import { formatStocktakeBatchCode } from '../utils/stocktakeLotExpand';
import '../../purchase-order/purchase-order.css';
import '../../../styles/so-list-page.css';

const fmt = (n: number) => new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 3 }).format(n);
const fmtMoney = (n: number) => new Intl.NumberFormat('vi-VN').format(Math.round(n));
const fmtDate = (iso?: string | null) => {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('vi-VN');
};

export const StocktakeDetailPage: FC<{ defaultRole?: 'store_owner' | 'employee' }> = ({
  defaultRole = 'store_owner',
}) => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { isEmployee } = useBranchScope(defaultRole);
  const showCost = !isEmployee;
  const basePath = isEmployee ? '/employee/stocktakes' : '/store-owner/stocktakes';

  const [detail, setDetail] = useState<StocktakeDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [isCompleting, setIsCompleting] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const showToast = useCallback(
    (message: string, type: ToastState['type'] = 'error') => {
      if (type === 'error') setErrorMsg(message);
      setToast({ id: Date.now().toString(), message, type });
      setTimeout(() => setToast(null), 4000);
    },
    []
  );

  useEffect(() => {
    const state = location.state as { toastMessage?: string; toastType?: ToastState['type'] } | null;
    if (state?.toastMessage) {
      showToast(state.toastMessage, state.toastType ?? 'success');
    }
  }, [location.state, showToast]);

  const loadDetail = useCallback(async () => {
    if (!id) return;
    setIsLoading(true);
    setErrorMsg('');
    try {
      const data = await stocktakeApi.getById(id);
      setDetail(data);
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } }; message?: string };
      const msg = e.response?.data?.message || e.message || 'Không thể tải chi tiết phiếu kiểm kê.';
      showToast(msg, 'error');
    } finally {
      setIsLoading(false);
    }
  }, [id, showToast]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const handleCompleteStocktake = async () => {
    if (!detail || detail.status !== 'DRAFT') return;
    setIsCompleting(true);
    setErrorMsg('');
    try {
      const updated = await stocktakeApi.complete(detail.id);
      setDetail(updated);
      showToast(
        detail.reasonType === 'CUSTOMER_RETURN'
          ? 'Đã xác nhận phiếu kiểm kê hàng lỗi đổi/trả!'
          : 'Đã hoàn thành phiếu kiểm kê và cân bằng tồn kho thành công!',
        'success'
      );
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } }; message?: string };
      showToast(
        e.response?.data?.message || e.message || 'Không thể hoàn thành phiếu kiểm kê.',
        'error'
      );
    } finally {
      setIsCompleting(false);
    }
  };

  if (isLoading) {
    return (
      <div style={{ padding: 40, textAlign: 'center', color: '#64748b' }}>
        Đang tải chi tiết phiếu kiểm kê hàng hóa...
      </div>
    );
  }

  if (!detail) {
    return (
      <div style={{ padding: 40, textAlign: 'center', color: '#dc2626' }}>
        <h3>{errorMsg || 'Không tìm thấy phiếu kiểm kê.'}</h3>
        <button
          type="button"
          className="po-btn po-btn-secondary"
          onClick={() => navigate(basePath)}
          style={{ marginTop: 12 }}
        >
          Quay lại danh sách
        </button>
      </div>
    );
  }

  const isDraft = detail.status === 'DRAFT';
  const reasonMeta = getStocktakeReasonMeta(detail.reasonType);
  const isCustomerReturn = detail.reasonType === 'CUSTOMER_RETURN';
  const isOwnerView = !isEmployee;
  const canComplete = isDraft && (!isCustomerReturn || isOwnerView);

  const steps = [
    {
      key: 'DRAFT',
      label: isCustomerReturn ? '1. Ghi nhận hàng lỗi (Chờ chủ xác nhận)' : '1. Lập phiếu & Đếm thực tế',
    },
    { key: 'COMPLETED', label: isCustomerReturn ? '2. Chủ đã xác nhận' : '2. Hoàn thành' },
  ];
  const currentStepIdx = detail.status === 'COMPLETED' ? 1 : 0;

  return (
    <div
      className="po-matrix-container"
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        minHeight: 0,
        flex: 1,
        overflow: 'auto',
        padding: '0 4px 24px',
      }}
    >
      <AdminToast toast={toast} onClose={() => setToast(null)} />

      {/* Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          marginBottom: 14,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button
            type="button"
            className="po-btn po-btn-secondary"
            onClick={() => navigate(basePath)}
            style={{ width: 34, height: 34, padding: 0, justifyContent: 'center', borderRadius: 8 }}
            title="Quay lại danh sách phiếu kiểm kê"
          >
            <ArrowLeft size={16} />
          </button>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <h1
                style={{
                  fontSize: 20,
                  fontWeight: 800,
                  color: '#0f172a',
                  margin: 0,
                  fontFamily: "'JetBrains Mono', Consolas, monospace",
                }}
              >
                {detail.code}
              </h1>
            </div>
            <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
              Ngày tạo: {new Date(detail.createdAt).toLocaleString('vi-VN')}
            </div>
          </div>
        </div>

        {/* Actions */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="po-btn po-btn-secondary"
            style={{ borderRadius: 8, height: 34 }}
            onClick={() => window.print()}
          >
            <Printer size={14} />
            <span>In biên bản</span>
          </button>

          {isDraft && (
            <>
              {!isCustomerReturn && (
                <button
                  type="button"
                  className="po-btn po-btn-secondary"
                  style={{ borderRadius: 8, height: 34 }}
                  onClick={() => navigate(`${basePath}/${detail.id}/edit`)}
                >
                  <Edit3 size={14} />
                  <span>Chỉnh sửa số liệu</span>
                </button>
              )}
              {canComplete ? (
                <button
                  type="button"
                  className="po-btn po-btn-primary"
                  style={{ backgroundColor: 'var(--blue-primary, #0f766e)', borderRadius: 8, height: 34 }}
                  disabled={isCompleting}
                  onClick={() => void handleCompleteStocktake()}
                >
                  <CheckCircle2 size={14} />
                  <span>
                    {isCompleting
                      ? isCustomerReturn
                        ? 'Đang xác nhận...'
                        : 'Đang cân bằng kho...'
                      : isCustomerReturn
                        ? 'Xác nhận hàng lỗi'
                        : 'Hoàn thành & Cân bằng kho'}
                  </span>
                </button>
              ) : (
                <span
                  style={{
                    fontSize: 12.5,
                    fontWeight: 600,
                    color: '#92400e',
                    backgroundColor: '#fef3c7',
                    border: '1px solid #fde68a',
                    borderRadius: 8,
                    padding: '6px 10px',
                  }}
                >
                  Chờ Chủ cửa hàng xác nhận
                </span>
              )}
            </>
          )}
        </div>
      </div>

      {errorMsg && (
        <div
          style={{
            marginBottom: 12,
            padding: '10px 14px',
            borderRadius: 12,
            backgroundColor: '#fff0f0',
            border: '1px solid #ffd6d6',
            color: '#b91c1c',
            fontSize: 13,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <AlertTriangle size={16} />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* 2-step progress */}
      <div
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #e2e8f0',
          borderRadius: 8,
          boxShadow: '0 1px 2px rgba(0, 0, 0, 0.03)',
          padding: '10px 16px',
          marginBottom: 12,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        {steps.map((st, idx) => {
          const isDone = currentStepIdx >= idx;
          const isLast = idx === steps.length - 1;
          return (
            <div
              key={st.key}
              style={{
                display: 'flex',
                alignItems: 'center',
                flex: isLast ? '0 0 auto' : 1,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, whiteSpace: 'nowrap' }}>
                <div
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: 9999,
                    backgroundColor: isDone ? 'var(--blue-primary, #0f766e)' : '#e2e8f0',
                    color: isDone ? '#ffffff' : '#64748b',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 12,
                    fontWeight: 700,
                    flexShrink: 0,
                  }}
                >
                  {isDone ? <Check size={13} strokeWidth={2.5} /> : idx + 1}
                </div>
                <span
                  style={{
                    fontSize: 13,
                    fontWeight: currentStepIdx === idx ? 700 : 600,
                    color: isDone ? 'var(--blue-primary, #0f766e)' : '#64748b',
                  }}
                >
                  {st.label}
                </span>
              </div>
              {!isLast && (
                <div
                  style={{
                    flex: 1,
                    height: 2,
                    backgroundColor: currentStepIdx > idx ? 'var(--blue-primary, #0f766e)' : '#e2e8f0',
                    margin: '0 16px',
                  }}
                />
              )}
            </div>
          );
        })}
      </div>

      {/* Info cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
          gap: 12,
          marginBottom: 12,
        }}
      >
        <div
          style={{
            background: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: 8,
            boxShadow: '0 1px 2px rgba(0, 0, 0, 0.03)',
            padding: 16,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
            <UserCheck size={14} />
            <span>Người lập &amp; Thời gian</span>
          </div>
          <div style={{ marginTop: 8, fontSize: 12.5, color: '#334155', display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <span>Loại kiểm kê:</span>
            <span
              style={{
                display: 'inline-block',
                padding: '2px 8px',
                borderRadius: 9999,
                fontSize: 11.5,
                fontWeight: 600,
                backgroundColor: reasonMeta.bg,
                color: reasonMeta.color,
                border: `1px solid ${reasonMeta.border}`,
              }}
            >
              {reasonMeta.label}
            </span>
          </div>
          <div style={{ marginTop: 4, fontSize: 12.5, color: '#334155' }}>
            Người kiểm kê: <b>{detail.createdByName || 'Nhân viên'}</b>
          </div>
          <div style={{ fontSize: 12, color: '#475569', marginTop: 4 }}>
            Ngày lập: {new Date(detail.createdAt).toLocaleString('vi-VN')}
          </div>
          <div style={{ fontSize: 12, color: '#008a38', marginTop: 4, fontWeight: 600 }}>
            Hoàn thành cân bằng:{' '}
            {detail.completedAt ? new Date(detail.completedAt).toLocaleString('vi-VN') : 'Chưa hoàn thành'}
          </div>
          {detail.note && (
            <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>
              Ghi chú: {detail.note}
            </div>
          )}
        </div>

        <div
          style={{
            background: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: 8,
            boxShadow: '0 1px 2px rgba(0, 0, 0, 0.03)',
            padding: 16,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
            <BarChart3 size={14} />
            <span>Tổng hợp chênh lệch</span>
          </div>
          <div style={{ marginTop: 8, display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}>
            <span style={{ color: '#475569' }}>Tổng tồn hệ thống / Thực tế:</span>
            <b style={{ fontFamily: "'JetBrains Mono', Consolas, monospace" }}>
              {fmt(detail.totalSystemQty)} / {fmt(detail.totalActualQty)}
            </b>
          </div>
          <div style={{ marginTop: 4, display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}>
            <span style={{ color: '#475569' }}>Tổng chênh lệch SL:</span>
            <b
              style={{
                fontFamily: "'JetBrains Mono', Consolas, monospace",
                color:
                  detail.totalVarianceQty < 0
                    ? '#ff3b30'
                    : detail.totalVarianceQty > 0
                      ? '#0066ff'
                      : '#008a38',
              }}
            >
              {detail.totalVarianceQty > 0
                ? `+${fmt(detail.totalVarianceQty)}`
                : fmt(detail.totalVarianceQty)}
            </b>
          </div>
          {showCost && (
            <div style={{ marginTop: 4, display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}>
              <span style={{ color: '#475569' }}>Giá trị chênh lệch:</span>
              <b
                style={{
                  fontFamily: "'JetBrains Mono', Consolas, monospace",
                  color:
                    detail.totalVarianceValue < 0
                      ? '#ff3b30'
                      : detail.totalVarianceValue > 0
                        ? '#0066ff'
                        : '#0f172a',
                }}
              >
                {detail.totalVarianceValue > 0
                  ? `+${fmtMoney(detail.totalVarianceValue)} đ`
                  : `${fmtMoney(detail.totalVarianceValue)} đ`}
              </b>
            </div>
          )}
        </div>
      </div>

      {/* Lines table */}
      <div
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #e2e8f0',
          borderRadius: 8,
          boxShadow: '0 1px 3px rgba(0, 0, 0, 0.05)',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          flex: 1,
        }}
      >
        <div style={{ overflowX: 'auto', flex: 1 }}>
          <table style={{ width: '100%', minWidth: 920, borderCollapse: 'collapse', fontSize: 12.5 }}>
            <thead>
              <tr
                style={{
                  backgroundColor: '#f8fafc',
                  borderBottom: '1px solid #e2e8f0',
                  color: '#475569',
                  fontWeight: 700,
                }}
              >
                <th style={{ padding: '9px 10px', textAlign: 'center', width: 42 }}>#</th>
                <th style={{ padding: '9px 10px', textAlign: 'left' }}>Sản phẩm / SKU</th>
                <th style={{ padding: '9px 10px', textAlign: 'left' }}>Mã lô / HSD</th>
                {showCost && <th style={{ padding: '9px 10px', textAlign: 'right' }}>Giá vốn</th>}
                <th style={{ padding: '9px 10px', textAlign: 'right' }}>Tồn hệ thống</th>
                <th style={{ padding: '9px 10px', textAlign: 'right' }}>Tồn thực tế</th>
                <th style={{ padding: '9px 10px', textAlign: 'right' }}>Chênh lệch</th>
                {showCost && <th style={{ padding: '9px 10px', textAlign: 'right' }}>Giá trị lệch</th>}
                <th style={{ padding: '9px 10px', textAlign: 'left' }}>Ghi chú</th>
              </tr>
            </thead>
            <tbody>
              {detail.lines.map((line, idx) => {
                const varianceValue = line.varianceQty * line.unitCost;
                const hasVariance = line.varianceQty !== 0;

                return (
                  <tr
                    key={line.id}
                    style={{
                      borderBottom: '1px solid #f1f5f9',
                      backgroundColor: hasVariance ? '#fff8eb' : '#ffffff',
                    }}
                  >
                    <td style={{ padding: '9px 10px', textAlign: 'center', color: '#64748b' }}>
                      {idx + 1}
                    </td>
                    <td style={{ padding: '9px 10px' }}>
                      <div style={{ fontWeight: 700, color: '#0f172a' }}>{line.productName}</div>
                      <div
                        style={{
                          fontSize: 11.5,
                          color: '#64748b',
                          fontFamily: "'JetBrains Mono', Consolas, monospace",
                        }}
                      >
                        {line.sku} · {line.unit}
                      </div>
                    </td>
                    <td style={{ padding: '9px 10px' }}>
                      <div
                        style={{
                          fontWeight: 700,
                          color: '#334155',
                          fontFamily: "'JetBrains Mono', Consolas, monospace",
                        }}
                      >
                        {formatStocktakeBatchCode(line.batchCode, line.expiryDate, line.hasBatches)}
                      </div>
                      <div style={{ fontSize: 11.5, color: '#64748b' }}>
                        HSD: {fmtDate(line.expiryDate)}
                      </div>
                    </td>
                    {showCost && (
                      <td
                        style={{
                          padding: '9px 10px',
                          textAlign: 'right',
                          fontFamily: "'JetBrains Mono', Consolas, monospace",
                          fontVariantNumeric: 'tabular-nums',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {fmtMoney(line.unitCost)} đ
                      </td>
                    )}
                    <td
                      style={{
                        padding: '9px 10px',
                        textAlign: 'right',
                        fontWeight: 700,
                        fontFamily: "'JetBrains Mono', Consolas, monospace",
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {fmt(line.systemQty)}
                    </td>
                    <td
                      style={{
                        padding: '9px 10px',
                        textAlign: 'right',
                        fontWeight: 800,
                        fontFamily: "'JetBrains Mono', Consolas, monospace",
                        fontVariantNumeric: 'tabular-nums',
                        color: '#0f172a',
                      }}
                    >
                      {fmt(line.actualQty)}
                    </td>
                    <td
                      style={{
                        padding: '9px 10px',
                        textAlign: 'right',
                        fontWeight: 800,
                        fontFamily: "'JetBrains Mono', Consolas, monospace",
                        fontVariantNumeric: 'tabular-nums',
                        color:
                          line.varianceQty < 0
                            ? '#ff3b30'
                            : line.varianceQty > 0
                              ? '#0066ff'
                              : '#008a38',
                      }}
                    >
                      {line.varianceQty > 0 ? `+${fmt(line.varianceQty)}` : fmt(line.varianceQty)}
                    </td>
                    {showCost && (
                      <td
                        style={{
                          padding: '9px 10px',
                          textAlign: 'right',
                          fontWeight: 700,
                          fontFamily: "'JetBrains Mono', Consolas, monospace",
                          fontVariantNumeric: 'tabular-nums',
                          whiteSpace: 'nowrap',
                          color:
                            varianceValue < 0
                              ? '#ff3b30'
                              : varianceValue > 0
                                ? '#0066ff'
                                : '#64748b',
                        }}
                      >
                        {varianceValue > 0
                          ? `+${fmtMoney(varianceValue)} đ`
                          : `${fmtMoney(varianceValue)} đ`}
                      </td>
                    )}
                    <td style={{ padding: '9px 10px', color: '#475569' }}>
                      {line.note || '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default StocktakeDetailPage;
