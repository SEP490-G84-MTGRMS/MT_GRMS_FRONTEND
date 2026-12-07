import type { FC } from 'react';
import {
  ArrowUpRight,
  Banknote,
  Building2,
  Loader2,
  Pencil,
  ShieldCheck,
  Sparkles,
  Trash2,
  WalletCards,
} from 'lucide-react';
import type { FinanceAccountItem } from '../api/financeAccountsApi';
import type { BranchItemResponse } from '../../../pages/store/api/branchManagementApi';
import {
  formatAccountMoney,
  resolveCashFundDescription,
} from '../utils/financeAccountHelpers';

export interface BranchDrawerGroup {
  branch: BranchItemResponse;
  activeSafe: FinanceAccountItem | null;
  activeTill: FinanceAccountItem | null;
  archivedFunds: FinanceAccountItem[];
}

interface BranchDrawersTabProps {
  activeBranchLabel: string;
  groups: BranchDrawerGroup[];
  busyAccountId: string | null;
  ensuringBranchId: string | null;
  onEnsureBranchFunds: (branchId: string) => void;
  onOpenRename: (item: FinanceAccountItem) => void;
  onRequestDelete: (item: FinanceAccountItem) => void;
  onNavigateCashbook: (branchId: string) => void;
}

/**
 * Tab quản lý Két vật lý theo chi nhánh (chuẩn 1-1: đúng 01 Két sắt + 01 Két quầy đang hoạt động).
 * Không cho tạo thêm két thừa hay tạm ngưng két chính để triệt tiêu bẫy tiền chết và đẻ két rác.
 */
export const BranchDrawersTab: FC<BranchDrawersTabProps> = ({
  activeBranchLabel,
  groups,
  busyAccountId,
  ensuringBranchId,
  onEnsureBranchFunds,
  onOpenRename,
  onRequestDelete,
  onNavigateCashbook,
}) => {
  const totalActiveCount = groups.reduce(
    (sum, g) => sum + Number(Boolean(g.activeSafe)) + Number(Boolean(g.activeTill)),
    0
  );

  return (
    <div className="fa-layout">
      <section className="fa-card">
        <header className="fa-card-header">
          <div>
            <h2>Két quỹ theo chi nhánh ({totalActiveCount})</h2>
            <p>
              Mỗi chi nhánh duy trì cố định 01 Két sắt chủ cửa hàng và 01 Két quầy POS (tự khởi
              tạo cùng chi nhánh).
            </p>
          </div>
        </header>

        <div className="fa-inline-filter">
          <span className="fa-active-branch-pill">
            <Building2 size={13} />
            <span>{activeBranchLabel}</span>
          </span>
          <span className="fa-inline-hint">
            Đổi tên két bất cứ lúc nào · Nạp/rút và chuyển quỹ thực hiện tại Sổ quỹ
          </span>
        </div>

        {groups.length === 0 ? (
          <div className="fa-empty">
            <WalletCards size={26} />
            <b>Chưa có chi nhánh nào</b>
            <span>Hãy tạo chi nhánh để hệ thống tự khởi tạo Két sắt và Két quầy mặc định.</span>
          </div>
        ) : (
          <div className="fa-list fa-list--scrollable">
            {groups.map(({ branch, activeSafe, activeTill, archivedFunds }) => {
              const missingFund = !activeSafe || !activeTill;
              const isEnsuring = ensuringBranchId === branch.id;
              const activeItems = [activeSafe, activeTill].filter(
                (item): item is FinanceAccountItem => item !== null
              );

              return (
                <div className="fa-branch" key={branch.id}>
                  <div className="fa-branch-header">
                    <div className="fa-branch-title">
                      <Building2 size={14} />
                      <span>{branch.name}</span>
                      <span className="fa-branch-summary">
                        {activeSafe ? '01 Két sắt' : 'Thiếu Két sắt'} ·{' '}
                        {activeTill ? '01 Két quầy' : 'Thiếu Két quầy'}
                      </span>
                    </div>

                    <div className="fa-branch-actions">
                      {missingFund && (
                        <button
                          type="button"
                          className="fa-btn-primary fa-btn-sm"
                          disabled={isEnsuring}
                          onClick={() => onEnsureBranchFunds(branch.id)}
                        >
                          {isEnsuring ? (
                            <Loader2 size={13} className="fa-spin" />
                          ) : (
                            <Sparkles size={13} />
                          )}
                          <span>Khởi tạo két mặc định</span>
                        </button>
                      )}
                      <button
                        type="button"
                        className="fa-btn-secondary fa-btn-sm"
                        onClick={() => onNavigateCashbook(branch.id)}
                      >
                        <span>Mở Sổ quỹ</span>
                        <ArrowUpRight size={13} />
                      </button>
                    </div>
                  </div>

                  {activeItems.map((item) => {
                    const isSafe = item.accountType === 'Safe';
                    const isBusy = busyAccountId === item.id;

                    return (
                      <article key={item.id} className="fa-row fa-row--drawer">
                        <div className={`fa-icon ${isSafe ? 'safe' : 'till'}`}>
                          {isSafe ? <ShieldCheck /> : <Banknote />}
                        </div>

                        <div className="fa-row-main">
                          <div className="fa-row-title">
                            <b>{item.accountName}</b>
                            <span className={`fa-fund-tag ${isSafe ? 'safe' : 'till'}`}>
                              {isSafe ? 'Két sắt' : 'Két quầy POS'}
                            </span>
                            <span className="fa-status-pill-active">Đang hoạt động</span>
                          </div>
                          <div className="fa-account-subtext">
                            {resolveCashFundDescription(item.accountType)}
                          </div>
                        </div>

                        <div className="fa-row-col fa-row-col--balance">
                          <span className="fa-row-col-label">Số dư hiện tại</span>
                          <strong className="fa-row-col-amount">
                            {formatAccountMoney.format(item.currentBalance)}
                          </strong>
                        </div>

                        <div className="fa-row-actions">
                          <button
                            type="button"
                            className="fa-btn-secondary fa-btn-sm"
                            disabled={isBusy}
                            onClick={() => onOpenRename(item)}
                          >
                            <Pencil size={13} />
                            <span>Đổi tên</span>
                          </button>
                        </div>
                      </article>
                    );
                  })}

                  {archivedFunds.length > 0 && (
                    <details className="fa-archived-group">
                      <summary>Két lưu trữ cũ ({archivedFunds.length})</summary>
                      <div className="fa-archived-list">
                        {archivedFunds.map((archived) => (
                          <div key={archived.id} className="fa-archived-row">
                            <div>
                              <b>{archived.accountName}</b>
                              <span className="fa-status-pill-inactive">Đã tạm ngưng</span>
                            </div>
                            <div className="fa-archived-right">
                              <span>{formatAccountMoney.format(archived.currentBalance)}</span>
                              {archived.canDelete && (
                                <button
                                  type="button"
                                  className="fa-icon-btn danger"
                                  disabled={busyAccountId === archived.id}
                                  onClick={() => onRequestDelete(archived)}
                                  title="Xóa két lưu trữ cũ chưa phát sinh giao dịch"
                                  aria-label="Xóa két lưu trữ"
                                >
                                  <Trash2 size={13} />
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </details>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <aside className="fa-card fa-guide">
        <h2>Quy tắc két quỹ</h2>
        <ol>
          <li>
            <b>Cố định 01 Két sắt + 01 Két quầy</b>
            <span>Hệ thống tự khởi tạo đủ 2 két khi tạo chi nhánh mới.</span>
          </li>
          <li>
            <b>Không tạm ngưng két chính</b>
            <span>
              Đảm bảo POS mở/chốt ca, Dashboard và Sổ quỹ không bị đứt gãy hay mắc kẹt số dư.
            </span>
          </li>
          <li>
            <b>Chuyển quỹ &amp; nạp vốn</b>
            <span>
              Mọi thao tác nạp vốn, rút tiền hay chuyển tiền giữa Két sắt ↔ Két quầy ↔ Ngân hàng
              thực hiện tập trung tại Sổ quỹ.
            </span>
          </li>
        </ol>
      </aside>
    </div>
  );
};
