import { useState, type FC } from "react";
import { Minus, Plus } from "lucide-react";
import { storeApi, type BranchAddonQuote } from "../api/storeApi";

interface BranchAddonModalProps {
  onClose: () => void;
  onPurchased: (amount: number) => void;
}

const formatMoney = (value: number) =>
  new Intl.NumberFormat("vi-VN").format(value);

export const BranchAddonModal: FC<BranchAddonModalProps> = ({
  onClose,
  onPurchased,
}) => {
  const [quantity, setQuantity] = useState(1);
  const [quote, setQuote] = useState<BranchAddonQuote | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const handleDecrease = () => {
    if (quantity <= 1) return;
    setQuantity(quantity - 1);
    setQuote(null);
  };

  const handleIncrease = () => {
    if (quantity >= 100) return;
    setQuantity(quantity + 1);
    setQuote(null);
  };

  const handleQuote = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await storeApi.getBranchAddonQuote(quantity);
      if (res.success && res.data) {
        setQuote(res.data);
      } else {
        setError(res.message || "Không thể tạo báo giá.");
      }
    } catch {
      setError("Chỉ Gói Pro còn hiệu lực mới mua thêm chi nhánh.");
    } finally {
      setBusy(false);
    }
  };

  const handlePurchase = async () => {
    if (!quote) return;
    setBusy(true);
    setError("");
    try {
      const res = await storeApi.purchaseBranchAddon(
        quantity,
        crypto.randomUUID(),
      );
      if (res.success && res.data) {
        onPurchased(res.data.total);
        onClose();
      } else {
        setError(res.message || "Thanh toán không thành công.");
      }
    } catch {
      setError("Số dư ví không đủ hoặc giao dịch không thể hoàn tất.");
    } finally {
      setBusy(false);
    }
  };

  let primaryLabel = "Xem báo giá";
  if (busy) {
    primaryLabel = "Đang xử lý...";
  } else if (quote) {
    primaryLabel = "Xác nhận thanh toán";
  }

  return (
    <div className="store-modal-backdrop" onClick={onClose}>
      <div
        className="store-modal-dialog"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 460,
          maxWidth: "calc(100vw - 32px)",
          borderRadius: 12,
          overflow: "hidden",
        }}
      >
        <main style={{ padding: 22 }}>
          <p style={{ margin: 0, color: "#475569", fontSize: 13 }}>
            80.000 đ/chi nhánh/tháng, tính theo thời gian còn lại của gói.
          </p>

          <div
            style={{
              marginTop: 18,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <strong>Số chi nhánh thêm</strong>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <button
                type="button"
                disabled={quantity === 1}
                onClick={handleDecrease}
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 8,
                  border: "1px solid #CBD5E1",
                  background: "#FFF",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: quantity === 1 ? "not-allowed" : "pointer",
                }}
              >
                <Minus size={15} />
              </button>
              <strong>{quantity}</strong>
              <button
                type="button"
                disabled={quantity === 100}
                onClick={handleIncrease}
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 8,
                  border: "1px solid var(--blue-primary, #0F766E)",
                  background: "#F0FDFA",
                  color: "var(--blue-primary, #0F766E)",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: quantity === 100 ? "not-allowed" : "pointer",
                }}
              >
                <Plus size={15} />
              </button>
            </div>
          </div>

          {quote && (
            <div
              style={{
                marginTop: 18,
                padding: 14,
                borderRadius: 8,
                background: "#F0FDFA",
                border: "1px solid #CCFBF1",
                fontSize: 13,
              }}
            >
              Tạm tính: {formatMoney(quote.subtotal)} đ
              <br />
              VAT: {formatMoney(quote.vat)} đ
              <br />
              <strong>Tổng thanh toán: {formatMoney(quote.total)} đ</strong>
            </div>
          )}

          {error && (
            <div style={{ marginTop: 12, color: "#DC2626", fontSize: 12 }}>
              {error}
            </div>
          )}
        </main>

        <footer
          style={{
            padding: "14px 22px",
            display: "flex",
            justifyContent: "flex-end",
            gap: 10,
            borderTop: "1px solid #E2E8F0",
            background: "#F8FAFC",
          }}
        >
          <button
            type="button"
            onClick={onClose}
            style={{
              padding: "9px 18px",
              borderRadius: 8,
              border: "1px solid #CBD5E1",
              background: "#FFF",
              color: "#334155",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={quote ? handlePurchase : handleQuote}
            style={{
              padding: "9px 18px",
              borderRadius: 8,
              border: 0,
              background: "var(--blue-primary, #0F766E)",
              color: "#FFF",
              fontWeight: 700,
              cursor: busy ? "not-allowed" : "pointer",
            }}
          >
            {primaryLabel}
          </button>
        </footer>
      </div>
    </div>
  );
};
