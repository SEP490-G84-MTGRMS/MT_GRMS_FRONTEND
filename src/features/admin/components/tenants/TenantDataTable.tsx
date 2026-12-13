import type { FC } from 'react';
import type { Tenant } from '../../types/admin.types';
import { TablePagination } from '../../../../components/common';
import { CalendarPlus, Eye, LockKeyhole, UnlockKeyhole } from 'lucide-react';

interface TenantDataTableProps {
  tenants: Tenant[];
  currentPage: number;
  pageSize: number;
  totalItems: number;
  unlockingTenantId?: string | null;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
  onDetail: (tenant: Tenant) => void;
  onLock: (tenant: Tenant) => void;
  onUnlock: (tenant: Tenant) => void;
  onExtendGrace: (tenant: Tenant) => void;
}

function getStatusText(status: Tenant['status']): string {
  if (status === 'active') return 'Hoạt động';
  if (status === 'expiring') return 'Sắp hết hạn';
  if (status === 'grace') return 'Ân hạn';
  if (status === 'locked') return 'Bị khóa';
  return 'Chờ kích hoạt';
}

function getPlanLabel(tenant: Tenant): string {
  if (tenant.planName) return tenant.planName;
  if (tenant.plan === 'enterprise') return 'Gói Pro';
  if (tenant.plan === 'advanced') return 'Gói Pro';
  return 'Chưa kích hoạt';
}

export const TenantDataTable: FC<TenantDataTableProps> = ({
  tenants,
  currentPage,
  pageSize,
  totalItems,
  unlockingTenantId = null,
  onPageChange,
  onPageSizeChange,
  onDetail,
  onLock,
  onUnlock,
  onExtendGrace,
}) => {
  return (
    <div className="plans-table-card">
      <div className="plans-table-scroll">
        <table className="plans-table admin-tenant-table">
          <thead>
            <tr>
              <th>Cửa hàng</th>
              <th>Chủ sở hữu</th>
              <th>Gói dịch vụ</th>
              <th>Hạn hợp đồng</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {tenants.length === 0 ? (
              <tr>
                <td colSpan={6} className="admin-tenant-empty">
                  Không tìm thấy khách hàng thuê nào phù hợp.
                </td>
              </tr>
            ) : (
              tenants.map((t) => {
                const isPaidPlan = t.plan === 'advanced' || t.plan === 'enterprise';
                const contactText = t.ownerPhone || t.ownerEmail || '—';
                const isUrgentExpiry = t.status === 'grace' || t.status === 'expiring';

                return (
                  <tr
                    key={t.id}
                    className="so-list-row"
                    onClick={() => onDetail(t)}
                    style={{ cursor: 'pointer' }}
                  >
                    <td className="tenant-cell">
                      <div className="admin-tenant-cell-copy">
                        <button
                          type="button"
                          className="plans-name-link"
                          onClick={(event) => {
                            event.stopPropagation();
                            onDetail(t);
                          }}
                        >
                          {t.name}
                        </button>
                        <span className={t.status === 'locked' ? 'is-locked' : ''}>
                          {t.subdomain}
                        </span>
                      </div>
                    </td>

                    <td className="tenant-cell">
                      <div className="admin-tenant-cell-copy">
                        <strong>{t.ownerName}</strong>
                        <span>{contactText}</span>
                      </div>
                    </td>

                    <td className="tenant-cell">
                      <span
                        style={{
                          display: 'inline-block',
                          fontSize: 12,
                          fontWeight: 600,
                          color: isPaidPlan ? '#0f766e' : '#475569',
                          backgroundColor: isPaidPlan ? '#f0fdfa' : '#f8fafc',
                          border: isPaidPlan ? '1px solid #ccfbf1' : '1px solid #e2e8f0',
                          padding: '2px 8px',
                          borderRadius: 6,
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {getPlanLabel(t)}
                      </span>
                    </td>

                    <td className="tenant-cell">
                      <span className={`admin-tenant-expiry ${isUrgentExpiry ? 'is-urgent' : ''}`}>
                        {t.expiryDate || '—'}
                      </span>
                    </td>

                    <td className="tenant-cell tenant-cell--status">
                      <span className={`plans-status ${t.status === 'active' ? 'is-active' : ''}`}>
                        {getStatusText(t.status)}
                      </span>
                    </td>

                    <td
                      className="tenant-cell tenant-cell--actions"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="plans-row-actions">
                        {t.status === 'locked' ? (
                          <button
                            type="button"
                            className="admin-tenant-icon-btn"
                            onClick={() => onUnlock(t)}
                            disabled={unlockingTenantId === t.id}
                            title="Mở khóa cửa hàng"
                            aria-label={`Mở khóa ${t.name}`}
                          >
                            <UnlockKeyhole size={15} />
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              className="admin-tenant-icon-btn"
                              onClick={() => onExtendGrace(t)}
                              title="Cấp gói / Gia hạn"
                              aria-label={`Cấp gói hoặc gia hạn cho ${t.name}`}
                            >
                              <CalendarPlus size={15} />
                            </button>
                            <button
                              type="button"
                              className="admin-tenant-icon-btn admin-tenant-icon-btn-danger"
                              onClick={() => onLock(t)}
                              title="Khóa cửa hàng"
                              aria-label={`Khóa ${t.name}`}
                            >
                              <LockKeyhole size={15} />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          className="admin-tenant-icon-btn admin-tenant-icon-btn-primary"
                          onClick={() => onDetail(t)}
                          title="Xem chi tiết"
                          aria-label={`Xem chi tiết ${t.name}`}
                        >
                          <Eye size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <TablePagination
        currentPage={currentPage}
        pageSize={pageSize}
        totalItems={totalItems}
        pageSizeOptions={[10, 15, 20, 50]}
        itemLabel="khách hàng"
        onPageChange={onPageChange}
        onPageSizeChange={onPageSizeChange}
      />
    </div>
  );
};
