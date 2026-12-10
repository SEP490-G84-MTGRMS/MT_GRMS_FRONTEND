import { useState, useEffect, type FC } from "react";
import { X, Plus, Trash2 } from "lucide-react";
import type {
  PromotionItem,
  PromotionType,
  PromotionTier,
} from "../../types/promotion.types";
import { ProductUnitPicker } from "./ProductUnitPicker";
import { ProductPicker } from "./ProductPicker";
import { productApi } from "../../../product/api/productApi";
import { promotionApi, extractPromotionApiError } from "../../api/promotionApi";

interface PromotionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: (promoName: string, isEdit: boolean) => Promise<void> | void;
  editingPromo: PromotionItem | null;
  branches?: string[];
}

/** Modal tạo mới hoặc sửa Chương trình khuyến mãi (Chiết khấu đơn đa bậc, Mua X tặng Y, Giảm giá sản phẩm). */
export const PromotionModal: FC<PromotionModalProps> = ({
  isOpen,
  onClose,
  onSaved,
  editingPromo,
  branches = [],
}) => {
  const branchOptions = branches;
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [type, setType] = useState<PromotionType>("ORDER_DISCOUNT");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [selectedBranches, setSelectedBranches] = useState<string[]>(["ALL"]);
  const [description, setDescription] = useState("");
  const [budgetLimit, setBudgetLimit] = useState<number | undefined>(undefined);
  const [tiers, setTiers] = useState<PromotionTier[]>([
    {
      id: "tier-temp-1",
      tierLevel: 1,
      minOrderValue: 200000,
      discountType: "PERCENT",
      discountValue: 10,
      maxDiscount: 50000,
      giftUnit: "Cái",
    },
  ]);

  const [availableProducts, setAvailableProducts] = useState<
    Array<{ id: string; name: string; productCode: string; barcode: string; baseUnit: string }>
  >([]);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);


  useEffect(() => {
    let active = true;
    setValidationErrors([]);
    if (isOpen) {
      setAvailableProducts([]);
      productApi
        .getAllProducts({ status: "Active" })
        .then((res) => {
          if (active) {
            setAvailableProducts(
              res.map((p) => ({
                id: p.id,
                name: p.name,
                productCode: p.productCode,
                barcode: p.barcode || "",
                baseUnit: p.baseUnit || "Cái",
              }))
            );
          }
        })
        .catch((err) => {
          if (active) setValidationErrors(["Không thể tải danh mục sản phẩm. Vui lòng đóng và mở lại để thử lại."]);
          console.warn("Không thể tải danh mục sản phẩm quà tặng:", err);
        });
    }
    return () => { active = false; };
  }, [isOpen]);

  useEffect(() => {
    if (editingPromo) {
      setCode(editingPromo.code);
      setName(editingPromo.name);
      setType(editingPromo.type);
      setStartDate(editingPromo.startDate);
      setEndDate(editingPromo.endDate);
      setSelectedBranches(editingPromo.branches);
      setDescription(editingPromo.description || "");
      setBudgetLimit(editingPromo.budgetLimit);
      setTiers(
        editingPromo.tiers?.length
          ? editingPromo.tiers.map((t) => ({
            ...t,
            giftUnit: t.giftUnit || "Cái",
          }))
          : [
            {
              id: "tier-1",
              tierLevel: 1,
              minOrderValue: 200000,
              discountType: "PERCENT",
              discountValue: 5,
              maxDiscount: 30000,
              giftUnit: "Cái",
            },
          ]
      );
    } else {
      setCode(
        `KM-${new Date().getFullYear()}${String(new Date().getMonth() + 1).padStart(2, "0")}-${Math.floor(100 + Math.random() * 900)}`,
      );
      setName("");
      setType("ORDER_DISCOUNT");
      setStartDate(new Date().toLocaleDateString("en-CA"));
      setEndDate(
        new Date(Date.now() + 30 * 86400000).toLocaleDateString("en-CA"),
      );
      setSelectedBranches(["ALL"]);
      setDescription("");
      setBudgetLimit(10000000);
      setTiers([
        {
          id: "tier-1",
          tierLevel: 1,
          minOrderValue: 200000,
          discountType: "PERCENT",
          discountValue: 5,
          maxDiscount: 30000,
          giftUnit: "Cái",
        },
      ]);
    }
  }, [editingPromo, isOpen]);

  if (!isOpen) return null;

  /** Thêm 1 bậc thang ưu đãi mới với giá trị gợi ý tăng dần theo cấp bậc. */
  const handleAddTier = () => {
    const nextLevel = tiers.length + 1;
    const newTier: PromotionTier = {
      id: `tier-user-${Date.now()}`,
      tierLevel: nextLevel,
      discountType: "PERCENT",
      discountValue: nextLevel * 5,
      maxDiscount: type === "ORDER_DISCOUNT" ? nextLevel * 30000 : undefined,
      minOrderValue: type === "ORDER_DISCOUNT" ? nextLevel * 200000 : undefined,
      buyProductId: undefined,
      buyProductName: undefined,
      requiredQty: type === "BUY_X_GET_Y" ? nextLevel * 2 : undefined,
      giftProductId: undefined,
      giftProductName:
        type === "BUY_X_GET_Y" ? "" : undefined,
      giftUnit: "Cái",
      giftQty: type === "BUY_X_GET_Y" ? 1 : undefined,
    };
    setTiers([...tiers, newTier]);
  };

  /** Xóa 1 bậc thang (luôn giữ tối thiểu 1 bậc) và đánh lại số thứ tự tierLevel. */
  const handleRemoveTier = (index: number) => {
    if (tiers.length <= 1) return;
    setTiers((prev) =>
      prev
        .filter((_, i) => i !== index)
        .map((t, idx) => ({ ...t, tierLevel: idx + 1 }))
    );
  };

  /** Cập nhật 1 trường hoặc 1 nhóm trường trên bậc thang tại vị trí index. */
  const handleUpdateTier = (
    index: number,
    fieldOrUpdates: keyof PromotionTier | Partial<PromotionTier>,
    value?: unknown,
  ) => {
    setTiers((prev) => {
      const next = [...prev];
      if (typeof fieldOrUpdates === "string") {
        next[index] = { ...next[index], [fieldOrUpdates]: value };
      } else {
        next[index] = { ...next[index], ...fieldOrUpdates };
      }
      return next;
    });
  };

  /** Đổi loại khuyến mãi và chuẩn hóa lại các trường bậc thang mặc định phù hợp với loại mới. */
  const handleTypeChange = (newType: PromotionType) => {
    setType(newType);
    setValidationErrors([]);
    if (newType === "BUY_X_GET_Y") {
      setTiers((prev) =>
        prev.map((t, idx) => ({
          ...t,
          minOrderValue: undefined,
          maxDiscount: undefined,
          requiredQty: t.requiredQty || (idx + 1) * 2,
          giftQty: t.giftQty || 1,
          giftUnit: t.giftUnit || "Cái",
          discountType: "PERCENT",
          discountValue: 0,
        }))
      );
    } else if (newType === "PRODUCT_DISCOUNT") {
      setTiers((prev) =>
        prev.map((t) => ({
          ...t,
          minOrderValue: undefined,
          maxDiscount: undefined,
          discountType: t.discountType || "PERCENT",
          discountValue: t.discountValue > 0 ? t.discountValue : 10,
        }))
      );
    } else if (newType === "ORDER_DISCOUNT") {
      setTiers((prev) =>
        prev.map((t, idx) => ({
          ...t,
          minOrderValue: t.minOrderValue && t.minOrderValue > 0 ? t.minOrderValue : (idx + 1) * 200000,
          discountValue: t.discountValue > 0 ? t.discountValue : (idx + 1) * 5,
        }))
      );
    }
  };

  /** Validate dữ liệu, quy đổi tiers -> PromotionConditions (BUY/GIFT/DISCOUNT), nhúng [TIERS_JSON] kèm múi giờ +07:00 và lưu lên BE. */
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors: string[] = [];
    if (!code.trim()) errors.push("Mã chương trình không được để trống");
    if (code.trim().length > 50 || !/^[A-Za-z0-9_-]+$/.test(code.trim())) errors.push("Mã chương trình tối đa 50 ký tự và chỉ gồm chữ, số, _ hoặc -");
    if (!name.trim() || name.trim().length > 150) errors.push("Tên chương trình phải có từ 1 đến 150 ký tự");
    const today = new Date().toLocaleDateString('en-CA');
    if (!editingPromo && startDate < today) errors.push("Ngày bắt đầu không được là ngày trong quá khứ");
    if (!startDate || !endDate || new Date(endDate) <= new Date(startDate)) errors.push("Ngày kết thúc phải sau ngày bắt đầu");
    if (budgetLimit !== undefined && budgetLimit <= 0) errors.push("Ngân sách phải lớn hơn 0 hoặc để trống");
    if (description.trim().length > 1000) errors.push("Mô tả không quá 1.000 ký tự");
    tiers.forEach((tier, index) => {
      if (type === "PRODUCT_DISCOUNT" && tier.buyProductId && tiers.some((other, otherIndex) => otherIndex < index && other.buyProductId === tier.buyProductId)) errors.push(`Sản phẩm ${index + 1}: sản phẩm đã được chọn ở dòng trước`);
      if (type === "PRODUCT_DISCOUNT" && !tier.buyProductId) errors.push(`Bậc ${index + 1}: phải chọn sản phẩm giảm giá`);
      if (type === "BUY_X_GET_Y") {
        if (!tier.requiredQty || tier.requiredQty <= 0) errors.push(`Bậc ${index + 1}: số lượng mua phải lớn hơn 0`);
        if (!tier.giftProductId) errors.push(`Bậc ${index + 1}: phải chọn sản phẩm quà tặng từ kho`);
        if (!tier.giftQty || tier.giftQty <= 0) errors.push(`Bậc ${index + 1}: số lượng tặng phải lớn hơn 0`);
      } else {
        if (type === "ORDER_DISCOUNT" && (!tier.minOrderValue || tier.minOrderValue <= 0)) errors.push(`Bậc ${index + 1}: giá trị đơn phải lớn hơn 0`);
        if (!tier.discountValue || tier.discountValue <= 0) errors.push(`Bậc ${index + 1}: mức giảm phải lớn hơn 0`);
        if (tier.discountType === "PERCENT" && tier.discountValue > 100) errors.push(`Bậc ${index + 1}: phần trăm giảm không quá 100%`);
      }
    });
    if (errors.length) {
      setValidationErrors(errors);
      return;
    }
    setValidationErrors([]);

    const firstTier = tiers[0];
    const discountVal = firstTier ? firstTier.discountValue : 0;
    const minOrderVal = firstTier ? firstTier.minOrderValue || 0 : 0;
    const maxDiscount = firstTier ? firstTier.maxDiscount : undefined;

    const conditions: Array<{
      productId: string;
      productName?: string;
      productRole: "BUY" | "GIFT" | "DISCOUNT";
      minQty: number;
      discountValue?: number;
      note?: string;
    }> = [];

    if (type === "BUY_X_GET_Y") {
      for (const [idx, t] of tiers.entries()) {
        if (t.buyProductId && t.buyProductId !== "00000000-0000-0000-0000-000000000000") {
          conditions.push({
            productId: t.buyProductId,
            productName: t.buyProductName,
            productRole: "BUY",
            minQty: t.requiredQty || 1,
            discountValue: 0,
          });
        }
        if (t.giftProductId && t.giftProductId !== "00000000-0000-0000-0000-000000000000") {
          conditions.push({
            productId: t.giftProductId,
            productName: t.giftProductName || `Quà tặng bậc ${idx + 1}`,
            productRole: "GIFT",
            minQty: t.giftQty || 1,
            discountValue: 0,
            note: t.giftUnit ? `ĐVT: ${t.giftUnit}` : undefined,
          });
        }
      }
    }

    if (type === "PRODUCT_DISCOUNT") {
      for (const t of tiers) {
        if (!t.buyProductId) {
          setValidationErrors(["Phải chọn sản phẩm giảm giá"]);
          return;
        }
        conditions.push({
          productId: t.buyProductId,
          productName: t.buyProductName,
          productRole: "DISCOUNT",
          minQty: 1,
          discountValue: t.discountValue,
          note: t.discountType,
        });
      }
    }

    const tiersJson = JSON.stringify(tiers);
    const cleanDesc = description.trim().replace(/\[TIERS_JSON\][\s\S]*?\[\/TIERS_JSON\]/g, "").trim();
    const descriptionWithTiers = cleanDesc
      ? `${cleanDesc}\n[TIERS_JSON]${tiersJson}[/TIERS_JSON]`
      : `[TIERS_JSON]${tiersJson}[/TIERS_JSON]`;
    const isStillActive = editingPromo ? (editingPromo.isActive ?? editingPromo.status !== "PAUSED") : true;
    const effectiveStartDate = `${startDate}T00:00:00+07:00`;
    const effectiveEndDate = `${endDate}T23:59:59+07:00`;
    const trimmedName = name.trim();

    try {
      setIsSubmitting(true);
      if (editingPromo) {
        await promotionApi.updatePromotion(editingPromo.id, {
          promotionName: trimmedName,
          type,
          discountValue: discountVal,
          minOrderValue: minOrderVal,
          maxDiscountAmount: maxDiscount,
          usageLimit: undefined,
          startDate: effectiveStartDate,
          endDate: effectiveEndDate,
          isActive: isStillActive,
          description: descriptionWithTiers,
          targetBranches: selectedBranches.join(","),
          budgetLimit,
          conditions: conditions.length > 0 ? conditions : undefined,
        });
      } else {
        await promotionApi.createPromotion({
          promotionCode: code.trim().toUpperCase(),
          promotionName: trimmedName,
          type,
          discountValue: discountVal,
          minOrderValue: minOrderVal,
          maxDiscountAmount: maxDiscount,
          usageLimit: undefined,
          startDate: effectiveStartDate,
          endDate: effectiveEndDate,
          isActive: isStillActive,
          description: descriptionWithTiers,
          targetBranches: selectedBranches.join(","),
          budgetLimit,
          conditions: conditions.length > 0 ? conditions : undefined,
        });
      }
      await onSaved(trimmedName, Boolean(editingPromo));
      onClose();
    } catch (err: unknown) {
      setValidationErrors([
        extractPromotionApiError(err, "Không thể lưu chương trình khuyến mãi. Vui lòng kiểm tra lại thông tin."),
      ]);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="promo-modal-overlay">
      <div className="promo-modal-dialog promo-modal-dialog-lg">
        <div className="promo-modal-header">
          <h3>
            {editingPromo
              ? "Chỉnh sửa chương trình khuyến mãi"
              : "Tạo chương trình khuyến mãi"}
          </h3>
          <button type="button" onClick={onClose} className="promo-modal-close" title="Đóng" aria-label="Đóng">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="promo-modal-form">
          <div className="promo-modal-body">
            {validationErrors.length > 0 && (
              <div role="alert" className="promo-validation-summary">
                <strong>Vui lòng kiểm tra lại thông tin:</strong>
                <ul>
                  {validationErrors.map((error) => <li key={error}>{error}</li>)}
                </ul>
              </div>
            )}
            {/* Thông tin chung */}
            <div className="form-grid-2">
              <div className="form-group">
                <label className="form-label form-label-required">
                  Mã chương trình
                </label>
                <input
                  type="text"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  className="form-input font-mono font-bold"
                  disabled={Boolean(editingPromo)}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label form-label-required">
                  Tên chương trình khuyến mãi
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ví dụ: Siêu hội tiêu dùng tháng 10..."
                  className="form-input"
                  required
                />
              </div>
            </div>

            <div className="form-grid-3">
              <div className="form-group">
                <label className="form-label form-label-required">
                  Hình thức áp dụng
                </label>
                <select
                  value={type}
                  onChange={(e) => handleTypeChange(e.target.value as PromotionType)}
                  className="form-select-control"
                >
                  <option value="ORDER_DISCOUNT">
                    Chiết khấu theo đơn hàng
                  </option>
                  <option value="BUY_X_GET_Y">Mua X tặng Y</option>
                  <option value="PRODUCT_DISCOUNT">Giảm giá sản phẩm</option>
                </select>
              </div>

              <div className="form-group">
                <label className="form-label form-label-required">
                  Ngày bắt đầu
                </label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="form-input"
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label form-label-required">
                  Ngày kết thúc
                </label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="form-input"
                  required
                />
              </div>
            </div>

            <div className="form-grid-2">
              <div className="form-group">
                <label className="form-label">Phạm vi áp dụng</label>
                <select
                  value={
                    selectedBranches.includes("ALL")
                      ? "ALL"
                      : selectedBranches[0]
                  }
                  onChange={(e) =>
                    setSelectedBranches(
                      e.target.value === "ALL" ? ["ALL"] : [e.target.value],
                    )
                  }
                  className="form-select-control"
                >
                  <option value="ALL">Toàn hệ thống</option>
                  {branchOptions.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">Ngân sách tối đa (VNĐ)</label>
                <input
                  type="number"
                  value={budgetLimit ?? ""}
                  onChange={(e) =>
                    setBudgetLimit(
                      e.target.value === "" ? undefined : Number(e.target.value),
                    )
                  }
                  placeholder="Để trống nếu không giới hạn"
                  className="form-input"
                />
                {editingPromo && (
                  <div className="promo-budget-summary">
                    <div className="promo-budget-summary-row">
                      <span>Đã giải ngân thực tế</span>
                      <strong className="promo-budget-used">
                        {editingPromo.totalDiscountGiven.toLocaleString('vi-VN')} đ ({editingPromo.usageCount} lượt)
                      </strong>
                    </div>
                    {budgetLimit && budgetLimit > 0 && (
                      <div className="promo-budget-summary-row">
                        <span>Ngân sách còn lại</span>
                        <strong
                          className={
                            budgetLimit - editingPromo.totalDiscountGiven <= 0
                              ? 'promo-budget-empty'
                              : 'promo-budget-left'
                          }
                        >
                          {Math.max(0, budgetLimit - editingPromo.totalDiscountGiven).toLocaleString('vi-VN')} đ
                          {budgetLimit - editingPromo.totalDiscountGiven <= 0 && ' (Hết ngân sách)'}
                        </strong>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Mô tả / Thể lệ</label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Ghi chú điều kiện áp dụng tại quầy..."
                rows={2}
                className="form-textarea"
              />
            </div>

            {/* Cấu hình các bậc thang điều kiện */}
            <div className="promo-modal-section">
              <div className="promo-modal-section-head">
                <h4>
                  {type === "PRODUCT_DISCOUNT" ? "Sản phẩm giảm giá" : "Bậc khuyến mãi"}
                </h4>
                <button
                  type="button"
                  onClick={handleAddTier}
                  className="promo-btn-secondary promo-btn-sm"
                >
                  <Plus size={13} />
                  <span>{type === "PRODUCT_DISCOUNT" ? "Thêm sản phẩm" : "Thêm bậc"}</span>
                </button>
              </div>

              <div className="modal-tiers-list">
                {tiers.map((tier, idx) => (
                  <div
                    key={tier.id}
                    className={`modal-tier-row ${type === "BUY_X_GET_Y" ? "is-buy-gift" : ""}`}
                  >
                    {type !== "PRODUCT_DISCOUNT" && (
                      <span className="modal-tier-badge">Bậc {tier.tierLevel}</span>
                    )}

                    {type === "ORDER_DISCOUNT" && (
                      <>
                        <div className="promo-tier-field" style={{ flex: 1 }}>
                          <label className="promo-tier-label">Đơn từ (đ)</label>
                          <input
                            type="number"
                            value={tier.minOrderValue || ""}
                            onChange={(e) =>
                              handleUpdateTier(
                                idx,
                                "minOrderValue",
                                Number(e.target.value),
                              )
                            }
                            className="form-input"
                          />
                        </div>
                        <div className="promo-tier-field" style={{ width: 96 }}>
                          <label className="promo-tier-label">Loại giảm</label>
                          <select
                            value={tier.discountType}
                            onChange={(e) =>
                              handleUpdateTier(
                                idx,
                                "discountType",
                                e.target.value,
                              )
                            }
                            className="form-select-control"
                          >
                            <option value="PERCENT">%</option>
                            <option value="FIXED_AMOUNT">VNĐ</option>
                          </select>
                        </div>
                        <div className="promo-tier-field" style={{ width: 96 }}>
                          <label className="promo-tier-label">Mức giảm</label>
                          <input
                            type="number"
                            value={tier.discountValue}
                            onChange={(e) =>
                              handleUpdateTier(
                                idx,
                                "discountValue",
                                Number(e.target.value),
                              )
                            }
                            className="form-input"
                          />
                        </div>
                        {tier.discountType === "PERCENT" && (
                          <div className="promo-tier-field" style={{ flex: 1 }}>
                            <label className="promo-tier-label">Giảm tối đa (đ)</label>
                            <input
                              type="number"
                              value={tier.maxDiscount || ""}
                              onChange={(e) =>
                                handleUpdateTier(
                                  idx,
                                  "maxDiscount",
                                  Number(e.target.value),
                                )
                              }
                              className="form-input"
                            />
                          </div>
                        )}
                      </>
                    )}

                    {type === "BUY_X_GET_Y" && (
                      <div className="promotion-buy-gift-grid">
                        <div className="promo-tier-field">
                          <label className="promo-tier-label">Sản phẩm mua (X)</label>
                          <ProductPicker products={availableProducts} value={tier.buyProductId} selectedName={tier.buyProductName} optional onChange={(p) => handleUpdateTier(idx, { buyProductId: p?.id, buyProductName: p?.name, buyUnit: p?.baseUnit || "Cái" })} />
                        </div>
                        <div className="promo-tier-field">
                          <label className="promo-tier-label">Mua SL (X)</label>
                          <input
                            type="number"
                            min={1}
                            value={tier.requiredQty || 2}
                            onChange={(e) =>
                              handleUpdateTier(
                                idx,
                                "requiredQty",
                                Number(e.target.value),
                              )
                            }
                            className="form-input"
                          />
                        </div>
                        <div className="promo-tier-field">
                          <label className="promo-tier-label">Đơn vị mua (X)</label>
                          <ProductUnitPicker productId={tier.buyProductId} baseUnit={availableProducts.find(p => p.id === tier.buyProductId)?.baseUnit} value={tier.buyUnit} onChange={unit => handleUpdateTier(idx, "buyUnit", unit)} />
                        </div>
                        <div className="promo-tier-field">
                          <label className="promo-tier-label">Sản phẩm quà tặng (Y)</label>
                          <ProductPicker products={availableProducts} value={tier.giftProductId} selectedName={tier.giftProductName} onChange={(p) => handleUpdateTier(idx, { giftProductId: p?.id, giftProductName: p?.name, giftUnit: p?.baseUnit || "Cái", giftProductSku: p?.productCode })} />
                          {(!tier.giftProductId || !availableProducts.some((p) => p.id === tier.giftProductId)) && (
                            <input
                              type="text"
                              value={tier.giftProductName || ""}
                              onChange={(e) =>
                                handleUpdateTier(
                                  idx,
                                  "giftProductName",
                                  e.target.value,
                                )
                              }
                              placeholder="Hoặc nhập tên quà tặng..."
                              className="form-input promo-tier-gift-fallback"
                            />
                          )}
                        </div>
                        <div className="promo-tier-field">
                          <label className="promo-tier-label">Đơn vị tặng (Y)</label>
                          <ProductUnitPicker productId={tier.giftProductId} baseUnit={availableProducts.find(p => p.id === tier.giftProductId)?.baseUnit} value={tier.giftUnit} onChange={unit => handleUpdateTier(idx, "giftUnit", unit)} />
                        </div>
                        <div className="promo-tier-field">
                          <label className="promo-tier-label">SL tặng</label>
                          <input
                            type="number"
                            min={1}
                            value={tier.giftQty || 1}
                            onChange={(e) =>
                              handleUpdateTier(
                                idx,
                                "giftQty",
                                Number(e.target.value),
                              )
                            }
                            className="form-input"
                          />
                        </div>
                      </div>
                    )}

                    {type === "PRODUCT_DISCOUNT" && (
                      <>
                        <div className="promo-tier-field" style={{ flex: 2 }}>
                          <label className="promo-tier-label">Sản phẩm áp dụng</label>
                          <ProductPicker products={availableProducts} value={tier.buyProductId} selectedName={tier.buyProductName} onChange={(p) => handleUpdateTier(idx, { buyProductId: p?.id, buyProductName: p?.name })} />
                        </div>
                        <div className="promo-tier-field" style={{ width: 96 }}>
                          <label className="promo-tier-label">Loại giảm</label>
                          <select
                            value={tier.discountType}
                            onChange={(e) =>
                              handleUpdateTier(
                                idx,
                                "discountType",
                                e.target.value,
                              )
                            }
                            className="form-select-control"
                          >
                            <option value="PERCENT">%</option>
                            <option value="FIXED_AMOUNT">VNĐ</option>
                          </select>
                        </div>
                        <div className="promo-tier-field" style={{ flex: 1 }}>
                          <label className="promo-tier-label">Giá trị giảm</label>
                          <input
                            type="number"
                            value={tier.discountValue}
                            onChange={(e) =>
                              handleUpdateTier(
                                idx,
                                "discountValue",
                                Number(e.target.value),
                              )
                            }
                            className="form-input"
                          />
                        </div>
                      </>
                    )}

                    {tiers.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveTier(idx)}
                        className="btn-table-icon btn-danger-icon promo-tier-remove-btn"
                        title="Xóa bậc này"
                        aria-label="Xóa bậc này"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="promo-modal-footer">
            <button
              type="button"
              onClick={onClose}
              className="promo-btn-secondary"
              disabled={isSubmitting}
            >
              Hủy
            </button>
            <button type="submit" disabled={isSubmitting} className="promo-btn-primary">
              {isSubmitting ? "Đang lưu..." : editingPromo ? "Lưu thay đổi" : "Tạo chương trình"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
