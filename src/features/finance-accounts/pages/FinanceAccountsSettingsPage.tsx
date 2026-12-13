import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Loader2, Plus } from 'lucide-react';
import {
  branchManagementApi,
  type BranchItemResponse,
} from '../../../pages/store/api/branchManagementApi';
import {
  financeAccountsApi,
  type FinanceAccountItem,
  type FinanceAccountType,
  type SaveFinanceAccountPayload,
} from '../api/financeAccountsApi';
import { AccountsAndDrawersTab, type DrawerGroupByBranch } from '../components/AccountsAndDrawersTab';
import { FinanceAccountModal } from '../components/FinanceAccountModal';
import { DeleteAccountConfirmModal } from '../components/DeleteAccountConfirmModal';
import { AppToast, type ToastState } from '../../../components/common/AppToast';
import {
  VIETQR_BANKS,
  normalizeAccountHolderName,
  normalizeBankCode,
  resolveBankDisplayName,
  sanitizeBankAccountNumber,
} from '../../../utils/vietQrHelper';
import {
  createInitialAccountForm,
  extractApiErrorMessage,
} from '../utils/financeAccountHelpers';
import { useBranchScope } from '../../../hooks/useBranchScope';
import './finance-accounts-settings.css';

type TabKey = 'accounts' | 'drawers';

const TAB_ITEMS: [TabKey, string][] = [
  ['accounts', 'Tài khoản ngân hàng'],
  ['drawers', 'Két theo chi nhánh'],
];

/**
 * Trang cấu hình Tài khoản ngân hàng (VietQR động) và Két sắt / Két quầy theo chi nhánh.
 */
export function FinanceAccountsSettingsPage() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<TabKey>('accounts');
  const { topbarBranch: activeBranch } = useBranchScope('store_owner');
  const [onlyActiveFilter, setOnlyActiveFilter] = useState(false);

  const [accounts, setAccounts] = useState<FinanceAccountItem[]>([]);
  const [branches, setBranches] = useState<BranchItemResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<FinanceAccountItem | null>(null);
  const [deletingItem, setDeletingItem] = useState<FinanceAccountItem | null>(null);
  const [manualAccountVerified, setManualAccountVerified] = useState(false);
  const [form, setForm] = useState<SaveFinanceAccountPayload>(() =>
    createInitialAccountForm('Bank', null)
  );
  const [saving, setSaving] = useState(false);
  const [ensuringBranchId, setEnsuringBranchId] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  /** Hiển thị thông báo toast và tự động ẩn sau 3.2s (4.2s với lỗi). */
  const notify = (message: string, type: ToastState['type'] = 'success') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ id: String(Date.now()), message, type });
    toastTimerRef.current = setTimeout(() => setToast(null), type === 'error' ? 4200 : 3200);
  };

  /** Tải song song danh sách tài khoản/két quỹ và danh sách chi nhánh của cửa hàng. */
  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [items, branchResponse] = await Promise.all([
        financeAccountsApi.list(),
        branchManagementApi.getBranches({ status: 'all', pageIndex: 1, pageSize: 100 }),
      ]);
      setAccounts(items);
      setBranches(branchResponse.data?.items ?? []);
    } catch (caught) {
      setError(
        extractApiErrorMessage(caught, 'Không tải được danh sách tài khoản và két quỹ.')
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const activeBranchId = activeBranch.id !== 'ALL' ? activeBranch.id : '';
  const activeBranchLabel = activeBranchId
    ? branches.find((b) => b.id === activeBranchId)?.name || 'Chi nhánh đang chọn'
    : 'Toàn hệ thống';

  const banks = useMemo(() => accounts.filter((x) => x.accountType === 'Bank'), [accounts]);
  const drawers = useMemo(() => accounts.filter((x) => x.accountType !== 'Bank'), [accounts]);

  // Lọc tài khoản ngân hàng theo chi nhánh đang xem (bao gồm TK toàn hệ thống) và ưu tiên TK đang hoạt động lên đầu
  const displayBanks = useMemo(
    () =>
      banks
        .filter((b) => !activeBranchId || !b.branchId || b.branchId === activeBranchId)
        .filter((b) => !onlyActiveFilter || b.isActive)
        .sort((a, b) => Number(b.isActive) - Number(a.isActive)),
    [banks, activeBranchId, onlyActiveFilter]
  );

  // Gom nhóm két sắt (Safe) và két quầy (Till) theo từng chi nhánh, đồng thời không bỏ sót quỹ dùng chung (branchId = null)
  const groupedDrawers = useMemo<DrawerGroupByBranch[]>(() => {
    const knownBranchIds = new Set(branches.map((b) => b.id));
    const branchGroups: DrawerGroupByBranch[] = branches
      .filter((branch) => !activeBranchId || branch.id === activeBranchId)
      .map((branch) => {
        const branchDrawers = drawers
          .filter((x) => x.branchId === branch.id)
          .filter((x) => !onlyActiveFilter || x.isActive);
        const safes = branchDrawers
          .filter((x) => x.accountType === 'Safe')
          .sort((a, b) => Number(b.isActive) - Number(a.isActive));
        const tills = branchDrawers
          .filter((x) => x.accountType === 'Till')
          .sort((a, b) => Number(b.isActive) - Number(a.isActive));

        return {
          branch,
          items: branchDrawers,
          safes,
          tills,
          activeSafes: safes.filter((x) => x.isActive),
          activeTills: tills.filter((x) => x.isActive),
        };
      })
      .filter((x) => {
        const branchStatus = (x.branch as BranchItemResponse).status;
        const isActiveBranch = !branchStatus || branchStatus.toLowerCase() === 'active';
        return x.items.length > 0 || isActiveBranch;
      });

    const sharedDrawers = drawers
      .filter((x) => !x.branchId || !knownBranchIds.has(x.branchId))
      .filter((x) => !onlyActiveFilter || x.isActive);

    if (sharedDrawers.length > 0) {
      const safes = sharedDrawers
        .filter((x) => x.accountType === 'Safe')
        .sort((a, b) => Number(b.isActive) - Number(a.isActive));
      const tills = sharedDrawers
        .filter((x) => x.accountType === 'Till')
        .sort((a, b) => Number(b.isActive) - Number(a.isActive));

      branchGroups.push({
        branch: { id: 'SHARED_DRAWERS', name: 'Quỹ dùng chung (Toàn cửa hàng)' },
        items: sharedDrawers,
        safes,
        tills,
        activeSafes: safes.filter((x) => x.isActive),
        activeTills: tills.filter((x) => x.isActive),
        isSharedGroup: true,
      });
    }

    return branchGroups;
  }, [branches, drawers, activeBranchId, onlyActiveFilter]);

  /** Mở modal thêm mới tài khoản ngân hàng hoặc két quỹ với chi nhánh đang xem làm mặc định. */
  const openCreate = (type: FinanceAccountType, branchId?: string) => {
    const defaultBranchId =
      branchId || (activeBranchId && activeBranchId !== 'ALL' ? activeBranchId : (branches[0]?.id ?? null));
    const initialForm = createInitialAccountForm(type, defaultBranchId);

    if (type === 'Till' && defaultBranchId) {
      const existingTillCount = drawers.filter(
        (d) => d.accountType === 'Till' && d.branchId === defaultBranchId
      ).length;
      initialForm.accountName = `Két quầy ${existingTillCount + 1}`;
    }

    setEditingItem(null);
    setManualAccountVerified(false);
    setForm(initialForm);
    setFormOpen(true);
  };

  /** Mở modal sửa tài khoản/két và chuẩn hóa mã ngân hàng cũ (CTG -> ICB). */
  const openEdit = (item: FinanceAccountItem) => {
    const normalizedCode = normalizeBankCode(item.bankCode ?? 'VCB');
    const matchedBank = VIETQR_BANKS.find((b) => b.code.toUpperCase() === normalizedCode);

    setEditingItem(item);
    setManualAccountVerified(true);
    setForm({
      accountName: item.accountName,
      accountType: item.accountType,
      branchId: item.accountType === 'Bank' ? (item.branchId ?? null) : (item.branchId ?? branches[0]?.id ?? null),
      bankCode: item.accountType === 'Bank' ? matchedBank?.code ?? normalizedCode : undefined,
      bankName:
        item.accountType === 'Bank'
          ? matchedBank?.shortName ?? resolveBankDisplayName(item.bankCode, item.bankName)
          : undefined,
      accountNumber: item.accountType === 'Bank' ? item.accountNumber ?? '' : undefined,
      accountHolderName: item.accountType === 'Bank' ? item.accountHolderName ?? '' : undefined,
      isDefaultForVietQr: item.isDefaultForVietQr,
      isActive: item.isActive,
    });
    setFormOpen(true);
  };

  /** Lưu form tạo mới, cập nhật hoặc đổi tên tài khoản ngân hàng / két quỹ. */
  const submitAccountForm = async (event: FormEvent) => {
    event.preventDefault();
    const cleanedAccountNumber = sanitizeBankAccountNumber(form.accountNumber ?? '');
    const cleanedHolderName = (form.accountHolderName ?? '').trim();
    const isBank = form.accountType === 'Bank';

    if (isBank && !editingItem && !manualAccountVerified) {
      notify('Vui lòng kiểm tra / quét thử mã QR xem trước và tick xác nhận đúng số tài khoản.', 'error');
      return;
    }

    setSaving(true);
    try {
      if (editingItem) {
        if (editingItem.canEditIdentity === false) {
          const renamed = await financeAccountsApi.rename(editingItem.id, form.accountName.trim());
          setFormOpen(false);
          setEditingItem(null);
          await load();
          notify(`Đã đổi tên thành "${renamed.accountName}".`);
          return;
        }

        const updatePayload: SaveFinanceAccountPayload = isBank
          ? {
              ...form,
              accountType: editingItem.accountType,
              accountNumber: cleanedAccountNumber,
              accountHolderName: normalizeAccountHolderName(cleanedHolderName).trim(),
              isDefaultForVietQr: editingItem.isDefaultForVietQr,
              isActive: editingItem.isActive,
            }
          : {
              accountName: form.accountName,
              accountType: editingItem.accountType,
              branchId: form.branchId,
              isDefaultForVietQr: false,
              isActive: editingItem.isActive,
            };

        const updated = await financeAccountsApi.update(editingItem.id, updatePayload);
        setFormOpen(false);
        setEditingItem(null);
        await load();
        notify(`Đã cập nhật "${updated.accountName}".`);
        return;
      }

      const createPayload: SaveFinanceAccountPayload = isBank
        ? {
            ...form,
            accountNumber: cleanedAccountNumber,
            accountHolderName: normalizeAccountHolderName(cleanedHolderName).trim(),
            isDefaultForVietQr: Boolean(form.branchId),
            isActive: true,
          }
        : {
            accountName: form.accountName,
            accountType: form.accountType,
            branchId: form.branchId,
            isDefaultForVietQr: false,
            isActive: form.isActive,
          };

      const created = await financeAccountsApi.create(createPayload);
      setFormOpen(false);
      await load();

      if (created.accountType === 'Till') {
        notify(`Đã thêm két quầy "${created.accountName}" cho chi nhánh.`);
        return;
      }

      if (created.accountType === 'Safe') {
        notify(`Đã thêm két sắt "${created.accountName}".`);
        return;
      }

      notify(
        created.branchId
          ? `Đã lưu "${created.accountName}" và đặt làm tài khoản nhận VietQR cho chi nhánh.`
          : `Đã lưu tài khoản ngân hàng dùng chung "${created.accountName}".`
      );
    } catch (caught) {
      notify(extractApiErrorMessage(caught, 'Không thể lưu tài khoản/két quỹ.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  /** Xác nhận xóa tài khoản ngân hàng / két quỹ chưa phát sinh giao dịch. */
  const confirmDelete = async () => {
    if (!deletingItem) return;
    setSaving(true);
    try {
      await financeAccountsApi.remove(deletingItem.id);
      const removedName = deletingItem.accountName;
      setDeletingItem(null);
      await load();
      notify(`Đã xóa "${removedName}".`);
    } catch (caught) {
      notify(extractApiErrorMessage(caught, 'Không thể xóa tài khoản/két quỹ.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  /** Bật hoặc tạm ngưng tài khoản ngân hàng / két quỹ. */
  const handleToggleStatus = async (item: FinanceAccountItem) => {
    try {
      const willActivate = !item.isActive;
      await financeAccountsApi.setStatus(item.id, willActivate);
      await load();

      if (!willActivate) {
        notify('Đã tạm ngưng hoạt động.');
        return;
      }

      if (item.accountType === 'Safe') {
        notify(`Đã đổi sang két sắt "${item.accountName}". Két sắt cũ của chi nhánh đã tự động tắt.`);
        return;
      }

      if (item.accountType === 'Till') {
        notify(`Đã kích hoạt lại két quầy "${item.accountName}".`);
        return;
      }

      notify(`Đã kích hoạt lại tài khoản "${item.accountName}".`);
    } catch (caught) {
      notify(extractApiErrorMessage(caught, 'Không thể đổi trạng thái.'), 'error');
    }
  };

  /** Đặt tài khoản ngân hàng của chi nhánh làm mặc định nhận VietQR tại POS. */
  const handleSetDefaultVietQr = async (item: FinanceAccountItem) => {
    try {
      await financeAccountsApi.setDefaultVietQr(item.id);
      await load();
      notify(`Đã đặt "${item.accountName}" làm tài khoản nhận VietQR mặc định.`);
    } catch (caught) {
      notify(extractApiErrorMessage(caught, 'Không thể đặt làm tài khoản mặc định VietQR.'), 'error');
    }
  };

  /** Khởi tạo bù Két sắt và Két quầy mặc định cho chi nhánh còn thiếu két. */
  const handleEnsureBranchFunds = async (branchId: string, branchName: string) => {
    setEnsuringBranchId(branchId);
    try {
      const result = await financeAccountsApi.ensureBranchFunds(branchId);
      await load();
      notify(
        result.createdCount > 0
          ? `Đã khởi tạo ${result.createdCount} két mặc định cho chi nhánh "${branchName}".`
          : `Chi nhánh "${branchName}" đã có đủ Két sắt và Két quầy đang hoạt động.`
      );
    } catch (caught) {
      notify(extractApiErrorMessage(caught, 'Không thể khởi tạo két mặc định cho chi nhánh.'), 'error');
    } finally {
      setEnsuringBranchId(null);
    }
  };

  /** Mở Sổ quỹ và tự động lọc sẵn đúng chi nhánh của két sắt vừa bấm. */
  const handleNavigateCashbook = (branchId?: string | null) => {
    const targetUrl = branchId
      ? `/store-owner/cashbook?branchId=${encodeURIComponent(branchId)}`
      : '/store-owner/cashbook';
    navigate(targetUrl);
  };

  const renderMainContent = () => {
    if (loading) {
      return (
        <div className="fa-state">
          <Loader2 className="fa-spin" /> Đang tải cấu hình...
        </div>
      );
    }

    if (error) {
      return (
        <div className="fa-state error">
          <AlertTriangle /> <span>{error}</span>
          <button type="button" onClick={() => void load()}>
            Thử lại
          </button>
        </div>
      );
    }

    return (
      <AccountsAndDrawersTab
        mode={tab === 'drawers' ? 'drawers' : 'accounts'}
        activeBranchLabel={activeBranchLabel}
        onlyActiveFilter={onlyActiveFilter}
        displayBanks={displayBanks}
        groupedDrawers={groupedDrawers}
        onChangeOnlyActive={setOnlyActiveFilter}
        onOpenCreate={openCreate}
        onOpenEdit={openEdit}
        onRequestDelete={setDeletingItem}
        onToggleStatus={(item) => void handleToggleStatus(item)}
        onSetDefaultVietQr={(item) => void handleSetDefaultVietQr(item)}
        ensuringBranchId={ensuringBranchId}
        onEnsureBranchFunds={(branchId, branchName) => void handleEnsureBranchFunds(branchId, branchName)}
        onNavigateCashbook={handleNavigateCashbook}
      />
    );
  };

  return (
    <div className="fa-settings">
      <div className="so-list-header" style={{ marginBottom: 10 }}>
        <h1 className="so-list-title">Tài khoản &amp; két quỹ</h1>
        <div className="so-list-header-actions">
          <button
            type="button"
            className="fa-primary"
            onClick={() => openCreate(tab === 'drawers' ? 'Till' : 'Bank', activeBranchId || undefined)}
          >
            <Plus size={15} /> {tab === 'drawers' ? 'Thêm két quầy' : 'Thêm tài khoản'}
          </button>
        </div>
      </div>

      <nav className="fa-tabs" aria-label="Cấu hình tài chính">
        {TAB_ITEMS.map(([key, label]) => (
          <button
            type="button"
            key={key}
            className={tab === key ? 'active' : ''}
            onClick={() => setTab(key)}
          >
            {label}
          </button>
        ))}
      </nav>

      {renderMainContent()}

      <FinanceAccountModal
        isOpen={formOpen}
        editingItem={editingItem}
        form={form}
        manualAccountVerified={manualAccountVerified}
        banks={banks}
        drawers={drawers}
        branches={branches}
        saving={saving}
        onChangeForm={setForm}
        onChangeManualVerified={setManualAccountVerified}
        onSubmit={submitAccountForm}
        onClose={() => {
          setFormOpen(false);
          setEditingItem(null);
        }}
      />

      <DeleteAccountConfirmModal
        item={deletingItem}
        saving={saving}
        onConfirm={() => void confirmDelete()}
        onClose={() => setDeletingItem(null)}
      />

      {toast && (
        <AppToast
          toast={toast}
          onClose={() => {
            if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
            setToast(null);
          }}
        />
      )}
    </div>
  );
}
