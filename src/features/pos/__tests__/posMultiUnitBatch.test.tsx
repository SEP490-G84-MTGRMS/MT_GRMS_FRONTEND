import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getCartStockViolations, PosCartTable } from '../components/PosCartTable';
import { PosUnitSelectModal } from '../components/modals/PosUnitSelectModal';
import type { CartItem, Product } from '../types/pos.types';

const milkProduct: Product = {
  id: 'prod-milk',
  sku: 'SP-SUA-VNM-1L',
  barcode: '8934673100123',
  name: 'Sữa Tươi Tiệt Trùng Vinamilk Có Đường 1L',
  category: 'Sữa & Đồ uống',
  baseUnit: 'Hộp',
  basePrice: 38000,
  costPrice: 30000,
  quantityOnHand: 120,
  unitPrices: [
    { unitId: 'u-hop', unitName: 'Hộp', price: 38000, conversionRate: 1, isBaseUnit: true },
    { unitId: 'u-thung', unitName: 'Thùng', price: 450000, conversionRate: 12, isBaseUnit: false },
  ],
};

const makeLine = (overrides: Partial<CartItem>): CartItem => ({
  id: 'line',
  product: milkProduct,
  unit: 'Hộp',
  unitId: 'u-hop',
  conversionRate: 1,
  quantity: 1,
  unitPrice: 38000,
  discountPerItem: 0,
  discountType: 'percent',
  actualPrice: 38000,
  totalAmount: 38000,
  ...overrides,
});

afterEach(() => {
  cleanup();
});

describe('POS Multi-Unit Purchase on Selected Batch', () => {
  it('allows buying 1 Thùng and 3 Hộp from the same batch when total base units fit batch stock', () => {
    const cartonLine = makeLine({
      id: 'prod-milk_batch_lot-1_u_u-thung',
      batchId: 'lot-1',
      batchCode: 'LOT-001-26',
      availableQty: 90,
      unit: 'Thùng',
      unitId: 'u-thung',
      conversionRate: 12,
      quantity: 1,
      unitPrice: 450000,
      actualPrice: 450000,
      totalAmount: 450000,
    });
    const boxLine = makeLine({
      id: 'prod-milk_batch_lot-1_u_u-hop',
      batchId: 'lot-1',
      batchCode: 'LOT-001-26',
      availableQty: 90,
      unit: 'Hộp',
      unitId: 'u-hop',
      conversionRate: 1,
      quantity: 3,
      unitPrice: 38000,
      actualPrice: 38000,
      totalAmount: 114000,
    });

    const violations = getCartStockViolations([cartonLine, boxLine]);
    expect(Object.keys(violations)).toHaveLength(0);
  });

  it('flags violation on both lines when combined Thùng + Hộp exceeds batch available stock', () => {
    const cartonLine = makeLine({
      id: 'prod-milk_batch_lot-1_u_u-thung',
      batchId: 'lot-1',
      batchCode: 'LOT-001-26',
      availableQty: 14,
      unit: 'Thùng',
      unitId: 'u-thung',
      conversionRate: 12,
      quantity: 1,
    });
    const boxLine = makeLine({
      id: 'prod-milk_batch_lot-1_u_u-hop',
      batchId: 'lot-1',
      batchCode: 'LOT-001-26',
      availableQty: 14,
      unit: 'Hộp',
      unitId: 'u-hop',
      conversionRate: 1,
      quantity: 3,
    });

    const violations = getCartStockViolations([cartonLine, boxLine]);
    expect(violations[cartonLine.id]).toBeDefined();
    expect(violations[boxLine.id]).toBeDefined();
    expect(violations[boxLine.id].maxUnitsForLine).toBe(2);
  });

  it('supports selecting 1 Thùng and 3 Hộp of the same batch in one confirmation in PosUnitSelectModal', () => {
    const onSelectUnit = vi.fn();
    const onSelectMultipleUnits = vi.fn();

    render(
      <PosUnitSelectModal
        isOpen={true}
        product={milkProduct}
        batchContext={{
          batchId: 'lot-1',
          batchCode: 'LOT-001-26',
          expiryDate: '2026-12-08T00:00:00Z',
          availableQty: 90,
        }}
        alreadyInCartBaseQty={2}
        onClose={vi.fn()}
        onSelectUnit={onSelectUnit}
        onSelectMultipleUnits={onSelectMultipleUnits}
      />
    );

    expect(screen.getByText(/LOT-001-26/)).toBeTruthy();
    expect(screen.getByText(/88 Hộp/)).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Số lượng Thùng'), { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText('Số lượng Hộp'), { target: { value: '3' } });

    const confirmBtn = screen.getByRole('button', { name: 'Thêm vào đơn' });
    expect((confirmBtn as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(confirmBtn);

    expect(onSelectMultipleUnits).toHaveBeenCalledTimes(1);
    expect(onSelectMultipleUnits).toHaveBeenCalledWith(milkProduct, [
      expect.objectContaining({ unit: expect.objectContaining({ unitName: 'Hộp' }), quantity: 3 }),
      expect.objectContaining({ unit: expect.objectContaining({ unitName: 'Thùng' }), quantity: 1 }),
    ]);
  });

  it('disables submit when combined multi-unit quantity exceeds remaining batch stock', () => {
    render(
      <PosUnitSelectModal
        isOpen={true}
        product={milkProduct}
        batchContext={{
          batchId: 'lot-1',
          batchCode: 'LOT-001-26',
          availableQty: 14,
        }}
        onClose={vi.fn()}
        onSelectUnit={vi.fn()}
        onSelectMultipleUnits={vi.fn()}
      />
    );

    fireEvent.change(screen.getByLabelText('Số lượng Thùng'), { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText('Số lượng Hộp'), { target: { value: '3' } });

    expect(screen.getByText(/Vượt tồn khả dụng/)).toBeTruthy();
    const confirmBtn = screen.getByRole('button', { name: 'Thêm vào đơn' });
    expect((confirmBtn as HTMLButtonElement).disabled).toBe(true);
  });

  it('renders multiple units of the same batch as separate standalone cart cards with independent remove and duplicate line actions', () => {
    const onRemoveItem = vi.fn();
    const onDuplicateItemLine = vi.fn();
    const boxLine = makeLine({
      id: 'prod-milk_batch_lot-1_u_u-hop',
      batchId: 'lot-1',
      batchCode: 'LOT-001-26',
      expiryDate: '2026-12-08T00:00:00Z',
      availableQty: 90,
      unit: 'Hộp',
      unitId: 'u-hop',
      conversionRate: 1,
      quantity: 2,
      unitPrice: 38000,
      actualPrice: 38000,
      totalAmount: 76000,
    });
    const cartonLine = makeLine({
      id: 'prod-milk_batch_lot-1_u_u-thung',
      batchId: 'lot-1',
      batchCode: 'LOT-001-26',
      expiryDate: '2026-12-08T00:00:00Z',
      availableQty: 90,
      unit: 'Thùng',
      unitId: 'u-thung',
      conversionRate: 12,
      quantity: 1,
      unitPrice: 438000,
      actualPrice: 438000,
      totalAmount: 438000,
    });

    const { container } = render(
      <PosCartTable
        cart={[boxLine, cartonLine]}
        onUpdateQuantity={vi.fn()}
        onRemoveItem={onRemoveItem}
        onDuplicateItemLine={onDuplicateItemLine}
        onUpdateItemDiscount={vi.fn()}
        onOpenBelowCostWarning={vi.fn()}
        orderNote=""
        onOrderNoteChange={vi.fn()}
      />
    );

    expect(container.querySelectorAll('.pos-kv-item-card')).toHaveLength(2);
    expect(screen.getAllByText(/LOT-001-26/)).toHaveLength(2);
    expect(screen.getByText('76.000')).toBeTruthy();
    expect(screen.getAllByText('438.000').length).toBeGreaterThanOrEqual(1);
    // Đã có 2 ĐVT khác nhau (Hộp + Thùng) của cùng SP -> khóa dropdown đổi ĐVT
    expect(screen.queryByLabelText('Đổi đơn vị tính')).toBeNull();

    fireEvent.click(screen.getAllByLabelText('Thêm dòng sản phẩm')[0]);
    expect(onDuplicateItemLine).toHaveBeenCalledWith(boxLine);

    fireEvent.click(screen.getAllByLabelText('Xóa sản phẩm')[1]);
    expect(onRemoveItem).toHaveBeenCalledWith(cartonLine.id);
  });

  it('allows changing unit and shows Đơn vị tính button when only 1 unit of a multi-unit product is in the cart', () => {
    const onOpenUnitSelect = vi.fn();
    const boxLine = makeLine({
      id: 'prod-milk_u_u-hop',
      unit: 'Hộp',
      unitId: 'u-hop',
      conversionRate: 1,
      quantity: 1,
    });

    render(
      <PosCartTable
        cart={[boxLine]}
        onUpdateQuantity={vi.fn()}
        onRemoveItem={vi.fn()}
        onUpdateItemUnit={vi.fn()}
        onOpenUnitSelect={onOpenUnitSelect}
        onUpdateItemDiscount={vi.fn()}
        onOpenBelowCostWarning={vi.fn()}
        orderNote=""
        onOrderNoteChange={vi.fn()}
      />
    );

    expect(screen.getByLabelText('Đổi đơn vị tính')).toBeTruthy();
    const unitModalBtn = screen.getByRole('button', { name: 'Đơn vị tính' });
    fireEvent.click(unitModalBtn);
    expect(onOpenUnitSelect).toHaveBeenCalledWith(boxLine);
  });
});
