import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertTriangle, Loader2, Plus } from 'lucide-react';
import {
  AppToast,
  ConfirmModal,
  ModalShell,
  type ToastState,
} from '../../../components/common';
import type {
  FinanceAccountItem,
  SaveFinanceAccountPayload,
} from '../api/financeAccountsApi';
import { useFinanceAccountsData } from '../hooks/useFinanceAccountsData';
import { BankAccountsTab } from '../components/BankAccountsTab';
import { BranchDrawersTab, type BranchDrawerGroup } from '../components/BranchDrawersTab';
import { BankAccountModal, type BankSetupMode } from '../components/BankAccountModal';
import { RenameFundModal } from '../components/RenameFundModal';
import { SepayConnectModal } from '../components/SepayConnectModal';
import { SepayHistoryTab } from '../components/SepayHistoryTab';
import { SepayVisualGuide } from '../components/SepayVisualGuide';
import {
  VIETQR_BANKS,
  isSepaySupportedBank,
  normalizeAccountHolderName,
  resolveBankDisplayName,
  sanitizeBankAccountNumber,
} from '../../../utils/vietQrHelper';
import {
  createInitialBankForm,
  extractApiErrorCode,
  extractApiErrorMessage,
  resolveInitialTab,
  type FinanceAccountsTabKey,
} from '../utils/financeAccountHelpers';
import {
  BRANCH_CHANGED_EVENT,
  readSessionActiveBranch,
  useActiveBranchStore,
} from '../../../stores/useActiveBranchStore';
import './finance-accounts-settings.css';

const TAB_ITEMS: [FinanceAccountsTabKey, string][] = [
  ['accounts', 'Tài khoản ngân hàng'],
  ['drawers', 'Két theo chi nhánh'],
  ['history', 'Lịch sử đối soát POS'],
  ['guide', 'Hướng dẫn SePay'],
];

/**
 * Trang cấu hình Tài khoản ngân hàng (VietQR / SePay / Dùng chung) và Két quỹ 1-1 theo chi nhánh.
 */
export function FinanceAccountsSettingsPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [tab, setTab] = useState<FinanceAccountsTabKey>(() =>
    resolveInitialTab(searchParams.get('subtab'))
  );
  const storeActiveBranch = useActiveBranchStore((s) => s.activeBranch);
  const [activeBranch, setActiveBranch] = useState<{ id: string; name: string }>(() => {
    const initial = useActiveBranchStore.getState().activeBranch ?? readSessionActiveBranch();
    if (!initial) return { id: 'ALL', name: 'Toàn hệ thống' };
    return { id: initial.id || 'ALL', name: initial.name || 'Toàn hệ thống' };
  });
  const [onlyActiveFilter, setOnlyActiveFilter] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const [bankModalOpen, setBankModalOpen] = useState(false);
  const [editingBank, setEditingBank] = useState<FinanceAccountItem | null>(null);
  const [renamingItem, setRenamingItem] = useState<FinanceAccountItem | null>(null);
  const [deletingItem, setDeletingItem] = useState<FinanceAccountItem | null>(null);
  const [bankSetupMode, setBankSetupMode] = useState<BankSetupMode>('manual');
  const [manualAccountVerified, setManualAccountVerified] = useState(false);
  const [form, setForm] = useState<SaveFinanceAccountPayload>(() => createInitialBankForm(null));

  const [connecting, setConnecting] = useState<FinanceAccountItem | null>(null);
  const [apiToken, setApiToken] = useState('');
  const [webhookKey, setWebhookKey] = useState('');
  const [webhookUrl, setWebhookUrl] = useState('');
  const [guideModalOpen, setGuideModalOpen] = useState(false);

  const data = useFinanceAccountsData();

  useEffect(() => {
    if (!storeActiveBranch) return;
    setActiveBranch({
      id: storeActiveBranch.id || 'ALL',
      name: storeActiveBranch.name || 'Toàn hệ thống',
    });
  }, [storeActiveBranch]);

  useEffect(() => {
    const handleBranchChanged = (event: Event) => {
      const detail = (event as CustomEvent<{ id?: string; name?: string }>).detail;
      if (!detail) return;
      setActiveBranch({ id: detail.id || 'ALL', name: detail.name || 'Toàn hệ thống' });
    };
    window.addEventListener(BRANCH_CHANGED_EVENT, handleBranchChanged);
    return () => window.removeEventListener(BRANCH_CHANGED_EVENT, handleBranchChanged);
  }, []);

  const notify = (message: string, type: ToastState['type'] = 'success') => {
    setToast({ id: `${Date.now()}-${Math.random()}`, message, type });
  };

  const activeBranchId = activeBranch.id !== 'ALL' ? activeBranch.id : '';
  const activeBranchLabel = activeBranchId
    ? data.branches.find((b) => b.id === activeBranchId)?.name || 'Chi nhánh đang chọn'
    : 'Toàn hệ thống';

  const banks = useMemo(
    () => data.accounts.filter((item) => item.accountType === 'Bank'),
    [data.accounts]
  );

  const displayBanks = useMemo(
    () =>
      banks
        .filter((b) => !activeBranchId || !b.branchId || b.branchId === activeBranchId)
        .filter((b) => !onlyActiveFilter || b.isActive)
        .sort((a, b) => Number(b.isActive) - Number(a.isActive)),
    [banks, activeBranchId, onlyActiveFilter]
  );

  const drawerGroups = useMemo<BranchDrawerGroup[]>(() => {
    const drawers = data.accounts.filter((item) => item.accountType !== 'Bank');
    return data.branches
      .filter((branch) => !activeBranchId || branch.id === activeBranchId)
      .map((branch) => {
        const branchItems = drawers.filter((x) => x.branchId === branch.id);
        const activeSafe =
          branchItems.find((x) => x.accountType === 'Safe' && x.isActive) ?? null;
        const activeTill =
          branchItems.find((x) => x.accountType === 'Till' && x.isActive) ?? null;
        const archivedFunds = branchItems.filter((x) => !x.isActive);
        return { branch, activeSafe, activeTill, archivedFunds };
      });
  }, [data.branches, data.accounts, activeBranchId]);

  const openCreateBank = () => {
    const defaultBranchId = activeBranchId || data.branches[0]?.id || null;
    setEditingBank(null);
    setBankSetupMode('manual');
    setManualAccountVerified(false);
    setForm(createInitialBankForm(defaultBranchId));
    setBankModalOpen(true);
  };

  const openEditBank = (item: FinanceAccountItem) => {
    const rawCode = (item.bankCode ?? 'VCB').trim().toUpperCase();
    const normalizedCode = rawCode === 'CTG' ? 'ICB' : rawCode;
    const matchedBank = VIETQR_BANKS.find((b) => b.code.toUpperCase() === normalizedCode);

    setEditingBank(item);
    setBankSetupMode('manual');
    setManualAccountVerified(true);
    setForm({
      accountName: item.accountName,
      accountType: 'Bank',
      branchId: item.branchId ?? null,
      bankCode: matchedBank?.code ?? normalizedCode,
      bankName: matchedBank?.shortName ?? resolveBankDisplayName(item.bankCode, item.bankName),
      accountNumber: item.accountNumber ?? '',
      accountHolderName: item.accountHolderName ?? '',
      isDefaultForVietQr: item.isDefaultForVietQr,
      isActive: item.isActive,
    });
    setBankModalOpen(true);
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

  const handleSubmitBankForm = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const isShared = !form.branchId;
    const cleanedAccountNumber = sanitizeBankAccountNumber(form.accountNumber ?? '');
    const cleanedHolderName = normalizeAccountHolderName((form.accountHolderName ?? '').trim()).trim();

    if (!editingBank && !isShared && bankSetupMode === 'manual' && !manualAccountVerified) {
      notify('Vui lòng quét thử mã QR xem trước và tick xác nhận đúng số tài khoản.', 'error');
      return;
    }

    try {
      if (editingBank) {
        const updated = await data.updateMutation.mutateAsync({
          id: editingBank.id,
          payload: {
            ...form,
            accountType: 'Bank',
            accountNumber: cleanedAccountNumber,
            accountHolderName: cleanedHolderName,
            isDefaultForVietQr: isShared ? false : editingBank.isDefaultForVietQr,
            isActive: editingBank.isActive,
          },
        });
        setBankModalOpen(false);
        setEditingBank(null);
        notify(`Đã cập nhật "${updated.accountName}".`);
        return;
      }

      const activateNow = isShared || bankSetupMode === 'manual';
      const created = await data.createMutation.mutateAsync({
        ...form,
        accountType: 'Bank',
        accountNumber: cleanedAccountNumber,
        accountHolderName: cleanedHolderName,
        isDefaultForVietQr: !isShared && activateNow,
        isActive: activateNow,
      });
      setBankModalOpen(false);

      if (isShared) {
        notify(`Đã thêm tài khoản dùng chung "${created.accountName}".`);
        return;
      }
      if (bankSetupMode === 'manual') {
        notify(`Đã lưu và kích hoạt "${created.accountName}" ở chế độ VietQR thủ công.`);
        return;
      }
      setConnecting(created);
      notify('Đã lưu tài khoản. Nhập mã kết nối SePay để kích hoạt gạch nợ tự động.');
    } catch (caught) {
      notify(extractApiErrorMessage(caught, 'Không thể lưu tài khoản ngân hàng.'), 'error');
    }
  };

  const handleRenameSubmit = async (id: string, nextName: string) => {
    try {
      const updated = await data.renameMutation.mutateAsync({ id, accountName: nextName });
      setRenamingItem(null);
      notify(`Đã đổi tên thành "${updated.accountName}".`);
    } catch (caught) {
      notify(extractApiErrorMessage(caught, 'Không thể đổi tên hiển thị.'), 'error');
    }
  };

  const handleEnsureBranchFunds = async (branchId: string) => {
    try {
      const result = await data.ensureBranchFundsMutation.mutateAsync(branchId);
      const msg =
        result.createdCount > 0
          ? `Đã khởi tạo ${result.createdCount} két quỹ mặc định cho chi nhánh.`
          : 'Chi nhánh đã có đầy đủ Két quầy và Két sắt.';
      notify(msg);
    } catch (caught) {
      notify(extractApiErrorMessage(caught, 'Không thể khởi tạo két mặc định.'), 'error');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingItem) return;
    try {
      const removedName = deletingItem.accountName;
      await data.deleteMutation.mutateAsync(deletingItem.id);
      setDeletingItem(null);
      notify(`Đã xóa "${removedName}".`);
    } catch (caught) {
      notify(extractApiErrorMessage(caught, 'Không thể xóa tài khoản/két quỹ.'), 'error');
    }
  };

  const handleToggleStatus = async (item: FinanceAccountItem) => {
    try {
      const message = await data.toggleStatusMutation.mutateAsync({
        id: item.id,
        isActive: !item.isActive,
      });
      notify(message);
    } catch (caught) {
      notify(extractApiErrorMessage(caught, 'Không thể đổi trạng thái hoạt động.'), 'error');
    }
  };

  const handleConnectSepay = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!connecting) return;
    try {
      const result = await data.connectSepayMutation.mutateAsync({
        id: connecting.id,
        apiToken,
      });
      setWebhookKey(result.webhookAuthenticationKey ?? '');
      setWebhookUrl(result.webhookUrl ?? '');
      setApiToken('');
      notify('Kết nối SePay thành công.');
    } catch (caught) {
      notify(extractApiErrorMessage(caught, 'Không thể xác minh kết nối SePay.'), 'error');
    }
  };

  const handleDisconnectSepay = async (item: FinanceAccountItem) => {
    try {
      await data.disconnectSepayMutation.mutateAsync(item.id);
      notify(
        `Đã chuyển "${item.accountName}" sang VietQR thủ công. Cấu hình SePay vẫn được lưu để bật lại bất cứ lúc nào.`
      );
    } catch (caught) {
      notify(extractApiErrorMessage(caught, 'Không thể chuyển sang chế độ thủ công.'), 'error');
    }
  };

  const handleResumeSepay = async (item: FinanceAccountItem) => {
    try {
      await data.resumeSepayMutation.mutateAsync(item.id);
      notify(`Đã bật lại chế độ SePay tự động cho "${item.accountName}".`);
    } catch (caught) {
      const errCode = extractApiErrorCode(caught);
      if (errCode === 'SEPAY_TOKEN_REQUIRED' || errCode === 'SEPAY_VERIFICATION_FAILED') {
        setConnecting(item);
        setWebhookKey('');
        notify(
          extractApiErrorMessage(
            caught,
            'Không thể xác minh lại SePay bằng mã đã lưu. Vui lòng nhập lại mã kết nối mới.'
          ),
          'warning'
        );
        return;
      }
      notify(extractApiErrorMessage(caught, 'Không thể bật lại SePay.'), 'error');
    }
  };

  const handleVerifySepay = async (item: FinanceAccountItem) => {
    try {
      await data.verifySepayMutation.mutateAsync(item.id);
      notify(`Kết nối SePay của "${item.accountName}" đang hoạt động bình thường.`);
    } catch (caught) {
      notify(extractApiErrorMessage(caught, 'Kết nối SePay đang bị gián đoạn.'), 'error');
    }
  };

  const navigateToCashbook = (branchId?: string) => {
    if (branchId) {
      navigate(`/store-owner/cashbook?branchId=${encodeURIComponent(branchId)}`);
      return;
    }
    navigate('/store-owner/cashbook');
  };

  const renderTabContent = () => {
    if (tab === 'history') {
      return (
        <SepayHistoryTab
          activeBranchId={activeBranchId}
          activeBranchName={activeBranchLabel}
          banks={banks}
          branches={data.branches}
          onNavigateCashbook={() => navigateToCashbook(activeBranchId || undefined)}
        />
      );
    }

    if (tab === 'guide') {
      return (
        <section className="fa-card fa-guide-page">
          <SepayVisualGuide />
        </section>
      );
    }

    if (data.isLoading) {
      return (
        <div className="fa-state">
          <Loader2 className="fa-spin" /> Đang tải cấu hình tài khoản và két quỹ...
        </div>
      );
    }

    if (data.isError) {
      return (
        <div className="fa-state error">
          <AlertTriangle size={18} />
          <span>
            {extractApiErrorMessage(data.error, 'Không tải được danh sách tài khoản và két quỹ.')}
          </span>
          <button
            type="button"
            className="fa-btn-secondary fa-btn-sm"
            onClick={() => void data.refetchAll().catch(() => {})}
          >
            Thử lại
          </button>
        </div>
      );
    }

    if (tab === 'drawers') {
      return (
        <BranchDrawersTab
          activeBranchLabel={activeBranchLabel}
          groups={drawerGroups}
          busyAccountId={data.busyAccountId}
          ensuringBranchId={data.ensuringBranchId}
          onEnsureBranchFunds={(branchId) => void handleEnsureBranchFunds(branchId)}
          onOpenRename={setRenamingItem}
          onRequestDelete={setDeletingItem}
          onNavigateCashbook={(branchId) => navigateToCashbook(branchId)}
        />
      );
    }

    return (
      <BankAccountsTab
        activeBranchLabel={activeBranchLabel}
        onlyActiveFilter={onlyActiveFilter}
        displayBanks={displayBanks}
        busyAccountId={data.busyAccountId}
        onChangeOnlyActive={setOnlyActiveFilter}
        onOpenCreate={openCreateBank}
        onOpenEdit={openEditBank}
        onOpenRename={setRenamingItem}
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
      />
    );
  };

  const isBankSaving = data.createMutation.isPending || data.updateMutation.isPending;

  return (
    <div className="fa-settings">
      <div className="fa-page-header">
        <h1 className="fa-page-title">Tài khoản &amp; Két quỹ</h1>
        {tab === 'accounts' && (
          <button type="button" className="fa-btn-primary" onClick={openCreateBank}>
            <Plus size={16} /> Thêm tài khoản ngân hàng
          </button>
        )}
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

      {renderTabContent()}

      <BankAccountModal
        isOpen={bankModalOpen}
        editingItem={editingBank}
        form={form}
        bankSetupMode={bankSetupMode}
        manualAccountVerified={manualAccountVerified}
        banks={banks}
        branches={data.branches}
        saving={isBankSaving}
        onChangeForm={setForm}
        onSelectBankSetupMode={handleSelectBankSetupMode}
        onChangeManualVerified={setManualAccountVerified}
        onSubmit={(event) => void handleSubmitBankForm(event)}
        onClose={() => {
          setBankModalOpen(false);
          setEditingBank(null);
        }}
      />

      <RenameFundModal
        item={renamingItem}
        saving={data.renameMutation.isPending}
        onSubmit={(id, nextName) => void handleRenameSubmit(id, nextName)}
        onClose={() => setRenamingItem(null)}
      />

      <ConfirmModal
        isOpen={Boolean(deletingItem)}
        onClose={() => setDeletingItem(null)}
        onConfirm={() => void handleConfirmDelete()}
        title={deletingItem?.accountType === 'Bank' ? 'Xác nhận xóa tài khoản ngân hàng' : 'Xác nhận xóa két lưu trữ'}
        itemName={deletingItem?.accountName}
        message={
          deletingItem
            ? `Bạn có chắc muốn xóa "${deletingItem.accountName}" không? Mục này chưa phát sinh giao dịch nào.`
            : undefined
        }
        confirmText="Đồng ý xóa"
        cancelText="Hủy"
        loadingText="Đang xóa..."
        variant="danger"
        isLoading={data.deleteMutation.isPending}
      />

      <SepayConnectModal
        account={connecting}
        apiToken={apiToken}
        webhookKey={webhookKey}
        webhookUrl={webhookUrl}
        saving={data.connectSepayMutation.isPending}
        onChangeApiToken={setApiToken}
        onSubmit={(event) => void handleConnectSepay(event)}
        onOpenGuide={() => setGuideModalOpen(true)}
        onCopiedWebhook={() => notify('Đã sao chép cấu hình webhook.')}
        onClose={() => {
          setConnecting(null);
          setWebhookKey('');
          setWebhookUrl('');
        }}
      />

      <ModalShell
        open={guideModalOpen}
        onClose={() => setGuideModalOpen(false)}
        titleId="fa-guide-modal-title"
        title="Cẩm nang hướng dẫn kết nối SePay"
        size="lg"
      >
        <SepayVisualGuide compact />
      </ModalShell>

      <AppToast toast={toast} onClose={() => setToast(null)} durationMs={4000} />
    </div>
  );
}
