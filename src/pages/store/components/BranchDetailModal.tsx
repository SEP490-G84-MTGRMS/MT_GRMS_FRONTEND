// src/pages/store/components/BranchDetailModal.tsx
import { useState, useEffect, type FC, type FormEvent } from "react";
import { Loader2, X } from "lucide-react";
import { AdminToast } from "../../../features/admin/components/common/AdminToast";
import {
  branchManagementApi,
  type BranchDetailResponse,
  type BranchItemResponse,
  type UpdateBranchPayload,
} from "../api/branchManagementApi";

interface BranchDetailModalProps {
  branch: BranchItemResponse;
  isOnlyBranch: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export const BranchDetailModal: FC<BranchDetailModalProps> = ({
  branch,
  isOnlyBranch,
  onClose,
  onSuccess,
}) => {
  const [detail, setDetail] = useState<BranchDetailResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Form input states
  const [name, setName] = useState<string>(branch.name || "");
  const [address, setAddress] = useState<string>(branch.address || "");
  const [phone, setPhone] = useState<string>(branch.phone || "");
  const [email, setEmail] = useState<string>(branch.email || "");
  const [headquarterSelected, setIsHeadquarter] = useState<boolean>(
    Boolean(branch.isHeadquarter),
  );
  const isHeadquarter = isOnlyBranch || headquarterSelected;

  // Submission & feedback states
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [saveSuccess, setSaveSuccess] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isNameInvalid, setIsNameInvalid] = useState(false);
  const [isPhoneInvalid, setIsPhoneInvalid] = useState(false);
  const [isEmailInvalid, setIsEmailInvalid] = useState(false);

  useEffect(() => {
    let isMounted = true;
    const fetchDetail = async () => {
      setIsLoading(true);
      try {
        const res = await branchManagementApi.getBranchDetail(branch.id);
        if (res.success && res.data && isMounted) {
          const d = res.data;
          setDetail(d);
          // Đồng bộ các trường input từ dữ liệu chi tiết
          setName(d.name || branch.name);
          setAddress(d.address || branch.address);
          setPhone(d.phone || branch.phone || "");
          setEmail(d.email || branch.email || "");
          setIsHeadquarter(Boolean(d.isHeadquarter ?? branch.isHeadquarter));
        } else if (isMounted) {
          // Fallback an toàn nếu API detail trả dữ liệu khác
          setName(branch.name);
          setAddress(branch.address || "");
          setPhone(branch.phone || "");
          setEmail(branch.email || "");
          setIsHeadquarter(Boolean(branch.isHeadquarter));
        }
      } catch (err) {
        console.error("Failed to load branch detail:", err);
        // Fallback an toàn nếu gặp lỗi mạng
        if (isMounted) {
          setName(branch.name);
          setAddress(branch.address || "");
          setPhone(branch.phone || "");
          setEmail(branch.email || "");
          setIsHeadquarter(Boolean(branch.isHeadquarter));
        }
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    fetchDetail();
    return () => {
      isMounted = false;
    };
  }, [branch]);

  const handleSave = async (e?: FormEvent) => {
    if (e) e.preventDefault();

    const trimmedName = name.trim();
    const trimmedAddress = address.trim();
    const hotline = phone.trim();
    const contactEmail = email.trim();
    const existingManager = (detail?.managerName || branch.managerName || "").trim();

    if (trimmedName.length < 2) {
      setIsNameInvalid(true);
      setErrorMessage("Tên chi nhánh phải có ít nhất 2 ký tự.");
      return;
    }
    if (trimmedName.length > 150) {
      setIsNameInvalid(true);
      setErrorMessage("Tên chi nhánh không được vượt quá 150 ký tự.");
      return;
    }
    if (trimmedAddress.length > 255) {
      setErrorMessage("Địa chỉ chi nhánh không được vượt quá 255 ký tự.");
      return;
    }

    if (hotline && !/^(03|05|07|08|09)[0-9]{8}$/.test(hotline)) {
      setIsPhoneInvalid(true);
      setErrorMessage(
        "Số điện thoại phải gồm đúng 10 chữ số hợp lệ tại Việt Nam (bắt đầu bằng 03, 05, 07, 08 hoặc 09).",
      );
      return;
    }

    const emailPattern =
      /^[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*@(?:[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?\.)+[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?$/;
    if (
      contactEmail &&
      (contactEmail.length > 150 || !emailPattern.test(contactEmail))
    ) {
      setIsEmailInvalid(true);
      setErrorMessage("Email phải đúng định dạng và không vượt quá 150 ký tự.");
      return;
    }

    setIsSaving(true);
    setErrorMessage(null);
    setSaveSuccess(false);

    try {
      const payload: UpdateBranchPayload = {
        name: trimmedName,
        address: trimmedAddress || undefined,
        phone: hotline || undefined,
        email: contactEmail || undefined,
        managerName: existingManager || undefined,
        isHeadquarter,
      };

      const res = await branchManagementApi.updateBranch(branch.id, payload);
      if (res.success) {
        setSaveSuccess(true);

        // Update local detail state
        if (detail) {
          setDetail({
            ...detail,
            name: name.trim(),
            address: address.trim(),
            phone: phone.trim(),
            email: email.trim(),
            isHeadquarter,
          });
        }

        // Notify parent to refresh branch list & quota
        onSuccess?.();

        // Auto clear success indicator after 3.5 seconds
        setTimeout(() => {
          setSaveSuccess(false);
        }, 3500);
      } else {
        setErrorMessage(res.message || "Không thể lưu thay đổi chi nhánh.");
      }
    } catch (err: unknown) {
      console.error("Update branch error:", err);
      const anyErr = err as {
        response?: { data?: { message?: string } };
        message?: string;
      };
      const msg =
        anyErr?.response?.data?.message ||
        anyErr?.message ||
        "Lỗi khi lưu thông tin chi nhánh.";
      setErrorMessage(msg);
    } finally {
      setIsSaving(false);
    }
  };

  const formatDate = (isoString?: string) => {
    if (!isoString) return "Chưa có";
    try {
      const d = new Date(isoString);
      return d.toLocaleDateString("vi-VN", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      });
    } catch {
      return isoString;
    }
  };

  const isActive = (detail?.status || branch.status).toLowerCase() === "active";

  return (
    <div
      className="store-modal-backdrop"
      onClick={isSaving ? undefined : onClose}
    >
      <form
        className="store-modal-dialog branch-detail-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="branch-detail-title"
        onClick={(event) => event.stopPropagation()}
        onSubmit={handleSave}
      >
        <header className="store-modal-header">
          <div>
            <h2 className="store-modal-title" id="branch-detail-title">
              {detail?.name ?? branch.name}
            </h2>
            <div className="branch-detail-badges">
              <span>{detail?.code ?? branch.code}</span>
              {isHeadquarter && <span>Trụ sở chính</span>}
              <span>{isActive ? "Đang hoạt động" : "Tạm ngưng"}</span>
            </div>
          </div>
          <button
            className="branch-detail-close"
            type="button"
            aria-label="Đóng"
            onClick={onClose}
            disabled={isSaving}
          >
            <X size={20} aria-hidden="true" />
          </button>
        </header>

        <div className="store-modal-body">
          {isLoading ? (
            <p className="branch-detail-loading" role="status">
              <Loader2 size={18} className="animate-spin" aria-hidden="true" />
              Đang tải thông tin chi nhánh...
            </p>
          ) : (
            <>
              <section aria-labelledby="branch-detail-info">
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 12,
                    marginBottom: 12,
                  }}
                >
                  <h3 id="branch-detail-info" style={{ margin: 0 }}>
                    Thông tin chi nhánh
                  </h3>
                  <p className="branch-detail-created" style={{ margin: 0 }}>
                    Ngày tạo: {formatDate(detail?.createdAt || branch.createdAt)}
                  </p>
                </div>
                <div className="branch-detail-fields">
                  <label>
                    <span>
                      Tên chi nhánh{" "}
                      <span className="branch-detail-required">*</span>
                    </span>
                    <input
                      value={name}
                      maxLength={150}
                      aria-invalid={isNameInvalid || undefined}
                      onChange={(event) => {
                        setName(event.target.value);
                        if (
                          isNameInvalid &&
                          event.target.value.trim().length >= 2
                        ) {
                          setIsNameInvalid(false);
                          setErrorMessage(null);
                        }
                      }}
                      placeholder="Nhập tên chi nhánh"
                    />
                  </label>
                  <label>
                    <span>Mã chi nhánh</span>
                    <input value={detail?.code ?? branch.code} disabled />
                  </label>
                  <label className="branch-detail-address">
                    <span>Địa chỉ hoạt động </span>
                    <input
                      value={address}
                      maxLength={255}
                      onChange={(event) => setAddress(event.target.value)}
                      placeholder="Số nhà, tên đường, phường/xã, tỉnh/thành phố"
                    />
                  </label>
                  <label>
                    <span>Số điện thoại hotline</span>
                    <input
                      type="tel"
                      value={phone}
                      maxLength={10}
                      placeholder="VD: 0912345678"
                      aria-invalid={isPhoneInvalid || undefined}
                      onChange={(event) => {
                        setPhone(event.target.value);
                        if (isPhoneInvalid) {
                          setIsPhoneInvalid(false);
                          setErrorMessage(null);
                        }
                      }}
                    />
                  </label>
                  <label>
                    <span>Email liên hệ</span>
                    <input
                      inputMode="email"
                      value={email}
                      maxLength={150}
                      aria-invalid={isEmailInvalid || undefined}
                      onChange={(event) => {
                        setEmail(event.target.value);
                        if (isEmailInvalid) {
                          setIsEmailInvalid(false);
                          setErrorMessage(null);
                        }
                      }}
                    />
                  </label>
                  <label className="branch-detail-headquarter">
                    <input
                      type="checkbox"
                      checked={isHeadquarter}
                      disabled={isOnlyBranch}
                      onChange={(event) =>
                        setIsHeadquarter(event.target.checked)
                      }
                    />
                    {isOnlyBranch
                      ? "Trụ sở chính (chi nhánh duy nhất)"
                      : "Đặt làm trụ sở chính"}
                  </label>
                </div>
              </section>
            </>
          )}
        </div>

        <footer className="store-modal-footer">
          <button
            className="store-btn-secondary"
            type="button"
            onClick={onClose}
            disabled={isSaving}
          >
            Đóng
          </button>
          <button
            className="store-btn-primary branch-detail-save"
            type="submit"
            disabled={isLoading || isSaving}
          >
            {isSaving ? "Đang lưu..." : "Lưu thay đổi"}
          </button>
        </footer>
        <AdminToast
          toast={
            errorMessage
              ? {
                  id: "branch-detail-error",
                  message: errorMessage,
                  type: "error",
                }
              : saveSuccess
                ? {
                    id: "branch-detail-success",
                    message: "Đã lưu thông tin chi nhánh.",
                    type: "success",
                  }
                : null
          }
          onClose={() => {
            setErrorMessage(null);
            setSaveSuccess(false);
          }}
        />
      </form>
    </div>
  );
};
