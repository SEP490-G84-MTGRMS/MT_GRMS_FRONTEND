import { describe, expect, it } from 'vitest';
import { getCartStockViolations } from '../components/PosCartTable';
import { resolveBankDisplayName } from '../../../utils/vietQrHelper';
import type { CartItem, Product } from '../types/pos.types';

const makeProduct = (overrides: Partial<Product> = {}): Product => ({
  id: 'prod-1',
  sku: 'COCA01',
  barcode: '8930001',
  name: 'Coca Cola Lon',
  category: 'Nước giải khát',
  baseUnit: 'Lon',
  basePrice: 10000,
  costPrice: 8000,
  quantityOnHand: 10,
  unitPrices: [
    { unitId: 'u-lon', unitName: 'Lon', price: 10000, conversionRate: 1 },
    { unitId: 'u-thung', unitName: 'Thùng', price: 220000, conversionRate: 24 },
  ],
  ...overrides,
});

const makeCartItem = (overrides: Partial<CartItem> = {}): CartItem => {
  const product = overrides.product ?? makeProduct();
  return {
    id: overrides.id ?? product.id,
    product,
    unit: 'Lon',
    unitId: 'u-lon',
    quantity: 1,
    unitPrice: 10000,
    discountPerItem: 0,
    discountType: 'vnd',
    actualPrice: 10000,
    totalAmount: 10000,
    ...overrides,
  };
};

describe('POS Cart Real-Time Stock Validation & Bank Display Name', () => {
  it('flags violation immediately when quantity exceeds product stock', () => {
    const item = makeCartItem({ quantity: 12 });
    const violations = getCartStockViolations([item]);
    expect(violations[item.id]).toBeDefined();
    expect(violations[item.id].maxUnitsForLine).toBe(10);
    expect(violations[item.id].message).toContain('Không đủ tồn kho');
  });

  it('flags violation when switching to a larger conversion unit (Thùng x24 > 10 Lon)', () => {
    const item = makeCartItem({ unit: 'Thùng', unitId: 'u-thung', quantity: 1 });
    const violations = getCartStockViolations([item]);
    expect(violations[item.id]).toBeDefined();
    expect(violations[item.id].maxUnitsForLine).toBe(0);
  });

  it('aggregates multiple lines of the same product and flags over-allocation', () => {
    const product = makeProduct({ quantityOnHand: 10 });
    const line1 = makeCartItem({ id: 'line-1', product, quantity: 6 });
    const line2 = makeCartItem({ id: 'line-2', product, batchId: 'b-1', availableQty: 8, quantity: 5 });
    const violations = getCartStockViolations([line1, line2]);
    expect(violations['line-1']).toBeDefined();
    expect(violations['line-2']).toBeDefined();
    expect(violations['line-2'].maxUnitsForLine).toBe(4);
  });

  it('passes with no violations when quantity is within stock', () => {
    const item = makeCartItem({ quantity: 10 });
    expect(Object.keys(getCartStockViolations([item]))).toHaveLength(0);
  });

  it('counts current tab PendingPayment held stock bonus so own QR-held items are not self-blocked', () => {
    const product = makeProduct({ quantityOnHand: 0 });
    const itemWithinHold = makeCartItem({ product, quantity: 3 });
    expect(Object.keys(getCartStockViolations([itemWithinHold], { 'prod-1': 3 }))).toHaveLength(0);

    const itemExceedsHold = makeCartItem({ product, quantity: 4 });
    const violations = getCartStockViolations([itemExceedsHold], { 'prod-1': 3 });
    expect(violations[itemExceedsHold.id]).toBeDefined();
    expect(violations[itemExceedsHold.id].maxUnitsForLine).toBe(3);

    // Tab khác / máy khác (không giữ QR -> heldBonus = 0) phải bị chặn ngay
    const otherMachineViolations = getCartStockViolations([itemWithinHold]);
    expect(otherMachineViolations[itemWithinHold.id]).toBeDefined();
  });

  it('does not block quick-import manual line even when mapped to a 0-stock existing product', () => {
    const outOfStockVeg = makeProduct({
      id: 'prod-veg',
      name: 'Cải ngọt hữu cơ VietGAP 500g',
      baseUnit: 'Túi',
      quantityOnHand: 0,
    });
    const quickImportLine = makeCartItem({
      id: 'manual-1760000',
      matchedProductId: 'prod-veg',
      product: outOfStockVeg,
      unit: 'Túi',
      quantity: 5,
    });
    expect(Object.keys(getCartStockViolations([quickImportLine]))).toHaveLength(0);
  });

  it('preserves decimal maxUnitsForLine for sellRawByWeight products', () => {
    const weightedProduct = makeProduct({
      id: 'prod-meat',
      name: 'Thịt bò',
      baseUnit: 'Kg',
      quantityOnHand: 2.5,
      sellRawByWeight: true,
      unitPrices: [{ unitId: 'u-kg', unitName: 'Kg', price: 250000, conversionRate: 1 }],
    });
    const overLine = makeCartItem({
      id: 'prod-meat',
      product: weightedProduct,
      unit: 'Kg',
      unitId: 'u-kg',
      quantity: 3,
    });
    const violations = getCartStockViolations([overLine]);
    expect(violations[overLine.id]).toBeDefined();
    expect(violations[overLine.id].maxUnitsForLine).toBe(2.5);
  });

  it('resolves readable bank display names instead of raw bank codes', () => {
    expect(resolveBankDisplayName('TPB', 'TPB')).toBe('TPBank');
    expect(resolveBankDisplayName('TPB', null)).toBe('TPBank');
    expect(resolveBankDisplayName('MB', '')).toBe('MBBank');
    expect(resolveBankDisplayName('CTG', 'CTG')).toBe('VietinBank');
    expect(resolveBankDisplayName('VCB', 'Vietcombank')).toBe('Vietcombank');
  });
});
