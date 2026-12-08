import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, FC } from 'react';
import { Eye, History } from 'lucide-react';
import { TablePagination } from '../../../components/common';
import type { ActivityLogItem } from '../types/activityLog.types';

interface ActivityLogTableProps {
  items: ActivityLogItem[];
  total: number;
  page: number;
  pageSize: number;
  isLoading: boolean;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
  onSelect: (item: ActivityLogItem) => void;
}

const thStyle: CSSProperties = {
  backgroundColor: '#f8fafc',
  padding: '10px 10px',
  fontSize: 12,
  fontWeight: 700,
  color: '#334155',
  textTransform: 'uppercase',
  letterSpacing: '0.02em',
  whiteSpace: 'nowrap',
  borderBottom: '1px solid #cbd5e1',
  boxSizing: 'border-box',
};

const tdStyle: CSSProperties = {
  padding: '9px 10px',
  fontSize: 12.5,
  color: '#1e293b',
  borderBottom: '1px solid #f1f5f9',
  verticalAlign: 'middle',
  boxSizing: 'border-box',
  lineHeight: 1.4,
};

const tableStyle: CSSProperties = {
  width: '100%',
  minWidth: 0,
  tableLayout: 'fixed',
  borderCollapse: 'separate',
  borderSpacing: 0,
  textAlign: 'left',
};

const colGroup = (
  <colgroup>
    <col style={{ width: '13.5%' }} />
    <col style={{ width: '15%' }} />
    <col style={{ width: '13.5%' }} />
    <col style={{ width: '14%' }} />
    <col style={{ width: '27%' }} />
    <col style={{ width: '11.5%' }} />
    <col style={{ width: '5.5%' }} />
  </colgroup>
);

export const ActivityLogTable: FC<ActivityLogTableProps> = ({
  items,
  total,
  page,
  pageSize,
  isLoading,
  onPageChange,
  onPageSizeChange,
  onSelect,
}) => {
  const headerRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [hasScrollY, setHasScrollY] = useState(false);

  useEffect(() => {
    const updateScroll = () => {
      if (bodyRef.current) {
        setHasScrollY(bodyRef.current.scrollHeight > bodyRef.current.clientHeight);
      }
    };
    updateScroll();
    let observer: ResizeObserver | null = null;
    if (bodyRef.current && typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(updateScroll);
      observer.observe(bodyRef.current);
    }
    window.addEventListener('resize', updateScroll);
    return () => {
      window.removeEventListener('resize', updateScroll);
      observer?.disconnect();
    };
  }, [items, pageSize]);

  const handleBodyScroll = () => {
    if (headerRef.current && bodyRef.current) {
      headerRef.current.scrollLeft = bodyRef.current.scrollLeft;
    }
  };

  return (
    <div className="so-list-table-card so-list-table-card--fit">
      <div
        ref={headerRef}
        className="so-list-table-head"
        style={{ paddingRight: hasScrollY ? 6 : 0 }}
      >
        <table className="so-list-table" style={tableStyle}>
          {colGroup}
          <thead>
            <tr>
              <th style={thStyle}>Thời gian</th>
              <th style={thStyle}>Nhân viên</th>
              <th style={thStyle}>Chức năng</th>
              <th style={thStyle}>Thao tác</th>
              <th style={thStyle}>Nội dung</th>
              <th style={thStyle}>Chi nhánh</th>
              <th style={{ ...thStyle, textAlign: 'center' }}>Xem</th>
            </tr>
          </thead>
        </table>
      </div>

      <div
        ref={bodyRef}
        className="so-list-table-body supplier-table-scroll-container"
        onScroll={handleBodyScroll}
        style={items.length === 0 ? { display: 'flex', flexDirection: 'column' } : undefined}
      >
        {items.length === 0 ? (
          <div
            style={{
              flex: 1,
              minHeight: 260,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 10,
              color: '#64748b',
              padding: '32px 16px',
              textAlign: 'center',
            }}
          >
            <History size={40} color="#cbd5e1" />
            <span style={{ fontWeight: 600, color: '#475569', fontSize: 14 }}>
              {isLoading ? 'Đang tải lịch sử thao tác...' : 'Chưa có lịch sử thao tác nào khớp bộ lọc'}
            </span>
          </div>
        ) : (
          <table className="so-list-table" style={tableStyle}>
            {colGroup}
            <tbody>
              {items.map((item) => (
                <tr key={item.id} className="so-list-row">
                  <td
                    style={{
                      ...tdStyle,
                      color: '#475569',
                      fontFamily: "'JetBrains Mono', Consolas, monospace",
                      fontSize: 11.5,
                      whiteSpace: 'nowrap',
                    }}
                    title={new Date(item.timestamp).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}
                  >
                    {new Date(item.timestamp).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}
                  </td>
                  <td style={tdStyle} title={`${item.actorName} (${item.actorRoleLabel})`}>
                    <div style={{ fontWeight: 600, color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {item.actorName}
                    </div>
                    <div style={{ fontSize: 11, color: '#64748b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {item.actorRoleLabel}
                    </div>
                  </td>
                  <td style={tdStyle} title={item.moduleLabel}>
                    <span
                      style={{
                        display: 'inline-block',
                        padding: '2px 8px',
                        borderRadius: 6,
                        backgroundColor: '#f1f5f9',
                        color: '#334155',
                        fontSize: 11.5,
                        fontWeight: 600,
                        whiteSpace: 'nowrap',
                        maxWidth: '100%',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {item.moduleLabel}
                    </span>
                  </td>
                  <td style={tdStyle} title={item.actionTitle}>
                    <span
                      style={{
                        display: 'inline-block',
                        padding: '2px 8px',
                        borderRadius: 6,
                        backgroundColor: '#f0fdfa',
                        border: '1px solid #ccfbf1',
                        color: '#0f766e',
                        fontSize: 11.5,
                        fontWeight: 600,
                        whiteSpace: 'nowrap',
                        maxWidth: '100%',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {item.actionTitle}
                    </span>
                  </td>
                  <td
                    style={{
                      ...tdStyle,
                      whiteSpace: 'normal',
                      overflowWrap: 'anywhere',
                      color: '#334155',
                    }}
                    title={item.description}
                  >
                    {item.description}
                  </td>
                  <td
                    style={{
                      ...tdStyle,
                      color: '#475569',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                    title={item.branchName}
                  >
                    {item.branchName}
                  </td>
                  <td style={{ ...tdStyle, textAlign: 'center', overflow: 'visible' }}>
                    <div className="so-list-actions" style={{ justifyContent: 'center' }}>
                      <button
                        type="button"
                        className="so-list-action-btn so-list-action-btn--icon"
                        onClick={() => onSelect(item)}
                        title="Xem chi tiết thao tác"
                        aria-label={`Xem chi tiết ${item.id}`}
                      >
                        <Eye size={13} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <TablePagination
        currentPage={page}
        pageSize={pageSize}
        totalItems={total}
        pageSizeOptions={[20, 30, 50, 100]}
        onPageChange={onPageChange}
        onPageSizeChange={onPageSizeChange}
        itemLabel="thao tác"
        isLoading={isLoading}
      />
    </div>
  );
};
