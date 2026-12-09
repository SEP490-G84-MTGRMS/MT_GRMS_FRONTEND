// src/pages/store/components/BranchManagementTab.tsx
import { useState, useEffect, useContext, type FC } from 'react';
import { QueryClientContext } from '@tanstack/react-query';
import { queryClient as sharedQueryClient } from '../../../api/queryClient';
import {
  Search,
  Building2,
  RefreshCw,
  MapPin,
  Phone,
  Eye,
} from 'lucide-react';
import {
  branchManagementApi,
  type BranchItemResponse,
  type BranchQuotaResponse,
} from '../api/branchManagementApi';
import { BranchQuotaBar } from './BranchQuotaBar';
import { BranchFormModal } from './BranchFormModal';
import { BranchUpgradeModal } from './BranchUpgradeModal';
import { BranchDetailModal } from './BranchDetailModal';
import { TablePagination } from '../../../components/common/TablePagination/TablePagination';

interface BranchManagementTabProps {
  onGoToSubscriptions: () => void;
  onBuyBranchAddon?: () => void;
  onBranchesChanged?: () => void;
  quotaRefreshKey?: number;
}

export const BranchManagementTab: FC<BranchManagementTabProps> = ({
  onGoToSubscriptions,
  onBuyBranchAddon,
  onBranchesChanged,
  quotaRefreshKey = 0,
}) => {
  const queryClient = useContext(QueryClientContext) ?? sharedQueryClient;
  const [branches, setBranches] = useState<BranchItemResponse[]>([]);
  const [totalItems, setTotalItems] = useState<number>(0);
  const [pageIndex, setPageIndex] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);
  const [quota, setQuota] = useState<BranchQuotaResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [keyword, setKeyword] = useState<string>('');

  const [activeModal, setActiveModal] = useState<'create' | 'edit' | 'upgrade' | 'detail' | null>(null);
  const [selectedBranch, setSelectedBranch] = useState<BranchItemResponse | null>(null);

  // 1. Tải hạn mức chi nhánh (Quota) - chỉ cần gọi 1 lần khi mount hoặc khi thêm/sửa chi nhánh
  const fetchQuota = async () => {
    try {
      const quotaRes = await branchManagementApi.getQuota();
      if (quotaRes.success && quotaRes.data) {
        setQuota(quotaRes.data);
      }
    } catch (err) {
      console.error('Failed to load branch quota:', err);
    }
  };

  // 2. Tải danh sách chi nhánh (có hỗ trợ tìm kiếm & phân trang)
  const fetchBranches = async (searchKw: string, page: number, size: number) => {
    setIsLoading(true);
    try {
      const branchRes = await branchManagementApi.getBranches({
        keyword: searchKw.trim() || undefined,
        pageIndex: page,
        pageSize: size,
      });

      if (branchRes.success && branchRes.data?.items) {
        setBranches(branchRes.data.items);
        setTotalItems(branchRes.data.totalItems ?? branchRes.data.items.length);
      }
    } catch (err) {
      console.error('Failed to load branches:', err);
    } finally {
      setIsLoading(false);
    }
  };

  // Tải quota ban đầu khi vào màn hình hoặc khi vừa mua thêm chi nhánh
  useEffect(() => {
    fetchQuota();
  }, [quotaRefreshKey]);

  // Tải danh sách chi nhánh với Debounce 350ms khi gõ tìm kiếm hoặc đổi trang
  useEffect(() => {
    const timer = setTimeout(() => {
      fetchBranches(keyword, pageIndex, pageSize);
    }, 350);

    return () => clearTimeout(timer);
  }, [keyword, pageIndex, pageSize]);

  const loadData = async () => {
    await Promise.all([fetchQuota(), fetchBranches(keyword, pageIndex, pageSize)]);
    void queryClient.invalidateQueries({ queryKey: ['tax'] });
    onBranchesChanged?.();
  };

  const hasOnlyBranch = quota?.usedBranches === 1;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
      {/* 1. Quota Bar */}
      <BranchQuotaBar
        quota={quota}
        isLoading={isLoading}
        onOpenCreateModal={() => {
          setSelectedBranch(null);
          setActiveModal('create');
        }}
        onOpenUpgradeModal={() => setActiveModal('upgrade')}
        onGoToSubscriptions={onGoToSubscriptions}
        onBuyBranchAddon={onBuyBranchAddon}
      />

      {/* 2. Filter Bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 14,
          marginBottom: 14,
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flex: 1, minWidth: 280 }}>
          {/* Search */}
          <div style={{ position: 'relative', flex: 1, maxWidth: 360 }}>
            <Search
              size={16}
              color="#94A3B8"
              style={{ position: 'absolute', left: 12, top: 10 }}
            />
            <input
              type="text"
              value={keyword}
              onChange={(e) => {
                setKeyword(e.target.value);
                setPageIndex(1);
              }}
              placeholder="Tìm kiếm theo mã, tên, địa chỉ..."
              style={{
                width: '100%',
                padding: '8px 12px 8px 36px',
                borderRadius: 8,
                border: '1px solid #CBD5E1',
                fontSize: 13,
                backgroundColor: '#FFFFFF',
                outline: 'none',
                boxSizing: 'border-box',
              }}
            />
          </div>
        </div>

        <button
          type="button"
          onClick={loadData}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '7px 14px',
            borderRadius: 8,
            border: '1px solid #CBD5E1',
            background: '#FFFFFF',
            color: '#475569',
            fontSize: 12.5,
            fontWeight: 600,
            cursor: 'pointer',
          }}
          title="Tải lại danh sách"
        >
          <RefreshCw size={14} />
          <span>Làm mới</span>
        </button>
      </div>

      {/* 3. Bảng danh sách chi nhánh chuẩn thống nhất toàn dự án */}
      <div className="so-list-table-card">
        <div className="so-list-table-body supplier-table-scroll-container">
          <table className="so-list-table" style={{ minWidth: 880 }}>
            <thead>
              <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #cbd5e1' }}>
                <th className="so-list-th" style={{ width: 52, textAlign: 'center', position: 'sticky', top: 0, zIndex: 10 }}>#</th>
                <th className="so-list-th" style={{ width: 140, position: 'sticky', top: 0, zIndex: 10 }}>Mã chi nhánh</th>
                <th className="so-list-th" style={{ position: 'sticky', top: 0, zIndex: 10 }}>Tên chi nhánh</th>
                <th className="so-list-th" style={{ position: 'sticky', top: 0, zIndex: 10 }}>Địa chỉ</th>
                <th className="so-list-th" style={{ width: 150, position: 'sticky', top: 0, zIndex: 10 }}>Hotline</th>
                <th className="so-list-th" style={{ width: 96, textAlign: 'center', position: 'sticky', top: 0, zIndex: 10 }}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={6} style={{ padding: '40px 20px', textAlign: 'center', color: '#94A3B8' }}>
                    Đang tải danh sách chi nhánh...
                  </td>
                </tr>
              ) : branches.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ padding: '48px 20px', textAlign: 'center', color: '#64748B' }}>
                    <Building2 size={36} color="#CBD5E1" style={{ margin: '0 auto 12px auto' }} />
                    <div style={{ fontWeight: 600, fontSize: 15, color: '#334155' }}>Chưa có chi nhánh nào</div>
                    <div style={{ fontSize: 13, color: '#94A3B8', marginTop: 4 }}>
                      Hãy bấm nút "Thêm chi nhánh mới" để mở rộng chuỗi cửa hàng của bạn.
                    </div>
                  </td>
                </tr>
              ) : (
                branches.map((b, index) => {
                  const rowNum = (pageIndex - 1) * pageSize + index + 1;
                  return (
                    <tr
                      key={b.id}
                      className="so-list-row"
                      onClick={() => {
                        setSelectedBranch(b);
                        setActiveModal('detail');
                      }}
                      style={{ cursor: 'pointer' }}
                      title="Bấm vào hàng để xem chi tiết thông số chi nhánh"
                    >
                      <td className="so-list-td" style={{ textAlign: 'center', color: '#64748b', fontWeight: 600, fontFamily: 'var(--font-mono)' }}>
                        {rowNum}
                      </td>

                      {/* Mã */}
                      <td className="so-list-td">
                        <span
                          style={{
                            fontFamily: 'var(--font-mono)',
                            fontWeight: 700,
                            fontSize: 12.5,
                            color: '#0F766E',
                          }}
                        >
                          {b.code}
                        </span>
                      </td>

                      {/* Tên chi nhánh */}
                      <td className="so-list-td" style={{ whiteSpace: 'normal' }}>
                        <div
                          style={{
                            fontWeight: 700,
                            color: '#0F172A',
                            fontSize: 13,
                            display: 'flex',
                            alignItems: 'center',
                            flexWrap: 'wrap',
                            gap: 6,
                          }}
                        >
                          <span>{b.name}</span>
                          {b.isHeadquarter && (
                            <span
                              style={{
                                fontSize: 11,
                                fontWeight: 600,
                                color: '#B45309',
                                backgroundColor: '#FEF3C7',
                                border: '1px solid #FDE68A',
                                padding: '1px 7px',
                                borderRadius: 6,
                              }}
                            >
                              Trụ sở chính
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Địa chỉ */}
                      <td className="so-list-td" style={{ whiteSpace: 'normal', color: '#475569' }}>
                        {b.address ? (
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12.5 }}>
                            <MapPin size={12.5} color="#94A3B8" style={{ flexShrink: 0 }} />
                            <span>{b.address}</span>
                          </div>
                        ) : (
                          <span style={{ color: '#94A3B8', fontStyle: 'italic' }}>Chưa cập nhật địa chỉ</span>
                        )}
                      </td>

                      {/* Hotline */}
                      <td className="so-list-td" style={{ color: '#334155', fontFamily: 'var(--font-mono)' }}>
                        {b.phone ? (
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            <Phone size={12.5} color="#94A3B8" />
                            <span>{b.phone}</span>
                          </div>
                        ) : (
                          <span style={{ color: '#94A3B8', fontStyle: 'italic' }}>—</span>
                        )}
                      </td>

                      {/* Thao tác */}
                      <td className="so-list-td so-list-td--actions" style={{ textAlign: 'center' }}>
                        <div
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                          onClick={(e) => e.stopPropagation()}
                        >
                          {/* Xem & sửa chi tiết */}
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedBranch(b);
                              setActiveModal('detail');
                            }}
                            style={{
                              width: 28,
                              height: 28,
                              borderRadius: 6,
                              border: '1px solid #cbd5e1',
                              background: '#ffffff',
                              color: '#475569',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              cursor: 'pointer',
                            }}
                            title="Xem chi tiết các thông số chi nhánh"
                          >
                            <Eye size={14} />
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
          currentPage={pageIndex}
          pageSize={pageSize}
          totalItems={totalItems}
          pageSizeOptions={[10, 15, 20, 50]}
          onPageChange={(page) => setPageIndex(page)}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setPageIndex(1);
          }}
          itemLabel="chi nhánh"
          isLoading={isLoading}
        />
      </div>

      {/* Modals */}
      {(activeModal === 'create' || activeModal === 'edit') && (
        <BranchFormModal
          branch={selectedBranch}
          quota={quota}
          existingBranches={branches}
          onUpgrade={() => setActiveModal('upgrade')}
          onClose={() => {
            setActiveModal(null);
            setSelectedBranch(null);
          }}
          onSuccess={() => {
            setActiveModal(null);
            setSelectedBranch(null);
            loadData();
          }}
        />
      )}

      {activeModal === 'upgrade' && (
        <BranchUpgradeModal
          quota={quota}
          onClose={() => setActiveModal(null)}
          onGoToUpgrade={() => {
            setActiveModal(null);
            onGoToSubscriptions();
          }}
        />
      )}

      {/* Modal Chi tiết & Chỉnh sửa trực tiếp chi nhánh */}
      {activeModal === 'detail' && selectedBranch && (
        <BranchDetailModal
          branch={selectedBranch}
          isOnlyBranch={hasOnlyBranch}
          onClose={() => {
            setActiveModal(null);
            setSelectedBranch(null);
          }}
          onSuccess={loadData}
        />
      )}
    </div>
  );
};

