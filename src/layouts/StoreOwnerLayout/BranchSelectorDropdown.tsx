// src/layouts/StoreOwnerLayout/BranchSelectorDropdown.tsx
import { useState, useEffect, useRef, type FC } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronDown, Check, Settings } from "lucide-react";
import {
  BRANCHES_UPDATED_EVENT,
  type BranchesUpdatedEventDetail,
} from "../../pages/store/api/branchManagementApi";
import {
  useActiveBranchStore,
  type ActiveBranchOption,
} from "../../stores/useActiveBranchStore";

export type BranchOption = ActiveBranchOption;

const EMPTY_BRANCH_PLACEHOLDER: BranchOption = {
  id: "",
  code: "",
  name: "Đang tải chi nhánh…",
};

export const BranchSelectorDropdown: FC = () => {
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  const branches = useActiveBranchStore((s) => s.branches);
  const activeBranch = useActiveBranchStore((s) => s.activeBranch);
  const fetchBranches = useActiveBranchStore((s) => s.fetchBranches);
  const selectBranch = useActiveBranchStore((s) => s.selectBranch);
  const applyBranchesUpdatedEvent = useActiveBranchStore(
    (s) => s.applyBranchesUpdatedEvent,
  );
  const selectedBranch = activeBranch ?? EMPTY_BRANCH_PLACEHOLDER;

  const dropdownRef = useRef<HTMLDivElement | null>(null);

  // 1. Tải danh sách chi nhánh ban đầu & lắng nghe sự kiện cập nhật chi nhánh toàn cục
  useEffect(() => {
    void fetchBranches();

    const handleBranchesUpdated = (event: Event) => {
      const customEvent = event as CustomEvent<BranchesUpdatedEventDetail>;
      applyBranchesUpdatedEvent(customEvent.detail);
    };

    window.addEventListener(BRANCHES_UPDATED_EVENT, handleBranchesUpdated);
    return () => {
      window.removeEventListener(BRANCHES_UPDATED_EVENT, handleBranchesUpdated);
    };
  }, [fetchBranches, applyBranchesUpdatedEvent]);

  // 2. Click outside để đóng dropdown
  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  // 3. Chọn chi nhánh (lưu vào sessionStorage theo tab qua useActiveBranchStore)
  const handleSelectBranch = (branch: BranchOption) => {
    selectBranch(branch);
    setIsOpen(false);
  };

  // 1. Trường hợp chưa có chi nhánh nào: Nút dẫn đến trang tạo chi nhánh, không có dropdown
  if (branches.length === 0) {
    return (
      <button
        type="button"
        onClick={() => navigate("/store-owner/subscriptions?tab=branches")}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 6,
          backgroundColor: "rgba(255, 255, 255, 0.14)",
          border: "1px dashed rgba(255, 255, 255, 0.35)",
          borderRadius: "var(--radius-pill, 9999px)",
          padding: "5px 14px",
          color: "#ffffff",
          fontSize: 12,
          fontWeight: 600,
          cursor: "pointer",
          transition: "all 0.15s ease",
          boxSizing: "border-box",
          whiteSpace: "nowrap",
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.backgroundColor = "rgba(255, 255, 255, 0.22)";
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.backgroundColor = "rgba(255, 255, 255, 0.14)";
        }}
        title="Cửa hàng chưa có chi nhánh. Bấm để tạo chi nhánh mới."
      >
        <span>Chưa có chi nhánh</span>
      </button>
    );
  }

  // 2. Trường hợp chỉ có 1 chi nhánh (Gói thường 1 chi nhánh): Hiển thị tên chi nhánh, KHÔNG CÓ DROPDOWN
  if (branches.length === 1) {
    return (
      <div
        style={{
          display: "inline-flex",
          alignItems: "center",
          backgroundColor: "rgba(0, 0, 0, 0.22)",
          border: "1px solid rgba(255, 255, 255, 0.25)",
          borderRadius: "var(--radius-pill, 9999px)",
          padding: "6px 14px",
          color: "#ffffff",
          fontSize: 13,
          fontWeight: 600,
          boxSizing: "border-box",
          whiteSpace: "nowrap",
          maxWidth: 280,
        }}
        title={`Chi nhánh hoạt động: ${branches[0].name}${branches[0].address ? ` (${branches[0].address})` : ""}`}
      >
        <span
          style={{
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {branches[0].name}
        </span>
      </div>
    );
  }

  // 3. Trường hợp có từ 2 chi nhánh trở lên: Có dropdown chọn từng chi nhánh hoặc Toàn hệ thống
  return (
    <div
      ref={dropdownRef}
      style={{
        position: "relative",
        display: "inline-flex",
        alignItems: "center",
      }}
    >
      {/* Nút bấm trên Header (không có icon và không có mã, chỉ tên và mũi tên) */}
      <button
        type="button"
        onClick={() => {
          setIsOpen((prev) => {
            const next = !prev;
            if (next) {
              fetchBranches();
            }
            return next;
          });
        }}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 6,
          backgroundColor: isOpen
            ? "rgba(0, 0, 0, 0.32)"
            : "rgba(0, 0, 0, 0.22)",
          border: "1px solid rgba(255, 255, 255, 0.25)",
          borderRadius: "var(--radius-pill, 9999px)",
          padding: "6px 14px",
          color: "#ffffff",
          fontSize: 13,
          fontWeight: 600,
          cursor: "pointer",
          transition: "all 0.15s ease",
          boxSizing: "border-box",
          whiteSpace: "nowrap",
          maxWidth: 280,
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.backgroundColor = "rgba(255, 255, 255, 0.18)";
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.backgroundColor = isOpen
            ? "rgba(0, 0, 0, 0.32)"
            : "rgba(0, 0, 0, 0.22)";
        }}
        title={`Chi nhánh làm việc hiện tại: ${selectedBranch.name}`}
        aria-haspopup="true"
        aria-expanded={isOpen}
      >
        <span
          style={{
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {selectedBranch.name}
        </span>
        <ChevronDown
          size={14}
          color="#ffffff"
          strokeWidth={2}
          style={{
            flexShrink: 0,
            transform: isOpen ? "rotate(180deg)" : "rotate(0deg)",
            transition: "transform 0.2s ease",
          }}
        />
      </button>

      {/* Menu thả xuống (Dropdown Card) */}
      {isOpen && (
        <div
          style={{
            position: "absolute",
            top: "calc(100% + 8px)",
            right: 0,
            width: 300,
            backgroundColor: "#ffffff",
            borderRadius: 14,
            boxShadow:
              "0 12px 32px rgba(0, 30, 90, 0.18), 0 4px 12px rgba(0, 0, 0, 0.08)",
            border: "1px solid #EDF2F9",
            zIndex: 1000,
            overflow: "hidden",
            display: "flex",
            flexDirection: "column",
            animation: "fadeInMenu 0.15s ease-out",
          }}
        >
          {/* Header */}
          <div
            style={{
              padding: "12px 16px",
              backgroundColor: "#F8FAFC",
              borderBottom: "1px solid #EDF2F9",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <span
              style={{
                fontSize: 11,
                fontWeight: 700,
                textTransform: "uppercase",
                color: "#64748B",
                letterSpacing: "0.04em",
              }}
            >
              Chi nhánh thao tác
            </span>
            <span
              style={{
                fontSize: 11,
                fontWeight: 600,
                color: "#475569",
                backgroundColor: "#E2E8F0",
                padding: "2px 8px",
                borderRadius: 6,
              }}
            >
              {branches.length} chi nhánh
            </span>
          </div>

          {/* Danh sách các chi nhánh */}
          <div
            style={{
              maxHeight: 280,
              overflowY: "auto",
              padding: "6px 8px",
              display: "flex",
              flexDirection: "column",
              gap: 4,
            }}
          >
            {/* Từng chi nhánh cụ thể (Bỏ icon và bỏ mã chi nhánh, chỉ hiển thị tên & địa chỉ) */}
            {branches.length === 0 ? (
              <div
                style={{
                  padding: "14px 12px",
                  textAlign: "center",
                  color: "#64748B",
                  fontSize: 12,
                  fontStyle: "italic",
                }}
              >
                Chưa có chi nhánh nào
              </div>
            ) : (
              branches.map((b) => {
                const isSelected = selectedBranch.id === b.id;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => handleSelectBranch(b)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      padding: "9px 12px",
                      borderRadius: 8,
                      border: "none",
                      backgroundColor: isSelected ? "#F0FDF4" : "transparent",
                      cursor: "pointer",
                      textAlign: "left",
                      transition: "background-color 0.12s ease",
                      width: "100%",
                    }}
                    onMouseEnter={(e) => {
                      if (!isSelected) {
                        e.currentTarget.style.backgroundColor = "#F8FAFC";
                      }
                    }}
                    onMouseLeave={(e) => {
                      if (!isSelected) {
                        e.currentTarget.style.backgroundColor = "transparent";
                      }
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        minWidth: 0,
                      }}
                    >
                      <span
                        style={{
                          fontSize: 13,
                          fontWeight: isSelected ? 700 : 600,
                          color: isSelected ? "#15803D" : "#0F172A",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {b.name}
                      </span>
                      {b.address && (
                        <span
                          style={{
                            fontSize: 11,
                            color: "#64748B",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                            marginTop: 2,
                          }}
                        >
                          {b.address}
                        </span>
                      )}
                    </div>
                    {isSelected && (
                      <Check
                        size={16}
                        color="#15803D"
                        strokeWidth={2.5}
                        style={{ flexShrink: 0, marginLeft: 8 }}
                      />
                    )}
                  </button>
                );
              })
            )}
          </div>

          {/* Footer: Liên kết nhanh đến trang Quản lý chi nhánh */}
          <div
            style={{
              padding: "10px 16px",
              backgroundColor: "#F8FAFC",
              borderTop: "1px solid #EDF2F9",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                navigate("/store-owner/subscriptions?tab=branches");
              }}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                background: "none",
                border: "none",
                color: "var(--blue-primary, #0066FF)",
                fontSize: 12.5,
                fontWeight: 600,
                cursor: "pointer",
                padding: 0,
              }}
            >
              <Settings size={14} />
              <span>Thiết lập & Thêm chi nhánh</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
