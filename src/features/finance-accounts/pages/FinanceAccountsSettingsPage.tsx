import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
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
import { SepayVisualGuide } from '../components/SepayVisualGuide';
import { AccountsAndDrawersTab } from '../components/AccountsAndDrawersTab';
import { FinanceAccountModal, type BankSetupMode } from '../components/FinanceAccountModal';
import { SepayConnectModal } from '../components/SepayConnectModal';
import { DeleteAccountConfirmModal } from '../components/DeleteAccountConfirmModal';
import { SepayHistoryTab } from '../components/SepayHistoryTab';
import { AccountModalShell } from '../components/AccountModalShell';
import { AdminToast, type ToastState } from '../../admin/components';
import {
  VIETQR_BANKS,
  isSepaySupportedBank,
  normalizeAccountHolderName,
  resolveBankDisplayName,
  sanitizeBankAccountNumber,
} from '../../../utils/vietQrHelper';
import {
  createInitialAccountForm,
  extractApiErrorCode,
  extractApiErrorMessage,
} from '../utils/financeAccountHelpers';
import {
  BRANCH_CHANGED_EVENT,
  readSessionActiveBranch,
  useActiveBranchStore,
} from '../../../stores/useActiveBranchStore';
import './finance-accounts-settings.css';

type TabKey = 'accounts' | 'drawers' | 'guide' | 'history';

const TAB_ITEMS: [TabKey, string][] = [
  ['accounts', 'Tài khoản & kết nối'],
  ['drawers', 'Két theo chi nhánh'],
  ['history', 'Lịch sử chuyển khoản'],
  ['guide', 'Hướng dẫn SePay'],
];

/**
 * Trang cấu hình Tài khoản ngân hàng (VietQR / SePay) và Két sắt / Két quầy theo chi nhánh.
 * Đóng vai trò điều phối dữ liệu và hộp thoại nghiệp vụ cho 4 tab:
 * - accounts / drawers: AccountsAndDrawersTab
 * - history: SepayHistoryTab
 * - guide: SepayVisualGuide
 */
export function FinanceAccountsSettingsPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const subtabParam = searchParams.get('subtab');
  const [tab, setTab] = useState<TabKey>(
    subtabParam === 'guide' ? 'guide' : subtabParam === 'history' ? 'history' : 'accounts'
  );
  const storeActiveBranch = useActiveBranchStore((s) => s.activeBranch);
  const [activeBranch, setActiveBranch] = useState<{ id: string; name: string }>(() => {
    const initial = useActiveBranchStore.getState().activeBranch ?? readSessionActiveBranch();
    return initial
      ? { id: initial.id || 'ALL', name: initial.name || 'Toàn hệ thống' }
      : { id: 'ALL', name: 'Toàn hệ thống' };
  });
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
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [bankSetupMode, setBankSetupMode] = useState<BankSetupMode>('manual');
  const [manualAccountVerified, setManualAccountVerified] = useState(false);
  const [form, setForm] = useState<SaveFinanceAccountPayload>(() =>
    createInitialAccountForm('Bank', null)
  );
  const [saving, setSaving] = useState(false);

  const [connecting, setConnecting] = useState<FinanceAccountItem | null>(null);
  const [apiToken, setApiToken] = useState('');
  const [webhookKey, setWebhookKey] = useState('');
  const [webhookUrl, setWebhookUrl] = useState('');
  const [guideModalOpen, setGuideModalOpen] = useState(false);

  // Đồng bộ chi nhánh đang chọn từ useActiveBranchStore (sessionStorage theo tab)
  useEffect(() => {
    if (!storeActiveBranch) return;
    setActiveBranch({
      id: storeActiveBranch.id || 'ALL',
      name: storeActiveBranch.name || 'Toàn hệ thống',
    });
  }, [storeActiveBranch]);
  useEffect(() => {
    const syncBranch = (next: { id?: string; name?: string }) => {
      setActiveBranch({ id: next.id || 'ALL', name: next.name || 'Toàn hệ thống' });
    };
    const handleBranchChanged = (e: Event) => {
      const detail = (e as CustomEvent<{ id?: string; name?: string }>).detail;
      if (detail) syncBranch(detail);
    };


    window.addEventListener(BRANCH_CHANGED_EVENT, handleBranchChanged);
    return () => {
      window.removeEventListener(BRANCH_CHANGED_EVENT, handleBranchChanged);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const notify = (message: string, type: ToastState['type'] = 'success') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ id: String(Date.now()), message, type });
    toastTimerRef.current = setTimeout(() => setToast(null), type === 'error' ? 4200 : 3200);
  };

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

  const displayBanks = useMemo(
    () =>
      banks
        .filter((b) => !activeBranchId || !b.branchId || b.branchId === activeBranchId)
        .filter((b) => !onlyActiveFilter || b.isActive)
        .sort((a, b) => Number(b.isActive) - Number(a.isActive)),
    [banks, activeBranchId, onlyActiveFilter]
  );

  const groupedDrawers = useMemo(
    () =>
      branches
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
        .filter((x) => x.items.length > 0),
    [branches, drawers, activeBranchId, onlyActiveFilter]
  );

  const openCreate = (type: FinanceAccountType) => {
    setEditingItem(null);
    setBankSetupMode('manual');
    setManualAccountVerified(false);
    setForm(createInitialAccountForm(type, branches[0]?.id ?? null));
    setFormOpen(true);
  };

  const openEdit = (item: FinanceAccountItem) => {
    const rawCode = (item.bankCode ?? 'VCB').trim().toUpperCase();
    const normalizedCode = rawCode === 'CTG' ? 'ICB' : rawCode;
    const matchedBank = VIETQR_BANKS.find((b) => b.code.toUpperCase() === normalizedCode);

    setEditingItem(item);
    setBankSetupMode('manual');
    setManualAccountVerified(true);
    setForm({
      accountName: item.accountName,
      accountType: item.accountType,
      branchId: item.branchId ?? branches[0]?.id ?? null,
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

  const handleSelectBankSetupMode = (mode: BankSetupMode) => {
    setBankSetupMode(mode);
    setManualAccountVerified(false);
    if (mode === 'sepay' && !isSepaySupportedBank(form.bankCode)) {
      const fallback = VIETQR_BANKS.find((b) => isSepaySupportedBank(b.code));
      if (fallback) {
        setForm((prev) => ({ ...prev, bankCode: fallback.code, bankName: fallback.shortName }));
      }
    }
  };

  const submitAccountForm = async (event: FormEvent) => {
    event.preventDefault();
    const cleanedAccountNumber = sanitizeBankAccountNumber(form.accountNumber ?? '');
    const cleanedHolderName = (form.accountHolderName ?? '').trim();

    if (form.accountType === 'Bank' && !editingItem && bankSetupMode === 'manual' && !manualAccountVerified) {
      notify('Vui lòng kiểm tra / quét thử mã QR xem trước và tick xác nhận đúng số tài khoản.', 'error');
      return;
    }

    setSaving(true);
    try {
      const isManualBank = form.accountType === 'Bank' && bankSetupMode === 'manual';
      if (editingItem) {
        const updatePayload: SaveFinanceAccountPayload =
          form.accountType === 'Bank'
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

      const createPayload: SaveFinanceAccountPayload =
        form.accountType === 'Bank'
          ? {
              ...form,
              accountNumber: cleanedAccountNumber,
              accountHolderName: normalizeAccountHolderName(cleanedHolderName).trim(),
              isDefaultForVietQr: isManualBank,
              isActive: isManualBank,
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

      if (created.accountType === 'Bank') {
        if (isManualBank) {
          notify(`Đã lưu và kích hoạt "${created.accountName}" ở chế độ VietQR xác nhận thủ công.`);
        } else {
          setConnecting(created);
          notify('Đã lưu tài khoản. Nhập API Token SePay để kích hoạt gạch nợ tự động.');
        }
      } else {
        notify(`Đã thêm két "${created.accountName}". Két cũ cùng loại của chi nhánh đã tự động tắt.`);
      }
    } catch (caught) {
      notify(extractApiErrorMessage(caught, 'Không thể lưu tài khoản/két quỹ.'), 'error');
    } finally {
      setSaving(false);
    }
  };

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

  const handleVerifySepay = async (item: FinanceAccountItem) => {
    setVerifyingId(item.id);
    try {
      await financeAccountsApi.verifySepay(item.id);
      await load();
      notify(`Kết nối SePay của "${item.accountName}" đang hoạt động bình thường.`);
    } catch (caught) {
      await load();
      notify(extractApiErrorMessage(caught, 'Kết nối SePay đang bị gián đoạn.'), 'error');
    } finally {
      setVerifyingId(null);
    }
  };

  const handleConnectSepay = async (event: FormEvent) => {
    event.preventDefault();
    if (!connecting) return;
    setSaving(true);
    try {
      const result = await financeAccountsApi.connectSepay(connecting.id, apiToken);
      setWebhookKey(result.webhookAuthenticationKey ?? '');
      setWebhookUrl(result.webhookUrl ?? '');
      setApiToken('');
      await load();
      notify('Kết nối SePay thành công.');
    } catch (caught) {
      notify(extractApiErrorMessage(caught, 'Không thể xác minh SePay.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDisconnectSepay = async (item: FinanceAccountItem) => {
    try {
      await financeAccountsApi.disconnectSepay(item.id);
      await load();
      notify(
        `Đã chuyển "${item.accountName}" sang VietQR thủ công. Cấu hình SePay vẫn được lưu để bật lại bất cứ lúc nào.`
      );
    } catch (caught) {
      notify(extractApiErrorMessage(caught, 'Không thể chuyển sang chế độ thủ công.'), 'error');
    }
  };

  const handleResumeSepay = async (item: FinanceAccountItem) => {
    try {
      await financeAccountsApi.resumeSepay(item.id);
      await load();
      notify(`Đã bật lại chế độ SePay tự động cho "${item.accountName}".`);
    } catch (caught) {
      await load();
      const errCode = extractApiErrorCode(caught);
      if (errCode === 'SEPAY_TOKEN_REQUIRED' || errCode === 'SEPAY_VERIFICATION_FAILED') {
        setConnecting(item);
        setWebhookKey('');
        notify(
          extractApiErrorMessage(
            caught,
            'Không thể xác minh lại SePay bằng token đã lưu. Vui lòng nhập lại API Token để kết nối.'
          ),
          'warning'
        );
        return;
      }
      notify(extractApiErrorMessage(caught, 'Không thể bật lại SePay.'), 'error');
    }
  };

  const handleToggleStatus = async (item: FinanceAccountItem) => {
    try {
      const willActivate = !item.isActive;
      await financeAccountsApi.setStatus(item.id, willActivate);
      await load();

      if (willActivate && (item.accountType === 'Safe' || item.accountType === 'Till')) {
        notify(`Đã đổi sang két "${item.accountName}". Két cũ cùng loại của chi nhánh đã tự động tắt.`);
      } else if (willActivate && item.accountType === 'Bank') {
        notify(
          item.sepayConnectionStatus === 'Connected'
            ? `Đã kích hoạt "${item.accountName}" làm tài khoản nhận VietQR tự động (SePay) của chi nhánh.`
            : `Đã kích hoạt "${item.accountName}" làm tài khoản nhận VietQR xác nhận thủ công của chi nhánh.`
        );
      } else {
        notify(willActivate ? 'Đã kích hoạt tài khoản.' : 'Đã tạm ngưng hoạt động.');
      }
    } catch (caught) {
      notify(extractApiErrorMessage(caught, 'Không thể đổi trạng thái.'), 'error');
    }
  };

  const renderMainContent = () => {
    if (tab === 'history') {
      return (
        <SepayHistoryTab
          activeBranchId={activeBranchId}
          activeBranchName={activeBranch.name}
          banks={banks}
          branches={branches}
        />
      );
    }

    if (loading) {
      return (
        <div className="fa-state">
          <Loader2 className="spin" /> Đang tải cấu hình...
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

    if (tab === 'guide') {
      return (
        <section className="fa-card" style={{ padding: '20px 24px' }}>
          <SepayVisualGuide />
        </section>
      );
    }

    return (
      <AccountsAndDrawersTab
        mode={tab === 'drawers' ? 'drawers' : 'accounts'}
        activeBranchLabel={activeBranchLabel}
        onlyActiveFilter={onlyActiveFilter}
        displayBanks={displayBanks}
        groupedDrawers={groupedDrawers}
        verifyingId={verifyingId}
        onChangeOnlyActive={setOnlyActiveFilter}
        onOpenCreate={openCreate}
        onOpenEdit={openEdit}
        onRequestDelete={setDeletingItem}
        onToggleStatus={(item) => void handleToggleStatus(item)}
        onConnectSepay={(item) => {
          setConnecting(item);
          setWebhookKey('');
        }}
        onDisconnectSepay={(item) => void handleDisconnectSepay(item)}
        onResumeSepay={(item) => void handleResumeSepay(item)}
        onVerifySepay={(item) => void handleVerifySepay(item)}
        onOpenGuideModal={() => setGuideModalOpen(true)}
        onNavigateCashbook={() => navigate('/cashbook')}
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
            onClick={() => openCreate(tab === 'drawers' ? 'Till' : 'Bank')}
          >
            <Plus size={15} /> {tab === 'drawers' ? 'Thêm két quỹ' : 'Thêm tài khoản'}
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
        bankSetupMode={bankSetupMode}
        manualAccountVerified={manualAccountVerified}
        banks={banks}
        branches={branches}
        saving={saving}
        onChangeForm={setForm}
        onSelectBankSetupMode={handleSelectBankSetupMode}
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

      <SepayConnectModal
        account={connecting}
        apiToken={apiToken}
        webhookKey={webhookKey}
        webhookUrl={webhookUrl}
        saving={saving}
        onChangeApiToken={setApiToken}
        onSubmit={handleConnectSepay}
        onOpenGuide={() => setGuideModalOpen(true)}
        onCopiedWebhook={() => notify('Đã sao chép cấu hình webhook.')}
        onClose={() => {
          setConnecting(null);
          setWebhookKey('');
          setWebhookUrl('');
        }}
      />

      {guideModalOpen && (
        <AccountModalShell
          title="Cẩm nang hướng dẫn kết nối SePay"
          wide
          onClose={() => setGuideModalOpen(false)}
        >
          <div style={{ padding: '16px 20px', maxHeight: '75vh', overflowY: 'auto' }}>
            <SepayVisualGuide compact />
          </div>
        </AccountModalShell>
      )}

      {toast && (
        <AdminToast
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
