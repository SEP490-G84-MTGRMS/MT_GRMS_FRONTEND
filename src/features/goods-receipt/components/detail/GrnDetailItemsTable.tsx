import { Fragment } from 'react';
import type { FC } from 'react';
import { Boxes, Layers } from 'lucide-react';
import {
  formatDateVi,
  formatQuantity,
  formatVnd,
  type GroupedDetailItemRow,
} from '../../lib/grnDisplayUtils';

interface GrnDetailItemsTableProps {
  items: GroupedDetailItemRow[];
  subTotal: number;
}

export const GrnDetailItemsTable: FC<GrnDetailItemsTableProps> = ({ items, subTotal }) => {
  const totalQty = items.reduce((sum, item) => sum + item.receivedQty, 0);

  return (
    <div
      style={{
        padding: '14px 16px',
        display: 'flex',
        flexDirection: 'column',
        minHeight: 0,
        flex: 1,
        border: '1px solid #e2e8f0',
        borderRadius: 10,
        backgroundColor: '#ffffff',
        boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
        boxSizing: 'border-box',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          marginBottom: 10,
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Boxes size={16} color="#0d9488" />
          <h2
            style={{
              fontSize: 13.5,
              fontWeight: 700,
              color: '#0f172a',
              textTransform: 'uppercase',
              letterSpacing: 0.3,
              margin: 0,
            }}
          >
            Danh sách hàng hóa
          </h2>
          <span
            style={{
              padding: '1px 8px',
              borderRadius: 12,
              backgroundColor: '#f1f5f9',
              color: '#475569',
              fontSize: 11.5,
              fontWeight: 700,
            }}
          >
            {items.length} mặt hàng
          </span>
        </div>
      </div>

      <div
        style={{
          width: '100%',
          flex: 1,
          minHeight: 0,
          overflowX: 'hidden',
          overflowY: 'auto',
          border: '1px solid #e2e8f0',
          borderRadius: items.length > 0 ? '6px 6px 0 0' : 6,
          borderBottom: items.length > 0 ? 'none' : '1px solid #e2e8f0',
        }}
      >
        <table
          style={{
            width: '100%',
            tableLayout: 'fixed',
            borderCollapse: 'collapse',
            fontSize: 12.5,
            textAlign: 'left',
          }}
        >
          <thead>
            <tr
              style={{
                backgroundColor: '#f8fafc',
                borderBottom: '1px solid #cbd5e1',
                color: '#475569',
                fontSize: 11,
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: 0.3,
                whiteSpace: 'nowrap',
              }}
            >
              <th style={{ padding: '9px 6px', textAlign: 'center', width: '5%', position: 'sticky', top: 0, zIndex: 2, backgroundColor: '#f8fafc' }}>
                STT
              </th>
              <th style={{ padding: '9px 8px', width: '13%', position: 'sticky', top: 0, zIndex: 2, backgroundColor: '#f8fafc' }}>
                Mã hàng
              </th>
              <th style={{ padding: '9px 8px', width: '25%', position: 'sticky', top: 0, zIndex: 2, backgroundColor: '#f8fafc' }}>
                Tên sản phẩm
              </th>
              <th style={{ padding: '9px 6px', textAlign: 'center', width: '9%', position: 'sticky', top: 0, zIndex: 2, backgroundColor: '#f8fafc' }}>
                ĐVT nhập
              </th>
              <th style={{ padding: '9px 8px', textAlign: 'right', width: '10%', position: 'sticky', top: 0, zIndex: 2, backgroundColor: '#f8fafc' }}>
                Số lượng
              </th>
              <th style={{ padding: '9px 8px', textAlign: 'right', width: '12%', position: 'sticky', top: 0, zIndex: 2, backgroundColor: '#f8fafc' }}>
                Đơn giá
              </th>
              <th style={{ padding: '9px 8px', textAlign: 'right', width: '12%', position: 'sticky', top: 0, zIndex: 2, backgroundColor: '#f8fafc' }}>
                Giảm giá
              </th>
              <th style={{ padding: '9px 10px', textAlign: 'right', width: '14%', position: 'sticky', top: 0, zIndex: 2, backgroundColor: '#f8fafc' }}>
                Thành tiền
              </th>
            </tr>
          </thead>

          <tbody>
            {items.length === 0 ? (
              <tr>
                <td
                  colSpan={8}
                  style={{
                    padding: '36px 16px',
                    textAlign: 'center',
                    color: '#64748b',
                    fontSize: 13,
                  }}
                >
                  Phiếu nhập này chưa có dòng hàng hóa nào.
                </td>
              </tr>
            ) : (
              items.map((row, idx) => {
                const showBatchRow = row.hasBatches && row.batches.length > 0;
                return (
                  <Fragment key={row.key}>
                    <tr
                      style={{
                        borderBottom: showBatchRow ? 'none' : '1px solid #e2e8f0',
                        backgroundColor: '#ffffff',
                      }}
                    >
                      <td style={{ padding: '10px 6px', textAlign: 'center', color: '#64748b', fontSize: 12 }}>
                        {idx + 1}
                      </td>
                      <td
                        style={{
                          padding: '10px 8px',
                          fontFamily: "'JetBrains Mono', Consolas, monospace",
                          fontWeight: 700,
                          color: '#0d9488',
                          fontSize: 12,
                          wordBreak: 'break-word',
                        }}
                      >
                        {row.productCode}
                      </td>
                      <td
                        style={{
                          padding: '10px 8px',
                          fontWeight: 600,
                          color: '#0f172a',
                          whiteSpace: 'normal',
                          wordBreak: 'break-word',
                          lineHeight: 1.35,
                        }}
                      >
                        <div>{row.productName}</div>
                        {row.note && (
                          <div style={{ fontSize: 11, fontWeight: 400, color: '#64748b', marginTop: 2 }}>
                            Ghi chú: {row.note}
                          </div>
                        )}
                      </td>
                      <td style={{ padding: '10px 6px', textAlign: 'center', color: '#334155', fontWeight: 500 }}>
                        {row.unitName}
                      </td>
                      <td
                        style={{
                          padding: '10px 8px',
                          textAlign: 'right',
                          fontFamily: "'JetBrains Mono', Consolas, monospace",
                          fontWeight: 700,
                          color: '#0f172a',
                        }}
                      >
                        {formatQuantity(row.receivedQty)}
                      </td>
                      <td
                        style={{
                          padding: '10px 8px',
                          textAlign: 'right',
                          fontFamily: "'JetBrains Mono', Consolas, monospace",
                          color: '#334155',
                        }}
                      >
                        {formatVnd(row.unitPrice)}
                      </td>
                      <td
                        style={{
                          padding: '10px 8px',
                          textAlign: 'right',
                          fontFamily: "'JetBrains Mono', Consolas, monospace",
                          color: row.discountAmount > 0 ? '#dc2626' : '#64748b',
                          fontWeight: row.discountAmount > 0 ? 600 : 400,
                        }}
                      >
                        {formatVnd(row.discountAmount)}
                      </td>
                      <td
                        style={{
                          padding: '10px 10px',
                          textAlign: 'right',
                          fontFamily: "'JetBrains Mono', Consolas, monospace",
                          fontWeight: 700,
                          color: '#0f172a',
                        }}
                      >
                        {formatVnd(row.lineAmount)}
                      </td>
                    </tr>

                    {showBatchRow && (
                      <tr
                        style={{
                          borderBottom: '1px solid #e2e8f0',
                          backgroundColor: '#f8fbff',
                        }}
                      >
                        <td colSpan={8} style={{ padding: '6px 12px 9px 40px' }}>
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              flexWrap: 'wrap',
                              gap: 8,
                            }}
                          >
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                fontSize: 11,
                                fontWeight: 600,
                                color: '#64748b',
                              }}
                            >
                              <Layers size={12} color="#0066FF" />
                              <span>Lô hàng:</span>
                            </span>

                            {row.batches.map((b) => (
                              <span
                                key={b.lineId}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 8,
                                  padding: '3px 10px',
                                  borderRadius: 6,
                                  backgroundColor: '#f0f6ff',
                                  border: '1px solid #dbe9fe',
                                  color: '#003d99',
                                  fontSize: 11.5,
                                  fontWeight: 600,
                                  fontFamily: "'JetBrains Mono', Consolas, monospace",
                                }}
                              >
                                <span>{b.batchCode}</span>
                                <span style={{ color: '#93c5fd' }}>|</span>
                                <span style={{ color: '#334155' }}>HSD: {formatDateVi(b.expiryDate)}</span>
                                <span style={{ color: '#93c5fd' }}>|</span>
                                <span style={{ color: '#0f766e' }}>
                                  SL: {formatQuantity(b.receivedQty)} {row.unitName}
                                </span>
                              </span>
                            ))}
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {items.length > 0 && (
        <div
          style={{
            flexShrink: 0,
            borderTop: '2px solid #cbd5e1',
            backgroundColor: '#f8fafc',
            borderBottomLeftRadius: 6,
            borderBottomRightRadius: 6,
            padding: '10px 12px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
            flexWrap: 'wrap',
            fontSize: 12,
            fontWeight: 700,
            color: '#0f172a',
          }}
        >
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 16 }}>
            <span>TỔNG CỘNG:</span>
            <span style={{ color: '#0066FF', fontWeight: 600 }}>
              Tổng số lượng <strong>{formatQuantity(totalQty)}</strong>
            </span>
          </div>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, marginLeft: 'auto' }}>
            <span style={{ color: '#64748b', fontWeight: 600 }}>Tổng tiền hàng</span>
            <span
              style={{
                fontFamily: "'JetBrains Mono', Consolas, monospace",
                fontSize: 13.5,
                color: '#0d9488',
              }}
            >
              {formatVnd(subTotal)} đ
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
