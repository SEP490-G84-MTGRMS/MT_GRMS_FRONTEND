import { useState, useEffect, useCallback } from 'react';
import type { FC } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Edit3,
  Printer,
  Building2,
  UserCheck,
  AlertTriangle,
  BarChart3,
} from 'lucide-react';
import { AdminToast, type ToastState } from '../../admin/components';
import { stocktakeApi } from '../api/stocktakeApi';
import { stocktakeStatusBadge } from './StocktakeListPage';
import { SCOPE_TYPE_LABELS, type StocktakeDetail } from '../types/stocktake.types';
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
  const basePath = defaultRole === 'employee' ? '/employee/stocktakes' : '/store-owner/stocktakes';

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
    const state = location.state as { toastMessage?: string } | null;
    if (state?.toastMessage) {
      showToast(state.toastMessage, 'success');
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
      showToast('Đã hoàn thành phiếu kiểm kê và cân bằng tồn kho thành công!', 'success');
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

  const badge = stocktakeStatusBadge(detail.status);
  const isDraft = detail.status === 'DRAFT';

  const steps = [
    { key: 'DRAFT', label: '1. Lập phiếu & Đếm thực tế (Bản nháp)' },
    { key: 'COMPLETED', label: '2. Hoàn thành & Cân bằng tồn kho' },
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
            style={{ width: 36, height: 36, padding: 0, justifyContent: 'center', borderRadius: 9999 }}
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
              <span
                style={{
                  display: 'inline-block',
                  padding: '3px 12px',
                  borderRadius: 9999,
                  fontSize: 12,
                  fontWeight: 700,
                  backgroundColor: badge.bg,
                  color: badge.color,
                  border: `1px solid ${badge.border}`,
                }}
              >
                {badge.label}
              </span>
            </div>
            <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
              Chi nhánh: <b>{detail.branchName}</b> · Phạm vi:{' '}
              <b>{SCOPE_TYPE_LABELS[detail.scopeType] || detail.scopeType}</b> · Ngày tạo:{' '}
              {new Date(detail.createdAt).toLocaleString('vi-VN')}
            </div>
          </div>
        </div>

        {/* Actions */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="po-btn po-btn-secondary"
            style={{ borderRadius: 9999 }}
            onClick={() => window.print()}
          >
            <Printer size={14} />
            <span>In biên bản</span>
          </button>

          {isDraft && (
            <>
              <button
                type="button"
                className="po-btn po-btn-secondary"
                style={{ borderRadius: 9999 }}
                onClick={() => navigate(`${basePath}/${detail.id}/edit`)}
              >
                <Edit3 size={14} />
                <span>Chỉnh sửa số liệu</span>
              </button>
              <button
                type="button"
                className="po-btn po-btn-primary"
                style={{ backgroundColor: '#0066ff', borderRadius: 9999 }}
                disabled={isCompleting}
                onClick={() => void handleCompleteStocktake()}
              >
                <CheckCircle2 size={14} />
                <span>{isCompleting ? 'Đang cân bằng kho...' : 'Hoàn thành & Cân bằng kho'}</span>
              </button>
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
          border: '1px solid #e5edf8',
          borderRadius: 20,
          padding: '12px 20px',
          marginBottom: 12,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        {steps.map((st, idx) => {
          const isDone = currentStepIdx >= idx;
          return (
            <div key={st.key} style={{ display: 'flex', alignItems: 'center', flex: 1 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div
                  style={{
                    width: 26,
                    height: 26,
                    borderRadius: 9999,
                    backgroundColor: isDone ? '#0066ff' : '#e2e8f0',
                    color: isDone ? '#ffffff' : '#64748b',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 12,
                    fontWeight: 700,
                  }}
                >
                  {isDone ? '✓' : idx + 1}
                </div>
                <span
                  style={{
                    fontSize: 12.5,
                    fontWeight: currentStepIdx === idx ? 700 : 500,
                    color: isDone ? '#0066ff' : '#64748b',
                  }}
                >
                  {st.label}
                </span>
              </div>
              {idx < steps.length - 1 && (
                <div
                  style={{
                    flex: 1,
                    height: 2,
                    backgroundColor: currentStepIdx > idx ? '#0066ff' : '#e2e8f0',
                    margin: '0 14px',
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
        <div style={{ background: '#fff', border: '1px solid #e5edf8', borderRadius: 20, padding: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
            <Building2 size={14} />
            <span>Thông tin Chi nhánh &amp; Phạm vi</span>
          </div>
          <div style={{ marginTop: 8, fontSize: 14, fontWeight: 700, color: '#0f172a' }}>
            {detail.branchName}
          </div>
          <div style={{ fontSize: 12.5, color: '#475569', marginTop: 4 }}>
            Phạm vi: <b>{SCOPE_TYPE_LABELS[detail.scopeType] || detail.scopeType}</b>
          </div>
          {detail.note && (
            <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>
              Ghi chú: {detail.note}
            </div>
          )}
        </div>

        <div style={{ background: '#fff', border: '1px solid #e5edf8', borderRadius: 20, padding: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
            <UserCheck size={14} />
            <span>Người lập &amp; Thời gian</span>
          </div>
          <div style={{ marginTop: 8, fontSize: 12.5, color: '#334155' }}>
            Người kiểm kê: <b>{detail.createdByName || 'Nhân viên'}</b>
          </div>
          <div style={{ fontSize: 12, color: '#475569', marginTop: 4 }}>
            Ngày lập: {new Date(detail.createdAt).toLocaleString('vi-VN')}
          </div>
          <div style={{ fontSize: 12, color: '#008a38', marginTop: 4, fontWeight: 600 }}>
            Hoàn thành cân bằng:{' '}
            {detail.completedAt ? new Date(detail.completedAt).toLocaleString('vi-VN') : 'Chưa hoàn thành'}
          </div>
        </div>

        <div style={{ background: '#fff', border: '1px solid #e5edf8', borderRadius: 20, padding: 16 }}>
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
        </div>
      </div>

      {/* Lines table */}
      <div
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #e5edf8',
          borderRadius: 20,
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          flex: 1,
        }}
      >
        <div
          style={{
            padding: '12px 16px',
            borderBottom: '1px solid #e5edf8',
            backgroundColor: '#f8fafc',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <div style={{ fontWeight: 700, fontSize: 14, color: '#0f172a' }}>
            Chi tiết kiểm kê ({detail.lines.length} dòng lô hàng)
          </div>
          <div style={{ display: 'flex', gap: 16, fontSize: 12.5 }}>
            <span>
              Dòng lệch: <b style={{ color: '#ff9500' }}>{detail.discrepancyLines}</b>
            </span>
            <span>
              Tổng chênh lệch:{' '}
              <b
                style={{
                  fontFamily: "'JetBrains Mono', Consolas, monospace",
                  color: detail.totalVarianceQty < 0 ? '#ff3b30' : '#0066ff',
                }}
              >
                {detail.totalVarianceQty > 0
                  ? `+${fmt(detail.totalVarianceQty)}`
                  : fmt(detail.totalVarianceQty)}
              </b>
            </span>
          </div>
        </div>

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
                <th style={{ padding: '9px 10px', textAlign: 'right' }}>Giá vốn</th>
                <th style={{ padding: '9px 10px', textAlign: 'right' }}>Tồn hệ thống</th>
                <th style={{ padding: '9px 10px', textAlign: 'right' }}>Tồn thực tế</th>
                <th style={{ padding: '9px 10px', textAlign: 'right' }}>Chênh lệch</th>
                <th style={{ padding: '9px 10px', textAlign: 'right' }}>Giá trị lệch</th>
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
                        {line.batchCode || '—'}
                      </div>
                      <div style={{ fontSize: 11.5, color: '#64748b' }}>
                        HSD: {fmtDate(line.expiryDate)}
                      </div>
                    </td>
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
