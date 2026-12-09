import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle, FileText, Loader2 } from 'lucide-react';
import type { TransferOrder } from '../types';
import { TablePagination } from '../../../components/common';

export interface TransferListTableProps {
  transfers: TransferOrder[];
  isLoading: boolean;
  isStoreOwner: boolean;
  userBranchId: string;
  pageIndex: number;
  pageSize: number;
  totalItems: number;
  onSelectTransfer: (transfer: TransferOrder) => void;
  onNavigateReceive: (transferId: string) => void;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
}

const renderTransferStatus = (transfer: TransferOrder) => {
  switch (transfer.status) {
    case 'Returned':
      return <span className="trf-status-badge trf-status-badge--returned">Đã hoàn trả kho nguồn</span>;
    case 'Completed':
      return transfer.hasDiscrepancy ? (
        <span className="trf-status-badge trf-status-badge--discrepancy">Hoàn tất có chênh lệch</span>
      ) : (
        <span className="trf-status-badge trf-status-badge--completed">Hoàn tất</span>
      );
    case 'Pending':
      return <span className="trf-status-badge trf-status-badge--pending">Chờ xuất kho</span>;
    case 'InTransit':
      return <span className="trf-status-badge trf-status-badge--transit">Đang chuyển</span>;
    default:
      return <span className="trf-status-badge trf-status-badge--cancelled">Đã hủy</span>;
  }
};

/**
 * Scrollable fixed-header table and pagination footer for TransferListPage.
 */
export const TransferListTable: React.FC<TransferListTableProps> = ({
  transfers,
  isLoading,
  isStoreOwner,
  userBranchId,
  pageIndex,
  pageSize,
  totalItems,
  onSelectTransfer,
  onNavigateReceive,
  onPageChange,
  onPageSizeChange,
}) => {
  const headerRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [hasScrollY, setHasScrollY] = useState(false);

  const handleBodyScroll = () => {
    if (headerRef.current && bodyRef.current) {
      headerRef.current.scrollLeft = bodyRef.current.scrollLeft;
    }
  };

  useEffect(() => {
    const updateScrollState = () => {
      if (bodyRef.current) {
        setHasScrollY(bodyRef.current.scrollHeight > bodyRef.current.clientHeight);
      }
    };
    updateScrollState();
    window.addEventListener('resize', updateScrollState);
    return () => window.removeEventListener('resize', updateScrollState);
  }, [transfers]);

  const tableColGroup = (
    <colgroup>
      <col style={{ width: 160 }} />
      <col style={{ width: 145 }} />
      <col style={{ width: 155 }} />
      <col style={{ width: 200 }} />
      <col style={{ width: 200 }} />
      {isStoreOwner && <col style={{ width: 145 }} />}
      <col style={{ width: 170 }} />
    </colgroup>
  );

  const tableColumnCount = isStoreOwner ? 7 : 6;

  return (
    <div className="so-list-table-card">
      <div
        ref={headerRef}
        className="so-list-table-head"
        style={{ paddingRight: hasScrollY ? 6 : 0 }}
      >
        <table className="so-list-table" style={{ minWidth: 1050, tableLayout: 'fixed' }}>
          {tableColGroup}
          <thead>
            <tr>
              <th className="so-list-th">Mã Chuyển Hàng</th>
              <th className="so-list-th">Ngày Chuyển</th>
              <th className="so-list-th">Ngày Nhận</th>
              <th className="so-list-th">Kho Gửi</th>
              <th className="so-list-th">Kho Nhận</th>
              {isStoreOwner && (
                <th className="so-list-th" style={{ textAlign: 'right' }}>
                  Giá Trị Chuyển
                </th>
              )}
              <th className="so-list-th" style={{ textAlign: 'center' }}>
                Trạng Thái
              </th>
            </tr>
          </thead>
        </table>
      </div>

      <div
        ref={bodyRef}
        className="so-list-table-body supplier-table-scroll-container"
        onScroll={handleBodyScroll}
      >
        <table className="so-list-table" style={{ minWidth: 1050, tableLayout: 'fixed' }}>
          {tableColGroup}
          <tbody>
            {transfers.map((t) => {
              const isReceiving = t.status === 'InTransit';
              const isReturned = t.status === 'Returned';

              return (
                <tr
                  key={t.id}
                  className="so-list-row"
                  onClick={() => onSelectTransfer(t)}
                  style={{ cursor: 'pointer' }}
                >
                  <td className="so-list-td">
                    <span className="so-list-code">{t.transferCode}</span>
                  </td>

                  <td className="so-list-td" style={{ fontSize: 12.5, color: '#475569' }}>
                    {t.transferDate}
                  </td>

                  <td className="so-list-td" style={{ fontSize: 12.5, color: '#475569' }}>
                    {isReturned ? (
                      <span style={{ fontStyle: 'italic', color: '#6d28d9' }}>(Hoàn trả kho nguồn)</span>
                    ) : t.receiveDate ? (
                      t.receiveDate
                    ) : isReceiving ? (
                      isStoreOwner || userBranchId === t.toBranchId ? (
                        <button
                          type="button"
                          className="so-list-action-btn so-list-action-btn--success"
                          style={{ height: 26, padding: '0 8px', fontSize: 11.5 }}
                          onClick={(e) => {
                            e.stopPropagation();
                            onNavigateReceive(t.id);
                          }}
                        >
                          <CheckCircle size={12} />
                          <span>Nhận hàng</span>
                        </button>
                      ) : (
                        <span style={{ fontStyle: 'italic', color: '#0284c7' }}>(Đang vận chuyển)</span>
                      )
                    ) : t.status === 'Pending' ? (
                      <span style={{ fontStyle: 'italic', color: '#d97706' }}>(Chờ xuất kho)</span>
                    ) : (
                      <span style={{ fontStyle: 'italic', color: '#dc2626' }}>(Đã hủy)</span>
                    )}
                  </td>

                  <td
                    className="so-list-td"
                    style={{ fontWeight: 600, color: '#1e293b', whiteSpace: 'normal', lineHeight: 1.35 }}
                    title={t.fromBranchName}
                  >
                    {t.fromBranchName}
                  </td>

                  <td
                    className="so-list-td"
                    style={{ fontWeight: 600, color: '#1e293b', whiteSpace: 'normal', lineHeight: 1.35 }}
                    title={t.toBranchName}
                  >
                    {t.toBranchName}
                  </td>

                  {isStoreOwner && (
                    <td
                      className="so-list-td"
                      style={{
                        textAlign: 'right',
                        fontWeight: 700,
                        color: isReturned ? '#94a3b8' : '#0f172a',
                        textDecoration: isReturned ? 'line-through' : 'none',
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {t.totalAmount.toLocaleString('vi-VN')} đ
                    </td>
                  )}

                  <td className="so-list-td" style={{ textAlign: 'center' }}>
                    {renderTransferStatus(t)}
                  </td>
                </tr>
              );
            })}

            {isLoading && (
              <tr>
                <td colSpan={tableColumnCount} style={{ padding: 28, textAlign: 'center' }}>
                  <Loader2
                    size={24}
                    className="animate-spin"
                    style={{ margin: '0 auto 8px', color: '#0F766E' }}
                  />
                  <div style={{ color: '#64748b', fontSize: 13, fontWeight: 500 }}>
                    Đang tải danh sách phiếu chuyển...
                  </div>
                </td>
              </tr>
            )}

            {!isLoading && transfers.length === 0 && (
              <tr>
                <td
                  colSpan={tableColumnCount}
                  style={{ padding: '40px 20px', textAlign: 'center', color: '#94a3b8' }}
                >
                  <FileText size={40} style={{ margin: '0 auto 10px auto', opacity: 0.5 }} />
                  <div style={{ fontSize: 15, fontWeight: 600, color: '#334155' }}>
                    Không tìm thấy phiếu chuyển hàng nào
                  </div>
                  <div style={{ fontSize: 13, marginTop: 4, color: '#64748b' }}>
                    Vui lòng kiểm tra lại điều kiện lọc hoặc tạo phiếu chuyển mới.
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <TablePagination
        currentPage={pageIndex}
        pageSize={pageSize}
        totalItems={totalItems}
        pageSizeOptions={[10, 15, 20, 50]}
        onPageChange={onPageChange}
        onPageSizeChange={onPageSizeChange}
        itemLabel="phiếu chuyển"
      />
    </div>
  );
};
