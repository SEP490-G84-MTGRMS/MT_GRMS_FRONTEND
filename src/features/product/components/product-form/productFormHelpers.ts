import type React from "react";

/** ĐVT "Khay/Tray" không dùng làm quy đổi cố định — giá khay = kg × PROCESSED lúc đóng khay. */
export const isTrayUnitName = (name?: string | null): boolean => {
  const n = (name || "").trim().toLowerCase();
  return n === "khay" || n === "tray" || n === "hộp khay" || n === "hop khay";
};

/**
 * Chuỗi quy đổi nhiều cấp:
 * 1 Thùng = 5 Lốc, 1 Lốc = 4 Hộp → lưu API conversionRate = 20 (về đơn vị cơ bản).
 */
export type FormUnitRow = {
  id: string;
  unitName: string;
  /** 1 đơn vị này = convertsToQty × đơn vị convertsToId */
  convertsToQty: number;
  convertsToId: string | null;
  barcode: string;
  costPrice: number;
  sellingPrice: number;
  sellingPriceDirty?: boolean;
  isBaseUnit: boolean;
  isPurchaseUnit: boolean;
};

export const newUnitRowId = () =>
  `uom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

export const createUnitRow = (partial?: Partial<FormUnitRow>): FormUnitRow => ({
  id: newUnitRowId(),
  unitName: "",
  convertsToQty: 1,
  convertsToId: null,
  barcode: "",
  costPrice: 0,
  sellingPrice: 0,
  sellingPriceDirty: false,
  isBaseUnit: false,
  isPurchaseUnit: false,
  ...partial,
});

export const formatQty = (n: number): string => {
  if (!Number.isFinite(n)) return "?";
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 1000) / 1000);
};

/** Tính hệ số về đơn vị cơ bản + nhãn chuỗi "1 Thùng = 5 Lốc = 20 Hộp". */
export const resolveUnitChain = (
  rowId: string,
  rows: FormUnitRow[],
): { rateToBase: number; pathLabel: string; error?: string } => {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const start = byId.get(rowId);
  if (!start)
    return { rateToBase: NaN, pathLabel: "", error: "Không tìm thấy đơn vị" };

  if (start.isBaseUnit) {
    const name = start.unitName.trim() || "cơ bản";
    return { rateToBase: 1, pathLabel: `1 ${name}` };
  }

  let rate = 1;
  let current: FormUnitRow | undefined = start;
  const segments: string[] = [`1 ${start.unitName.trim() || "?"}`];
  const visited = new Set<string>();

  while (current && !current.isBaseUnit) {
    if (visited.has(current.id)) {
      return {
        rateToBase: NaN,
        pathLabel: "",
        error: "Chuỗi quy đổi bị vòng lặp",
      };
    }
    visited.add(current.id);

    const qty = Number(current.convertsToQty);
    if (!qty || qty <= 0) {
      return {
        rateToBase: NaN,
        pathLabel: "",
        error: "Số lượng quy đổi phải > 0",
      };
    }
    if (!current.convertsToId) {
      return {
        rateToBase: NaN,
        pathLabel: "",
        error: "Chưa chọn đơn vị quy về",
      };
    }
    const next = byId.get(current.convertsToId);
    if (!next) {
      return {
        rateToBase: NaN,
        pathLabel: "",
        error: "Đơn vị quy về không tồn tại",
      };
    }

    rate *= qty;
    segments.push(`${formatQty(rate)} ${next.unitName.trim() || "?"}`);
    current = next;
  }

  if (!current?.isBaseUnit) {
    return {
      rateToBase: NaN,
      pathLabel: "",
      error: "Chuỗi quy đổi chưa tới đơn vị cơ bản",
    };
  }

  return { rateToBase: rate, pathLabel: segments.join(" = ") };
};

export const sectionCardStyle: React.CSSProperties = {
  border: "1px solid #E2E8F0",
  borderRadius: 10,
  padding: "18px 20px",
  backgroundColor: "#FFFFFF",
  boxShadow: "0 1px 3px rgba(0, 0, 0, 0.02)",
};

export const sectionTitleStyle: React.CSSProperties = {
  fontSize: 14,
  fontWeight: 700,
  color: "#0F172A",
  margin: "0 0 12px 0",
  paddingBottom: 8,
  borderBottom: "1px solid #F1F5F9",
};

export const thStyle: React.CSSProperties = {
  padding: "10px 10px",
  fontWeight: 600,
  fontSize: 12.5,
  whiteSpace: "nowrap",
};

export const tdStyle: React.CSSProperties = { padding: "8px 10px" };

export type InitialLotRow = {
  id: string;
  expiryDate: string;
  quantity: string;
};

export const createInitialLotRow = (
  partial?: Partial<InitialLotRow>,
): InitialLotRow => ({
  id: `lot-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  expiryDate: "",
  quantity: "0",
  ...partial,
});

export const cellInputStyle: React.CSSProperties = {
  height: 34,
  padding: "6px 10px",
  fontSize: 13,
  borderRadius: 8,
};

export const errorBorderStyle: React.CSSProperties = {
  borderColor: "#EF4444",
  boxShadow: "0 0 0 2px rgba(239, 68, 68, 0.12)",
};

export const cellErrorStyle: React.CSSProperties = {
  color: "#DC2626",
  fontSize: 11,
  marginTop: 3,
};

export const cellWarnStyle: React.CSSProperties = {
  color: "#B45309",
  fontSize: 11,
  marginTop: 3,
  fontWeight: 600,
};

export const toggleRowStyle: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 16,
  padding: "10px 0",
  borderBottom: "1px solid #F1F5F9",
};

export const toggleTitleStyle: React.CSSProperties = {
  fontSize: 13.5,
  fontWeight: 600,
  color: "#0F172A",
};

export const toggleHintStyle: React.CSSProperties = {
  fontSize: 12,
  color: "#64748B",
  marginTop: 2,
  lineHeight: 1.45,
};
