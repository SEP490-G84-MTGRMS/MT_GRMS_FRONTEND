import React from "react";
import {
  sectionCardStyle,
  sectionTitleStyle,
  toggleRowStyle,
  toggleTitleStyle,
  toggleHintStyle,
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

interface ProductInventoryAndNotesSectionProps {
  hasBatches: boolean;
  onHasBatchesChange: (next: boolean) => void;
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
          <div>
            <div style={toggleTitleStyle}>
              Quản lý theo lô &amp; hạn sử dụng (FEFO)
            </div>
            <div style={toggleHintStyle}>
              Mỗi lần nhập tạo một lô có HSD; xuất bán lô hết hạn trước.
            </div>
          </div>
          <ToggleSwitch
            label="Quản lý theo lô & hạn sử dụng (FEFO)"
            checked={hasBatches}
            onChange={onHasBatchesChange}
          />
        </div>

        {hasBatches && (
          <div style={{ ...toggleRowStyle, alignItems: "center" }}>
            <div style={{ flex: 1 }}>
              <div style={toggleTitleStyle}>Thời gian cận hạn</div>
              <div style={toggleHintStyle}>
                Lô còn ≤ số ngày này được đánh dấu cận hạn. Để trống = 30 ngày.
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <input
                type="number"
                min={1}
                step={1}
                className="filter-input"
                style={{ width: 88, textAlign: "right", fontWeight: 600 }}
                placeholder="30"
                value={nearExpiryThresholdDays}
                onChange={(e) => onNearExpiryThresholdDaysChange(e.target.value)}
              />
              <span style={{ fontSize: 13, fontWeight: 600, color: "#64748B" }}>
                ngày
              </span>
            </div>
          </div>
        )}

        <div style={toggleRowStyle}>
          <div>
            <div style={toggleTitleStyle}>Hàng nguyên liệu</div>
            <div style={toggleHintStyle}>
              Đánh dấu là hàng nguyên liệu để chọn làm hàng thành phần khi tạo
              hàng sản xuất.
            </div>
          </div>
          <ToggleSwitch
            label="Hàng nguyên liệu"
            checked={isRawMaterial}
            disabled={isSubmitting}
            onChange={onIsRawMaterialChange}
          />
        </div>

        <div style={{ ...toggleRowStyle, borderBottom: "none" }}>
          <div>
            <div style={toggleTitleStyle}>
              Cho phép nhập số lượng thập phân
            </div>
            <div style={toggleHintStyle}>
              Cho phép nhập số lượng lẻ thập phân (VD: 0,5) khi bán hàng và khi
              tạo hàng sản xuất (kg, tấn, lít, mét...)
            </div>
          </div>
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
        style={descriptionError ? errorBorderStyle : undefined}
      />
      {descriptionError && (
        <div style={cellErrorStyle}>{descriptionError}</div>
      )}
    </div>
  </>
);
