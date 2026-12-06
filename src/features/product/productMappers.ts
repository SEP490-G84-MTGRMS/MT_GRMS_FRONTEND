import type {
  ProductCreatePayload,
  ProductFormValues,
  ProductItem,
  ProductResponse,
  ProductUnitResponse,
} from './types';

export function toProductSummary(product: ProductResponse) {
  return {
    id: product.id,
    productCode: product.productCode || product.barcode || '',
    productName: product.name || '',
    barcode: product.barcode || '',
  };
}

export function toProductItem(product: ProductResponse, units?: ProductUnitResponse[]): ProductItem {
  const summary = toProductSummary(product);
  const baseUnit = units?.find((unit) => unit.isBaseUnit);
  const purchaseUnit = units?.find((unit) => unit.isPurchaseUnit);
  const conversions = units
    ?.filter((unit) => !unit.isBaseUnit)
    .sort((first, second) => (first.conversionRate || 1) - (second.conversionRate || 1))
    .map((unit, index) => ({
      id: unit.id || `${product.id}-u-${index}`,
      unitName: unit.unitName,
      conversionRate: unit.conversionRate,
      price: unit.price,
      barcode: unit.barcode ?? undefined,
      isPurchaseUnit: Boolean(unit.isPurchaseUnit),
    }));

  return {
    ...summary,
    productCode: summary.productCode || 'SP000000',
    categoryId: product.categoryId,
    categoryName: product.categoryName || 'Chung',
    baseUnit: product.baseUnit || 'Cái',
    sellingPrice: product.sellingPrice ?? 0,
    costPrice: product.costPrice == null ? null : Number(product.costPrice),
    minStock: product.minStock ?? 0,
    maxStock: product.maxStock ?? 1000,
    vatRate: product.vatRate ?? 0,
    onHand: 0,
    committed: 0,
    status: product.status === 'Active' ? 'Active' : 'Discontinued',
    createdAt: product.createdAt ? new Date(product.createdAt).toLocaleDateString('vi-VN') : '',
    rawCreatedAt: product.createdAt || '',
    updatedAt: product.updatedAt ? new Date(product.updatedAt).toLocaleDateString('vi-VN') : '',
    imageUrl: product.imageUrl ?? undefined,
    imageUrls: product.imageUrls || (product.imageUrl ? [product.imageUrl] : []),
    description: product.description ?? undefined,
    internalNote: product.internalNote ?? undefined,
    taxCategory: product.taxCategory || 'STANDARD_1PCT',
    isFavorite: Boolean(product.isFavorite),
    hasBatches: Boolean(product.hasBatches),
    nearExpiryThresholdDays: product.nearExpiryThresholdDays ?? null,
    isRawMaterial: Boolean(product.isRawMaterial),
    sellRawByWeight: product.sellRawByWeight ?? true,
    eligibleForVatReduction: Boolean(product.eligibleForVatReduction),
    isBaseUnitPurchaseUnit: purchaseUnit?.isBaseUnit ?? (baseUnit ? baseUnit.isPurchaseUnit ?? true : product.isBaseUnitPurchaseUnit),
    purchaseUnit: purchaseUnit?.unitName ?? product.purchaseUnit ?? undefined,
    uomConversions: conversions ?? product.uomConversions ?? [],
    comboComponents: Array.isArray(product.comboComponents) ? product.comboComponents : [],
  };
}

export function toProductCreatePayload(
  values: ProductFormValues,
  branchId?: string | null
): ProductCreatePayload {
  const units = (values.uomConversions ?? [])
    .filter((u) => u.unitName?.trim())
    .map((u) => ({
      unitName: u.unitName.trim(),
      conversionRate: u.conversionRate,
      price: u.price,
      barcode: u.barcode?.trim() || null,
      isPurchaseUnit: Boolean(u.isPurchaseUnit),
    }));

  return {
    name: values.productName,
    categoryId: values.categoryId,
    branchId: branchId || undefined,
    sellingPrice: values.sellingPrice,
    productCode: values.productCode?.trim() || undefined,
    barcode: values.barcode?.trim() || undefined,
    baseUnit: values.baseUnit.trim() || 'Cái',
    costPrice: values.costPrice,
    vatRate: values.vatRate ?? 0,
    imageUrls: values.imageUrls || (values.imageUrl ? [values.imageUrl] : []),
    description: values.description,
    internalNote: values.internalNote,
    isFavorite: values.isFavorite ?? false,
    status: values.status || 'Active',
    hasBatches: values.hasBatches ?? false,
    nearExpiryThresholdDays: values.nearExpiryThresholdDays ?? null,
    isRawMaterial: values.isRawMaterial ?? false,
    eligibleForVatReduction: values.eligibleForVatReduction ?? false,
    taxCategory: values.taxCategory ?? 'STANDARD_1PCT',
    sellRawByWeight: values.sellRawByWeight ?? true,
    isBaseUnitPurchaseUnit: values.isBaseUnitPurchaseUnit ?? true,
    comboComponents: values.comboComponents,
    productType: values.comboComponents?.length ? 'MANUFACTURED' : undefined,
    units: units.length > 0 ? units : undefined,
    initialStock:
      !values.hasBatches && values.initialStock != null && values.initialStock > 0
        ? values.initialStock
        : undefined,
    initialExpiryDate:
      values.hasBatches && values.initialExpiryDate
        ? values.initialExpiryDate
        : undefined,
    initialLots:
      values.hasBatches && values.initialLots && values.initialLots.length > 0
        ? values.initialLots
        : undefined,
  };
}
