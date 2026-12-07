import React from "react";
import { Plus, Trash2 } from "lucide-react";
import {
  type InitialLotRow,
  sectionCardStyle,
  sectionTitleStyle,
  toggleRowStyle,
  toggleTitleStyle,
  errorBorderStyle,
  cellErrorStyle,
} from "./productFormHelpers";

export const ToggleSwitch: React.FC<{
  checked: boolean;
  disabled?: boolean;
  label?: string;
  onChange: (next: boolean) => void;
}> = ({ checked, disabled, label, onChange }) => (
  <button
    type="button"
    role="switch"
    aria-label={label}
    aria-checked={checked}
    disabled={disabled}
    onClick={() => onChange(!checked)}
    style={{
      position: "relative",
      width: 40,
      height: 22,
      flexShrink: 0,
      borderRadius: 6,
      border: "none",
      padding: 0,
      background: checked ? "#0D9488" : "#CBD5E1",
      opacity: disabled ? 0.55 : 1,
      cursor: disabled ? "not-allowed" : "pointer",
      transition: "background 0.15s ease",
    }}
  >
    <span
      style={{
        position: "absolute",
        top: 3,
        left: checked ? 21 : 3,
        width: 16,
        height: 16,
        borderRadius: 4,
        background: "#FFFFFF",
        boxShadow: "0 1px 2px rgba(0,0,0,0.2)",
        transition: "left 0.15s ease",
      }}
    />
  </button>
);

const getLocalTodayIso = (): string => {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

const openNativeDatePicker = (input: HTMLInputElement) => {
  try {
    (input as HTMLInputElement & { showPicker?: () => void }).showPicker?.();
  } catch {
    // Ignore when browser blocks programmatic picker outside direct gesture
  }
};

const sanitizeNonNegativeQty = (raw: string, allowDecimal: boolean): string => {
  const cleaned = allowDecimal
    ? raw.replace(/[^0-9.]/g, "").replace(/(\..*)\./g, "$1")
    : raw.replace(/[^0-9]/g, "");
  if (cleaned === "") return "";
  if (!allowDecimal) {
    return cleaned.replace(/^0+(?=\d)/, "");
  }
  return cleaned.replace(/^0+(?=\d)/, "");
};

const handleNonNegativeKeyDown = (
  e: React.KeyboardEvent<HTMLInputElement>,
  allowDecimal: boolean,
) => {
  const blocked = allowDecimal
    ? ["-", "+", "e", "E"]
    : ["-", "+", "e", "E", ".", ","];
  if (blocked.includes(e.key)) {
    e.preventDefault();
  }
};

interface ProductInventoryAndNotesSectionProps {
  hasBatches: boolean;
  onHasBatchesChange: (next: boolean) => void;
  isEditing?: boolean;
  baseUnitName?: string;
  initialStock?: string;
  onInitialStockChange?: (next: string) => void;
  initialLots?: InitialLotRow[];
  onAddInitialLot?: () => void;
  onUpdateInitialLot?: (
    id: string,
    field: "expiryDate" | "quantity",
    value: string,
  ) => void;
  onRemoveInitialLot?: (id: string) => void;
  initialStockError?: string | null;
  nearExpiryThresholdDays: string;
  onNearExpiryThresholdDaysChange: (next: string) => void;
  isRawMaterial: boolean;
  onIsRawMaterialChange: (next: boolean) => void;
  sellRawByWeight: boolean;
  onSellRawByWeightChange: (next: boolean) => void;
  description: string;
  onDescriptionChange: (next: string) => void;
  descriptionError?: string | null;
  isSubmitting: boolean;
}

export const ProductInventoryAndNotesSection: React.FC<
  ProductInventoryAndNotesSectionProps
> = ({
  hasBatches,
  onHasBatchesChange,
  isEditing = false,
  baseUnitName = "",
  initialStock = "0",
  onInitialStockChange,
  initialLots = [],
  onAddInitialLot,
  onUpdateInitialLot,
  onRemoveInitialLot,
  initialStockError,
  nearExpiryThresholdDays,
  onNearExpiryThresholdDaysChange,
  isRawMaterial,
  onIsRawMaterialChange,
  sellRawByWeight,
  onSellRawByWeightChange,
  description,
  onDescriptionChange,
  descriptionError,
  isSubmitting,
}) => (
  <>
    {/* 3. BÁN & TỒN KHO */}
    <div style={sectionCardStyle}>
      <h4 style={sectionTitleStyle}>3. Bán &amp; tồn kho</h4>

      <div style={{ display: "flex", flexDirection: "column" }}>
        <div style={toggleRowStyle}>
          <div style={toggleTitleStyle}>
            Quản lý theo lô &amp; hạn sử dụng (FEFO)
          </div>
          <ToggleSwitch
            label="Quản lý theo lô & hạn sử dụng (FEFO)"
            checked={hasBatches}
            onChange={onHasBatchesChange}
          />
        </div>

        {!isEditing && (
          <div
            style={{
              ...toggleRowStyle,
              flexDirection: "column",
              alignItems: "stretch",
              gap: 10,
            }}
          >
            {!hasBatches ? (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                  flexWrap: "wrap",
                }}
              >
                <div style={toggleTitleStyle}>Tồn kho ban đầu</div>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <label
                    style={{
                      fontSize: 12.5,
                      fontWeight: 600,
                      color: "#475569",
                      whiteSpace: "nowrap",
                    }}
                  >
                    Số lượng:
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={sellRawByWeight ? "any" : 1}
                    className="filter-input"
                    placeholder="0"
                    value={initialStock}
                    disabled={isSubmitting}
                    onKeyDown={(e) =>
                      handleNonNegativeKeyDown(e, sellRawByWeight)
                    }
                    onChange={(e) =>
                      onInitialStockChange?.(
                        sanitizeNonNegativeQty(e.target.value, sellRawByWeight),
                      )
                    }
                    onBlur={() => {
                      const n = Number(initialStock);
                      if (
                        initialStock.trim() === "" ||
                        !Number.isFinite(n) ||
                        n < 0
                      ) {
                        onInitialStockChange?.("0");
                      }
                    }}
                    style={{
                      width: 110,
                      height: 36,
                      borderRadius: 8,
                      textAlign: "right",
                      fontWeight: 600,
                      ...(initialStockError ? errorBorderStyle : {}),
                    }}
                  />
                  {baseUnitName.trim() && (
                    <span
                      style={{
                        fontSize: 12.5,
                        fontWeight: 600,
                        color: "#64748B",
                      }}
                    >
                      {baseUnitName.trim()}
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 12,
                    flexWrap: "wrap",
                  }}
                >
                  <div style={toggleTitleStyle}>
                    Tồn kho ban đầu theo lô HSD
                  </div>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => onAddInitialLot?.()}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 4,
                      height: 32,
                      padding: "0 12px",
                      borderRadius: 8,
                      border: "1px solid #0D9488",
                      background: "#F0FDFA",
                      color: "#0F766E",
                      fontSize: 12.5,
                      fontWeight: 700,
                      cursor: isSubmitting ? "not-allowed" : "pointer",
                      whiteSpace: "nowrap",
                    }}
                  >
                    <Plus size={14} />
                    <span>Thêm lô</span>
                  </button>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {(() => {
                    const todayIso = getLocalTodayIso();
                    return initialLots.map((lot, idx) => {
                    const qtyNum = Number(lot.quantity);
                    const trimmedExpiry = lot.expiryDate.trim();
                    const isPastExpiry =
                      Boolean(trimmedExpiry) && trimmedExpiry < todayIso;
                    const isDuplicateExpiry =
                      Boolean(trimmedExpiry) &&
                      initialLots.some(
                        (other) =>
                          other.id !== lot.id &&
                          other.expiryDate.trim() === trimmedExpiry,
                      );
                    const missingExpiry =
                      Boolean(initialStockError) && !trimmedExpiry;
                    const invalidExpiry =
                      missingExpiry || isPastExpiry || isDuplicateExpiry;
                    const invalidQty =
                      Boolean(initialStockError) &&
                      (!Number.isFinite(qtyNum) ||
                        qtyNum < 0 ||
                        (trimmedExpiry !== "" && qtyNum <= 0));

                    return (
                      <div
                        key={lot.id}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 10,
                          flexWrap: "wrap",
                          padding: "8px 12px",
                          background: "#F8FAFC",
                          border: "1px solid #E2E8F0",
                          borderRadius: 8,
                        }}
                      >
                        <span
                          style={{
                            fontSize: 12,
                            fontWeight: 700,
                            color: "#64748B",
                            minWidth: 44,
                          }}
                        >
                          Lô {idx + 1}
                        </span>

                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 6,
                          }}
                        >
                          <label
                            style={{
                              fontSize: 12.5,
                              fontWeight: 600,
                              color: "#475569",
                              whiteSpace: "nowrap",
                            }}
                          >
                            HSD:
                          </label>
                          <input
                            type="date"
                            min={todayIso}
                            className="filter-input"
                            value={lot.expiryDate}
                            disabled={isSubmitting}
                            onClick={(e) => {
                              if (!isSubmitting) {
                                openNativeDatePicker(e.currentTarget);
                              }
                            }}
                            onChange={(e) =>
                              onUpdateInitialLot?.(
                                lot.id,
                                "expiryDate",
                                e.target.value,
                              )
                            }
                            style={{
                              width: 155,
                              height: 34,
                              borderRadius: 8,
                              fontWeight: 600,
                              cursor: isSubmitting ? "not-allowed" : "pointer",
                              ...(invalidExpiry ? errorBorderStyle : {}),
                            }}
                          />
                        </div>

                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 6,
                          }}
                        >
                          <label
                            style={{
                              fontSize: 12.5,
                              fontWeight: 600,
                              color: "#475569",
                              whiteSpace: "nowrap",
                            }}
                          >
                            Số lượng:
                          </label>
                          <input
                            type="number"
                            min={0}
                            step={sellRawByWeight ? "any" : 1}
                            className="filter-input"
                            placeholder="0"
                            value={lot.quantity}
                            disabled={isSubmitting}
                            onKeyDown={(e) =>
                              handleNonNegativeKeyDown(e, sellRawByWeight)
                            }
                            onChange={(e) =>
                              onUpdateInitialLot?.(
                                lot.id,
                                "quantity",
                                sanitizeNonNegativeQty(
                                  e.target.value,
                                  sellRawByWeight,
                                ),
                              )
                            }
                            onBlur={() => {
                              const n = Number(lot.quantity);
                              if (
                                lot.quantity.trim() === "" ||
                                !Number.isFinite(n) ||
                                n < 0
                              ) {
                                onUpdateInitialLot?.(lot.id, "quantity", "0");
                              }
                            }}
                            style={{
                              width: 105,
                              height: 34,
                              borderRadius: 8,
                              textAlign: "right",
                              fontWeight: 600,
                              ...(invalidQty ? errorBorderStyle : {}),
                            }}
                          />
                          {baseUnitName.trim() && (
                            <span
                              style={{
                                fontSize: 12.5,
                                fontWeight: 600,
                                color: "#64748B",
                              }}
                            >
                              {baseUnitName.trim()}
                            </span>
                          )}
                        </div>

                        {initialLots.length > 1 && (
                          <button
                            type="button"
                            disabled={isSubmitting}
                            title="Xóa lô này"
                            onClick={() => onRemoveInitialLot?.(lot.id)}
                            style={{
                              marginLeft: "auto",
                              background: "none",
                              border: "none",
                              color: "#64748B",
                              cursor: "pointer",
                              padding: 4,
                              display: "inline-flex",
                              alignItems: "center",
                            }}
                          >
                            <Trash2 size={15} />
                          </button>
                        )}
                      </div>
                    );
                  });
                  })()}
                </div>
              </>
            )}

            {initialStockError && (
              <div style={cellErrorStyle}>{initialStockError}</div>
            )}
          </div>
        )}

        {hasBatches && (
          <div style={{ ...toggleRowStyle, alignItems: "center" }}>
            <div style={toggleTitleStyle}>Thời gian cận hạn</div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <input
                type="number"
                min={1}
                step={1}
                className="filter-input"
                style={{
                  width: 88,
                  height: 36,
                  borderRadius: 8,
                  textAlign: "right",
                  fontWeight: 600,
                }}
                placeholder="30"
                value={nearExpiryThresholdDays}
                onKeyDown={(e) => handleNonNegativeKeyDown(e, false)}
                onChange={(e) =>
                  onNearExpiryThresholdDaysChange(
                    sanitizeNonNegativeQty(e.target.value, false),
                  )
                }
              />
              <span style={{ fontSize: 13, fontWeight: 600, color: "#64748B" }}>
                ngày
              </span>
            </div>
          </div>
        )}

        <div style={toggleRowStyle}>
          <div style={toggleTitleStyle}>Hàng nguyên liệu</div>
          <ToggleSwitch
            label="Hàng nguyên liệu"
            checked={isRawMaterial}
            disabled={isSubmitting}
            onChange={onIsRawMaterialChange}
          />
        </div>

        <div style={{ ...toggleRowStyle, borderBottom: "none" }}>
          <div style={toggleTitleStyle}>Cho phép nhập số lượng thập phân</div>
          <ToggleSwitch
            label="Cho phép nhập số lượng thập phân"
            checked={sellRawByWeight}
            disabled={isSubmitting}
            onChange={onSellRawByWeightChange}
          />
        </div>
      </div>
    </div>

    {/* 4. MÔ TẢ / GHI CHÚ */}
    <div style={sectionCardStyle}>
      <h4 style={sectionTitleStyle}>4. Mô tả / ghi chú</h4>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 6,
        }}
      >
        <label style={{ fontSize: 13, fontWeight: 600, color: "#334155" }}>
          Nội dung
        </label>
        <span
          style={{
            fontSize: 11,
            color: description.length > 1000 ? "#DC2626" : "#94A3B8",
          }}
        >
          {description.length}/1000
        </span>
      </div>
      <textarea
        className="filter-input"
        rows={3}
        placeholder="Ghi chú cho thu ngân, thủ kho, hoặc mô tả ngắn về hàng hóa..."
        value={description}
        onChange={(e) => onDescriptionChange(e.target.value)}
        style={{
          borderRadius: 8,
          ...(descriptionError ? errorBorderStyle : {}),
        }}
      />
      {descriptionError && (
        <div style={cellErrorStyle}>{descriptionError}</div>
      )}
    </div>
  </>
);
