import { useState, type FC } from 'react';
import { TablePagination } from '../../../components/common';
import type { FinanceAccountItem, FinanceAccountType } from '../api/financeAccountsApi';
import type { BranchItemResponse } from '../../../pages/store/api/branchManagementApi';
import { AccountRow } from './AccountRow';

/** Nhóm két sắt (Safe) và két quầy (Till) theo từng chi nhánh (hoặc quỹ dùng chung). */
export interface DrawerGroupByBranch {
  branch: Pick<BranchItemResponse, 'id' | 'name'>;
  items: FinanceAccountItem[];
  safes: FinanceAccountItem[];
  tills: FinanceAccountItem[];
  activeSafes: FinanceAccountItem[];
  activeTills: FinanceAccountItem[];
  isSharedGroup?: boolean;
}

interface AccountsAndDrawersTabProps {
  mode: 'accounts' | 'drawers';
  activeBranchLabel: string;
  onlyActiveFilter: boolean;
  displayBanks: FinanceAccountItem[];
  groupedDrawers: DrawerGroupByBranch[];
  onChangeOnlyActive: (checked: boolean) => void;
  onOpenCreate: (type: FinanceAccountType, branchId?: string) => void;
  onOpenEdit: (item: FinanceAccountItem) => void;
  onRequestDelete: (item: FinanceAccountItem) => void;
  onToggleStatus: (item: FinanceAccountItem) => void;
  onSetDefaultVietQr?: (item: FinanceAccountItem) => void;
  ensuringBranchId?: string | null;
  onEnsureBranchFunds?: (branchId: string, branchName: string) => void;
  onNavigateCashbook: (branchId?: string | null) => void;
}

/** Kiểm tra tài khoản/két có được mở hộp thoại sửa (sửa đầy đủ hoặc đổi tên nhận diện) hay không. */
const canOpenEditModal = (item: FinanceAccountItem): boolean =>
  (item.canEditIdentity ?? !item.hasTransactions) || item.canRename !== false;

/**
 * Tab hiển thị danh sách Tài khoản ngân hàng (VietQR động) hoặc Két quỹ theo chi nhánh dạng bảng gọn gàng.
 */
export const AccountsAndDrawersTab: FC<AccountsAndDrawersTabProps> = ({
  mode,
  activeBranchLabel,
  onlyActiveFilter,
  displayBanks,
  groupedDrawers,
  onChangeOnlyActive,
  onOpenCreate,
  onOpenEdit,
  onRequestDelete,
  onToggleStatus,
  onSetDefaultVietQr,
  ensuringBranchId,
  onEnsureBranchFunds,
  onNavigateCashbook,
}) => {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const isAccountsMode = mode === 'accounts';
  const drawerCount = groupedDrawers.reduce((sum, g) => sum + g.items.length, 0);
  const visibleCount = isAccountsMode ? displayBanks.length : groupedDrawers.length;

  const totalItems = isAccountsMode ? displayBanks.length : groupedDrawers.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedBanks = displayBanks.slice((safePage - 1) * pageSize, safePage * pageSize);
  const paginatedDrawers = groupedDrawers.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <section className="fa-card">
      <header className="fa-card-toolbar">
        <div>
          <h2>
            {isAccountsMode
              ? `Tài khoản ngân hàng (${displayBanks.length})`
              : `Két quỹ theo chi nhánh (${drawerCount})`}
          </h2>
          <p>
            {isAccountsMode
              ? 'Mọi tài khoản chi nhánh và tài khoản toàn cửa hàng đang hoạt động đều dùng được khi chọn chuyển khoản hoặc thanh toán kết hợp tại POS.'
              : 'Mỗi chi nhánh duy trì 1 két sắt và tối thiểu 1 két quầy đang hoạt động (có thể tạo nhiều két quầy để nhiều nhân viên mở ca song song).'}
          </p>
        </div>

        <div className="fa-toolbar-controls">
          <span className="fa-branch-label">{activeBranchLabel}</span>
          <label className="fa-inline-filter-check">
            <input
              type="checkbox"
              checked={onlyActiveFilter}
              onChange={(e) => onChangeOnlyActive(e.target.checked)}
            />
            <span>Chỉ hiện đang hoạt động</span>
          </label>
        </div>
      </header>

      {visibleCount === 0 ? (
        <div className="fa-empty">
          <span>
            {onlyActiveFilter
              ? 'Không có mục nào đang hoạt động. Bỏ lọc để xem cả các mục tạm ngưng.'
              : `Chưa có ${isAccountsMode ? 'tài khoản ngân hàng' : 'két quỹ'} nào.`}
          </span>
          {!onlyActiveFilter && (
            <button
              type="button"
              className="fa-link-btn"
              onClick={() => onOpenCreate(isAccountsMode ? 'Bank' : 'Till')}
            >
              + Thêm {isAccountsMode ? 'tài khoản đầu tiên' : 'két quỹ đầu tiên'}
            </button>
          )}
        </div>
      ) : isAccountsMode ? (
        <div className="fa-table-wrap">
          <table className="fa-data-table">
            <thead>
              <tr>
                <th>Tài khoản</th>
                <th style={{ width: '24%' }}>Chi nhánh</th>
                <th style={{ width: 152 }}>Trạng thái</th>
                <th style={{ width: 135 }} className="fa-th-right">
                  Số dư
                </th>
                <th style={{ width: 96 }} className="fa-th-right">
                  Thao tác
                </th>
              </tr>
            </thead>
            <tbody>
              {paginatedBanks.map((item) => (
                <AccountRow
                  key={item.id}
                  item={item}
                  onEdit={canOpenEditModal(item) ? () => onOpenEdit(item) : undefined}
                  onDelete={item.canDelete ? () => onRequestDelete(item) : undefined}
                  onToggle={() => onToggleStatus(item)}
                  onSetDefaultVietQr={onSetDefaultVietQr ? () => onSetDefaultVietQr(item) : undefined}
                />
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="fa-drawers-wrap">
          {paginatedDrawers.map(({ branch, safes, tills, activeSafes, activeTills, isSharedGroup }) => {
            const orderedDrawers = [...safes, ...tills];
            return (
              <div className="fa-branch-block" key={branch.id}>
                <div className="fa-branch-head">
                  <div className="fa-branch-head-meta">
                    <strong>{branch.name}</strong>
                    <span>
                      {isSharedGroup
                        ? `${orderedDrawers.length} quỹ dùng chung`
                        : `${activeSafes.length > 0 ? '1 két sắt' : 'Chưa có két sắt'} · ${
                            activeTills.length > 0 ? `${activeTills.length} két quầy` : 'Chưa có két quầy'
                          }`}
                    </span>
                  </div>
                  {!isSharedGroup && (
                    <div className="fa-actions">
                      {(activeSafes.length === 0 || activeTills.length === 0) && onEnsureBranchFunds && (
                        <button
                          type="button"
                          className="fa-act-btn"
                          disabled={ensuringBranchId === branch.id}
                          onClick={() => onEnsureBranchFunds(branch.id, branch.name)}
                        >
                          {ensuringBranchId === branch.id ? 'Đang khởi tạo...' : 'Khởi tạo két mặc định'}
                        </button>
                      )}
                      <button
                        type="button"
                        className="fa-act-btn fa-act-btn--teal"
                        onClick={() => onOpenCreate('Till', branch.id)}
                      >
                        + Thêm két quầy
                      </button>
                    </div>
                  )}
                </div>

                {!isSharedGroup && activeSafes.length > 1 && (
                  <div className="fa-branch-warning">
                    Chi nhánh đang có nhiều hơn 1 két sắt hoạt động. Chuyển trạng thái két cần dùng
                    sang &quot;Đang hoạt động&quot; để hệ thống tự tắt két còn lại.
                  </div>
                )}

                {orderedDrawers.length === 0 ? (
                  <div className="fa-empty">
                    <span>
                      Chi nhánh chưa có két quỹ nào. Bấm &quot;Khởi tạo két mặc định&quot; để tạo sẵn 01 Két sắt và 01 Két quầy.
                    </span>
                  </div>
                ) : (
                  <div className="fa-table-wrap">
                    <table className="fa-data-table">
                      <thead>
                        <tr>
                          <th>Két quỹ</th>
                          <th style={{ width: 152 }}>Trạng thái</th>
                          <th style={{ width: 135 }} className="fa-th-right">
                            Số dư
                          </th>
                          <th style={{ width: 185 }} className="fa-th-right">
                            Thao tác
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {orderedDrawers.map((item) => (
                          <AccountRow
                            key={item.id}
                            item={item}
                            onEdit={canOpenEditModal(item) ? () => onOpenEdit(item) : undefined}
                            onDelete={item.canDelete ? () => onRequestDelete(item) : undefined}
                            onToggle={() => onToggleStatus(item)}
                            onDeposit={
                              item.accountType === 'Safe'
                                ? () => onNavigateCashbook(item.branchId)
                                : undefined
                            }
                          />
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <footer className="fa-card-footer">
        {isAccountsMode ? (
          <span>
            Mã VietQR động điền sẵn số tiền và mã đơn hàng; thu ngân đối chiếu thực nhận rồi bấm
            xác nhận trên POS. Tài khoản đã phát sinh giao dịch chỉ được đổi tên hiển thị.
          </span>
        ) : (
          <span>
            Mỗi chi nhánh duy trì 01 Két sắt và tối thiểu 01 Két quầy đang hoạt động; két đã phát sinh
            giao dịch chỉ được đổi tên hiển thị.
          </span>
        )}
      </footer>

      <TablePagination
        currentPage={safePage}
        pageSize={pageSize}
        totalItems={totalItems}
        pageSizeOptions={[10, 20, 30, 50]}
        itemLabel={isAccountsMode ? 'tài khoản' : 'nhóm két'}
        onPageChange={setPage}
        onPageSizeChange={(size) => {
          setPageSize(size);
          setPage(1);
        }}
      />
    </section>
  );
};
