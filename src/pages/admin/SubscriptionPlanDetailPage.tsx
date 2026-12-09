import './adminPlans.css';
import './planProfile.css';
import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import type {
  PlanStatus,
  PlanQuotaConfig,
  PlanFeatureConfig,
  SubscriptionPlan,
} from '../../features/admin/types/plan.types';
import { PlanDangerZone } from '../../features/admin/components/subscriptions/forms';
import {
  validatePlanPricing,
  validatePlanQuotas,
} from '../../features/admin/utils/planValidation';
import { planApi, mapBackendPlanToFrontend } from '../../features/admin/api';
import { SelectDropdown, type SelectDropdownOption } from '../../components/common/SelectDropdown';
import {
  Loader2,
  ArrowLeft,
  Layers,
  Save,
  RotateCcw,
  Building2,
  SlidersHorizontal,
  Check,
} from 'lucide-react';

const PLAN_STATUS_OPTIONS: SelectDropdownOption[] = [
  { value: 'Active', label: 'Đang mở bán' },
  { value: 'Inactive', label: 'Tạm ngừng bán' },
];

function resolveDefaultFeatures(plan: SubscriptionPlan): PlanFeatureConfig {
  const code = (plan.code || '').toUpperCase();
  let defaultIncludeStaff = true;
  let defaultAllowStaffAddon = false;
  let defaultAllowBranchAddon = false;

  if (code === 'STANDARD') {
    defaultIncludeStaff = false;
    defaultAllowStaffAddon = true;
    defaultAllowBranchAddon = false;
  } else if (code === 'PRO') {
    defaultIncludeStaff = true;
    defaultAllowStaffAddon = false;
    defaultAllowBranchAddon = true;
  }

  const includeStaff = plan.features.includeStaffManagement ?? defaultIncludeStaff;
  const allowStaffAddon = includeStaff
    ? false
    : (plan.features.allowStaffManagementAddon ?? defaultAllowStaffAddon);

  return {
    ...plan.features,
    includeStaffManagement: includeStaff,
    allowStaffManagementAddon: allowStaffAddon,
    staffAddonMonthlyPrice: plan.features.staffAddonMonthlyPrice ?? 100000,
    allowBranchAddon: plan.features.allowBranchAddon ?? defaultAllowBranchAddon,
    branchAddonMonthlyPrice: plan.features.branchAddonMonthlyPrice ?? 80000,
  };
}

export const SubscriptionPlanDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [currentPlan, setCurrentPlan] = useState<SubscriptionPlan | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [monthlyPrice, setMonthlyPrice] = useState<number>(0);
  const [yearlyPrice, setYearlyPrice] = useState<number>(0);
  const [status, setStatus] = useState<PlanStatus>('Active');
  const [description, setDescription] = useState('');
  const [quotas, setQuotas] = useState<PlanQuotaConfig>({
    maxBranches: 1,
    maxEmployees: 3,
    maxStorageGb: 5,
    backupFrequency: 'Daily',
  });
  const [features, setFeatures] = useState<PlanFeatureConfig>({
    barcodeScanning: true,
    fefoExpiryAlert: true,
    multiUnitConversion: true,
    vietQrDynamic: true,
    debtZaloBook: false,
    financialReporting: false,
    includeStaffManagement: true,
    allowStaffManagementAddon: false,
    staffAddonMonthlyPrice: 100000,
    allowBranchAddon: false,
    branchAddonMonthlyPrice: 80000,
  });

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!id) {
      setLoadError('Thiếu mã gói dịch vụ.');
      setIsLoading(false);
      return;
    }

    const loadPlan = async () => {
      try {
        setIsLoading(true);
        setLoadError(null);
        setCurrentPlan(null);
        const res = await planApi.getById(id);
        if (res.success && res.data) {
          if (!res.data.quotas || !res.data.features) {
            throw new Error('API chưa trả đủ hạn ngạch và tính năng của gói.');
          }
          const plan = mapBackendPlanToFrontend(res.data);
          setCurrentPlan(plan);
          setName(plan.name);
          setMonthlyPrice(plan.monthlyPrice);
          setYearlyPrice(plan.yearlyPrice);
          setStatus(plan.status);
          setDescription(plan.description || '');
          setQuotas(plan.quotas);
          setFeatures(resolveDefaultFeatures(plan));
        } else {
          setLoadError(res.message || 'Không tìm thấy gói dịch vụ.');
        }
      } catch (err: unknown) {
        const errorMsg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
        setLoadError(errorMsg || (err instanceof Error ? err.message : 'Không thể tải thông tin gói cước'));
      } finally {
        setIsLoading(false);
      }
    };

    void loadPlan();
  }, [id]);

  if (isLoading) {
    return (
      <div
        style={{
          width: '100%',
          minHeight: '100vh',
          background: 'var(--bg-soft-blue, #f7faff)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 12,
          color: 'var(--text-muted)',
        }}
      >
        <Loader2 className="animate-spin" size={32} color="#0f766e" />
        <span style={{ fontSize: 14, fontWeight: 500 }}>Đang tải thông tin gói cước...</span>
      </div>
    );
  }

  if (!currentPlan) {
    return (
      <div
        style={{
          width: '100%',
          minHeight: '100vh',
          background: 'var(--bg-soft-blue, #f7faff)',
          padding: 30,
          textAlign: 'center',
        }}
      >
        <div
          style={{
            maxWidth: 420,
            margin: '40px auto',
            background: '#fff',
            padding: 24,
            borderRadius: 12,
          }}
        >
          <h3 style={{ color: '#0f172a', margin: '0 0 8px' }}>Không tìm thấy gói dịch vụ</h3>
          <p style={{ color: '#64748b', fontSize: 13, marginBottom: 16 }}>
            {loadError || `Mã định danh ${id} không tồn tại trên hệ thống.`}
          </p>
          <button
            type="button"
            className="admin-btn admin-btn-primary admin-btn-square"
            onClick={() => navigate('/admin/subscriptions')}
          >
            Quay lại danh mục
          </button>
        </div>
      </div>
    );
  }

  const handleReset = () => {
    setName(currentPlan.name);
    setMonthlyPrice(currentPlan.monthlyPrice);
    setYearlyPrice(currentPlan.yearlyPrice);
    setStatus(currentPlan.status);
    setDescription(currentPlan.description || '');
    setQuotas(currentPlan.quotas);
    setFeatures(resolveDefaultFeatures(currentPlan));
    setErrors({});
  };

  const handleToggleIncludeStaff = () => {
    const nextInclude = !features.includeStaffManagement;
    if (nextInclude) {
      setFeatures({
        ...features,
        includeStaffManagement: true,
        allowStaffManagementAddon: false,
      });
    } else {
      setFeatures({
        ...features,
        includeStaffManagement: false,
      });
    }
  };

  const handleToggleAllowStaffAddon = () => {
    if (features.includeStaffManagement) return;
    setFeatures({
      ...features,
      allowStaffManagementAddon: !features.allowStaffManagementAddon,
    });
  };

  const handleToggleAllowBranchAddon = () => {
    setFeatures({
      ...features,
      allowBranchAddon: !features.allowBranchAddon,
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const pricingValidation = validatePlanPricing(monthlyPrice, yearlyPrice);
    const quotasValidation = validatePlanQuotas(quotas);

    const newErrors: Record<string, string> = {};
    if (name.trim().length < 2 || name.trim().length > 100) {
      newErrors.name = 'Tên gói phải có từ 2 đến 100 ký tự';
    }
    if (!pricingValidation.isValid) {
      if (pricingValidation.error?.includes('tháng')) {
        newErrors.monthlyPrice = pricingValidation.error;
      } else {
        newErrors.yearlyPrice = pricingValidation.error || 'Giá không hợp lệ';
      }
    }
    if (!quotasValidation.isValid) {
      if (quotasValidation.error?.includes('chi nhánh')) {
        newErrors.maxBranches = quotasValidation.error;
      } else if (quotasValidation.error?.includes('nhân viên')) {
        newErrors.maxEmployees = quotasValidation.error;
      } else {
        newErrors.maxStorageGb = quotasValidation.error || 'Quota không hợp lệ';
      }
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    setErrors({});
    setIsSubmitting(true);

    try {
      const res = await planApi.update(currentPlan.id, {
        name: name.trim(),
        monthlyPrice,
        yearlyPrice,
        description,
        quotas,
        features,
      });

      if (res.success && res.data) {
        let savedPlan = mapBackendPlanToFrontend(res.data);
        setCurrentPlan(savedPlan);
        if (savedPlan.status !== status) {
          const statusResponse = await planApi.toggleStatus(savedPlan.id);
          if (!statusResponse.success || typeof statusResponse.data !== 'boolean') {
            setStatus(savedPlan.status);
            throw new Error(
              statusResponse.message ||
                'Thông tin gói đã lưu nhưng chưa đổi được trạng thái mở bán. Vui lòng thử lại.',
            );
          }
          const resolvedStatus: PlanStatus = statusResponse.data ? 'Active' : 'Inactive';
          savedPlan = { ...savedPlan, status: resolvedStatus };
          setStatus(resolvedStatus);
          setCurrentPlan(savedPlan);
        }
        setName(savedPlan.name);
        setMonthlyPrice(savedPlan.monthlyPrice);
        setYearlyPrice(savedPlan.yearlyPrice);
        setDescription(savedPlan.description || '');
        setQuotas(savedPlan.quotas);
        setFeatures(resolveDefaultFeatures(savedPlan));
        setToastMessage(`Đã lưu thay đổi gói "${savedPlan.name}".`);
      } else {
        setToastMessage(res.message || 'Không thể cập nhật gói cước');
      }
    } catch (err: unknown) {
      const errorMsg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setToastMessage(errorMsg || (err instanceof Error ? err.message : 'Lỗi khi kết nối với máy chủ Backend'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeletePlan = async () => {
    try {
      const res = await planApi.delete(currentPlan.id);
      if (res.success) {
        setToastMessage('Xóa gói dịch vụ thành công!');
        setTimeout(() => {
          navigate('/admin/subscriptions');
        }, 600);
      } else {
        setToastMessage(res.message || 'Không thể xóa gói cước');
      }
    } catch (err: unknown) {
      const errorMsg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setToastMessage(errorMsg || 'Lỗi khi xóa gói cước');
    }
  };

  return (
    <div className="admin-plans plan-profile">
      <button
        type="button"
        className="plan-profile-back"
        onClick={() => navigate('/admin/subscriptions')}
      >
        <ArrowLeft size={16} />
        Danh sách gói dịch vụ
      </button>

      <header className="plan-profile-header">
        <div className="plan-profile-heading">
          <span className="plan-profile-icon">
            <Layers size={25} />
          </span>
          <div>
            <div className="plan-profile-title">
              <h1>{currentPlan.name}</h1>
              <span className={`plans-status ${currentPlan.status === 'Active' ? 'is-active' : ''}`}>
                {currentPlan.status === 'Active' ? 'Đang mở bán' : 'Tạm ngừng bán'}
              </span>
            </div>
            <p>{currentPlan.code} · Gói dịch vụ</p>
          </div>
        </div>
        <div className="plan-profile-actions">
          <button
            type="button"
            className="admin-btn admin-btn-secondary admin-btn-square"
            onClick={handleReset}
            disabled={isSubmitting}
          >
            <RotateCcw size={15} />
            Hoàn tác
          </button>
          <button
            type="submit"
            form="plan-detail-form"
            className="admin-btn admin-btn-primary admin-btn-square"
            disabled={isSubmitting}
          >
            <Save size={15} />
            {isSubmitting ? 'Đang lưu...' : 'Lưu thay đổi'}
          </button>
        </div>
      </header>

      {toastMessage && (
        <div className="plan-profile-feedback" role="status">
          {toastMessage}
        </div>
      )}

      <div className="plan-profile-metrics">
        <div>
          <span>Giá theo tháng</span>
          <strong>
            {currentPlan.monthlyPrice.toLocaleString('vi-VN')} <small>đ / tháng</small>
          </strong>
        </div>
        <div>
          <span>Giá theo năm</span>
          <strong>
            {currentPlan.yearlyPrice.toLocaleString('vi-VN')} <small>đ / năm</small>
          </strong>
        </div>
        <div>
          <span>Khách hàng đang sử dụng</span>
          <strong>
            {currentPlan.activeTenantCount} <small>cửa hàng</small>
          </strong>
        </div>
        <div>
          <span>Cập nhật gần nhất</span>
          <strong className="plan-profile-date">
            {currentPlan.updatedAt ? new Date(currentPlan.updatedAt).toLocaleDateString('vi-VN') : '—'}
          </strong>
        </div>
      </div>

      <form id="plan-detail-form" onSubmit={handleSubmit}>
        <fieldset className="plan-profile-fieldset" disabled={isSubmitting}>
          {Object.keys(errors).length > 0 && (
            <div className="plan-profile-errors" role="alert">
              {Object.entries(errors).map(([key, message]) => (
                <p key={key}>{message}</p>
              ))}
            </div>
          )}

          {/* Xếp dọc: Thông tin & biểu phí ở trên, Hạn mức & tiện ích gói ở dưới */}
          <div className="plan-profile-columns">
            <section className="plan-profile-card">
              <h2>
                <Building2 size={18} />
                Thông tin &amp; biểu phí
              </h2>
              <div className="plan-profile-fields">
                <label>
                  Mã gói
                  <input value={currentPlan.code} readOnly />
                </label>
                <div>
                  <span style={{ display: 'block', color: '#41546e', fontSize: 12, fontWeight: 600, marginBottom: 8 }}>
                    Trạng thái mở bán
                  </span>
                  <SelectDropdown
                    ariaLabel="Trạng thái mở bán"
                    value={status}
                    options={PLAN_STATUS_OPTIONS}
                    onChange={(val) => setStatus(val as PlanStatus)}
                    fullWidth
                    triggerStyle={{ height: 40, borderRadius: 12 }}
                  />
                </div>
                <label className="is-full">
                  Tên gói dịch vụ
                  <input
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    required
                    minLength={2}
                    maxLength={100}
                    aria-invalid={Boolean(errors.name)}
                  />
                </label>
                <label>
                  Giá theo tháng (đ)
                  <input
                    type="number"
                    min={0}
                    step={0.01}
                    value={Number.isNaN(monthlyPrice) ? '' : monthlyPrice}
                    onChange={(event) => setMonthlyPrice(event.target.valueAsNumber)}
                    required
                    aria-invalid={Boolean(errors.monthlyPrice)}
                  />
                </label>
                <label>
                  Giá theo năm (đ)
                  <input
                    type="number"
                    min={0}
                    step={0.01}
                    value={Number.isNaN(yearlyPrice) ? '' : yearlyPrice}
                    onChange={(event) => setYearlyPrice(event.target.valueAsNumber)}
                    required
                    aria-invalid={Boolean(errors.yearlyPrice)}
                  />
                </label>
                <label className="is-full">
                  Mô tả gói
                  <textarea
                    value={description}
                    onChange={(event) => setDescription(event.target.value)}
                    rows={3}
                  />
                </label>
              </div>
            </section>

            <section className="plan-profile-card">
              <h2>
                <SlidersHorizontal size={18} />
                Hạn mức tài nguyên &amp; tùy chỉnh tiện ích
              </h2>

              <div className="plan-profile-fields">
                <label>
                  Số chi nhánh mặc định
                  <input
                    type="number"
                    min={-1}
                    max={2147483647}
                    step={1}
                    required
                    value={quotas.maxBranches}
                    onChange={(event) =>
                      setQuotas({ ...quotas, maxBranches: Number(event.target.value) })
                    }
                    aria-invalid={Boolean(errors.maxBranches)}
                  />
                </label>
                <label>
                  Tài khoản nhân viên tối đa
                  <input
                    type="number"
                    min={-1}
                    max={2147483647}
                    step={1}
                    required
                    value={quotas.maxEmployees}
                    onChange={(event) =>
                      setQuotas({ ...quotas, maxEmployees: Number(event.target.value) })
                    }
                    aria-invalid={Boolean(errors.maxEmployees)}
                  />
                </label>
                <p className="plan-profile-hint is-full">
                  Nhập -1 nếu muốn không giới hạn số chi nhánh hoặc số nhân viên.
                </p>
              </div>

              {/* Tùy chỉnh quyền & tiện ích mua thêm riêng cho gói */}
              <div style={{ marginTop: 22, display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: '#0F172A' }}>
                  Tùy chỉnh tiện ích theo gói
                </div>

                {/* 1. Miễn phí quản lý nhân viên trong gói */}
                <div
                  role="checkbox"
                  aria-checked={Boolean(features.includeStaffManagement)}
                  tabIndex={0}
                  onClick={handleToggleIncludeStaff}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleToggleIncludeStaff();
                    }
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    padding: '12px 14px',
                    borderRadius: 10,
                    border: features.includeStaffManagement ? '1px solid #99F6E4' : '1px solid #E2E8F0',
                    backgroundColor: features.includeStaffManagement ? '#F0FDFA' : '#F8FAFC',
                    cursor: 'pointer',
                  }}
                >
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 700, color: '#0F172A' }}>
                      Miễn phí chức năng Quản lý nhân viên
                    </div>
                    <div style={{ fontSize: 12, color: '#64748B', marginTop: 2 }}>
                      Bao gồm sẵn chấm công, lịch làm việc và tính lương ngay trong gói này (không cần mua thêm).
                    </div>
                  </div>
                  <div
                    style={{
                      width: 22,
                      height: 22,
                      borderRadius: 6,
                      border: features.includeStaffManagement ? '1.5px solid #0F766E' : '1.5px solid #94A3B8',
                      backgroundColor: features.includeStaffManagement ? '#0F766E' : '#FFFFFF',
                      color: '#FFFFFF',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {features.includeStaffManagement && <Check size={14} strokeWidth={2.5} />}
                  </div>
                </div>

                {/* 2. Cho phép mua thêm tiện ích Quản lý nhân viên */}
                <div
                  style={{
                    padding: '12px 14px',
                    borderRadius: 10,
                    border: features.allowStaffManagementAddon ? '1px solid #99F6E4' : '1px solid #E2E8F0',
                    backgroundColor: features.includeStaffManagement
                      ? '#F1F5F9'
                      : features.allowStaffManagementAddon
                        ? '#F0FDFA'
                        : '#F8FAFC',
                    opacity: features.includeStaffManagement ? 0.65 : 1,
                  }}
                >
                  <div
                    role="checkbox"
                    aria-checked={Boolean(features.allowStaffManagementAddon)}
                    aria-disabled={Boolean(features.includeStaffManagement)}
                    tabIndex={features.includeStaffManagement ? -1 : 0}
                    onClick={handleToggleAllowStaffAddon}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleToggleAllowStaffAddon();
                      }
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 12,
                      cursor: features.includeStaffManagement ? 'not-allowed' : 'pointer',
                    }}
                  >
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 700, color: '#0F172A' }}>
                        Cho phép mua thêm tiện ích Quản lý nhân viên
                      </div>
                      <div style={{ fontSize: 12, color: '#64748B', marginTop: 2 }}>
                        {features.includeStaffManagement
                          ? 'Đã mở sẵn miễn phí trong gói này nên không cần bán thêm.'
                          : 'Khách dùng gói này có thể mua mở khóa riêng mục Nhân viên theo tháng.'}
                      </div>
                    </div>
                    <div
                      style={{
                        width: 22,
                        height: 22,
                        borderRadius: 6,
                        border: features.allowStaffManagementAddon ? '1.5px solid #0F766E' : '1.5px solid #94A3B8',
                        backgroundColor: features.allowStaffManagementAddon ? '#0F766E' : '#FFFFFF',
                        color: '#FFFFFF',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      {features.allowStaffManagementAddon && <Check size={14} strokeWidth={2.5} />}
                    </div>
                  </div>

                  {features.allowStaffManagementAddon && !features.includeStaffManagement && (
                    <div style={{ marginTop: 12, maxWidth: 280 }}>
                      <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#41546e' }}>
                        Giá tiện ích Quản lý nhân viên (đ/tháng)
                        <input
                          type="number"
                          min={0}
                          step={1000}
                          value={features.staffAddonMonthlyPrice ?? 100000}
                          onChange={(e) =>
                            setFeatures({
                              ...features,
                              staffAddonMonthlyPrice: Number(e.target.value) || 0,
                            })
                          }
                          style={{
                            display: 'block',
                            width: '100%',
                            marginTop: 6,
                            padding: '8px 12px',
                            borderRadius: 8,
                            border: '1px solid #cbd5e1',
                            fontFamily: 'JetBrains Mono, monospace',
                            fontSize: 13,
                          }}
                        />
                      </label>
                    </div>
                  )}
                </div>

                {/* 3. Cho phép mua thêm chi nhánh */}
                <div
                  style={{
                    padding: '12px 14px',
                    borderRadius: 10,
                    border: features.allowBranchAddon ? '1px solid #99F6E4' : '1px solid #E2E8F0',
                    backgroundColor: features.allowBranchAddon ? '#F0FDFA' : '#F8FAFC',
                  }}
                >
                  <div
                    role="checkbox"
                    aria-checked={Boolean(features.allowBranchAddon)}
                    tabIndex={0}
                    onClick={handleToggleAllowBranchAddon}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleToggleAllowBranchAddon();
                      }
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 12,
                      cursor: 'pointer',
                    }}
                  >
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 700, color: '#0F172A' }}>
                        Cho phép mua thêm chi nhánh
                      </div>
                      <div style={{ fontSize: 12, color: '#64748B', marginTop: 2 }}>
                        Cho phép cửa hàng mua mở rộng thêm số chi nhánh vượt hạn mức mặc định của gói.
                      </div>
                    </div>
                    <div
                      style={{
                        width: 22,
                        height: 22,
                        borderRadius: 6,
                        border: features.allowBranchAddon ? '1.5px solid #0F766E' : '1.5px solid #94A3B8',
                        backgroundColor: features.allowBranchAddon ? '#0F766E' : '#FFFFFF',
                        color: '#FFFFFF',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      {features.allowBranchAddon && <Check size={14} strokeWidth={2.5} />}
                    </div>
                  </div>

                  {features.allowBranchAddon && (
                    <div style={{ marginTop: 12, maxWidth: 280 }}>
                      <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#41546e' }}>
                        Giá mua thêm mỗi chi nhánh (đ/tháng)
                        <input
                          type="number"
                          min={0}
                          step={1000}
                          value={features.branchAddonMonthlyPrice ?? 80000}
                          onChange={(e) =>
                            setFeatures({
                              ...features,
                              branchAddonMonthlyPrice: Number(e.target.value) || 0,
                            })
                          }
                          style={{
                            display: 'block',
                            width: '100%',
                            marginTop: 6,
                            padding: '8px 12px',
                            borderRadius: 8,
                            border: '1px solid #cbd5e1',
                            fontFamily: 'JetBrains Mono, monospace',
                            fontSize: 13,
                          }}
                        />
                      </label>
                    </div>
                  )}
                </div>
              </div>

              <dl className="plan-profile-record">
                <div>
                  <dt>Ngày khởi tạo</dt>
                  <dd>{new Date(currentPlan.createdAt).toLocaleDateString('vi-VN')}</dd>
                </div>
                <div>
                  <dt>Mã định danh</dt>
                  <dd>{currentPlan.id}</dd>
                </div>
              </dl>
            </section>
          </div>
        </fieldset>
      </form>

      <div className="plan-profile-management">
        <PlanDangerZone
          plan={currentPlan}
          onDeleted={handleDeletePlan}
          onSwitchToInactive={async () => {
            if (isSubmitting) return;
            setIsSubmitting(true);
            try {
              const response = await planApi.toggleStatus(currentPlan.id);
              if (!response.success) throw new Error(response.message || 'Không thể đổi trạng thái gói.');
              let nextStatus: PlanStatus;
              if (typeof response.data === 'boolean') {
                nextStatus = response.data ? 'Active' : 'Inactive';
              } else {
                nextStatus = currentPlan.status === 'Active' ? 'Inactive' : 'Active';
              }
              setCurrentPlan({ ...currentPlan, status: nextStatus });
              setStatus(nextStatus);
              setToastMessage('Đã cập nhật trạng thái mở bán.');
            } catch (error) {
              setToastMessage(error instanceof Error ? error.message : 'Không thể đổi trạng thái gói.');
            } finally {
              setIsSubmitting(false);
            }
          }}
        />
      </div>

      <footer className="plan-profile-footer">
        <button
          type="button"
          className="admin-btn admin-btn-secondary admin-btn-square"
          onClick={handleReset}
          disabled={isSubmitting}
        >
          Hoàn tác thay đổi
        </button>
        <button
          type="submit"
          form="plan-detail-form"
          className="admin-btn admin-btn-primary admin-btn-square"
          disabled={isSubmitting}
        >
          <Save size={15} />
          {isSubmitting ? 'Đang lưu...' : 'Lưu thay đổi'}
        </button>
      </footer>
    </div>
  );
};

export default SubscriptionPlanDetailPage;
