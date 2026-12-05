import { Fragment, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Package, Pencil, Search, Tags } from 'lucide-react';
import { TablePagination } from '../../../components/common/TablePagination';
import { useBranchScope } from '../../../hooks/useBranchScope';
import { formatVND } from '../../../utils/formatCurrency';
import { storeProductApi } from '../api/storeProductApi';
import type { StoreProductItem } from '../types/storeProduct.types';
import {
  computeFormulaPrice,
  SellingPriceFormulaModal,
  type PriceFormulaSpec,
  type SellingPriceEditTarget,
} from '../components/SellingPriceFormulaModal';
import { AdminToast, type ToastState } from '../../admin/components';
import '../../../styles/so-list-page.css';
import '../../purchase-order/purchase-order.css';
import './ProductSellingPricePage.css';

interface ProductUnitRowOption {
  key: string;
  unitId?: string;
  rawUnitName: string;
  displayUnitName: string;
  isBaseUnit: boolean;
  conversionRate: number;
  costPrice: number;
  lastImportPrice: number;
  sellingPrice: number;
}

/** Bỏ phần quy đổi trong ngoặc, VD: "Thùng (12 Hộp)" -> "Thùng", "Lốc (6 Lon)" -> "Lốc" */
function cleanUnitDisplayName(raw: string): string {
  const stripped = raw.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
  return stripped || raw.trim();
}

function getStoreProductUnits(item: StoreProductItem): ProductUnitRowOption[] {
  const baseUnitObj = item.unitPrices?.find((u) => u.isBaseUnit);
  const baseRawName = (
    baseUnitObj?.unitName ||
    item.stockUnit ||
    item.unit ||
    'Cái'
  ).trim();
  const baseCost = Math.round(Number(item.averageCost ?? item.costPrice ?? 0));
  const baseLastImport = Math.round(Number(item.costPrice ?? item.averageCost ?? 0));
  const baseSelling = Math.round(Number(item.retailPrice ?? baseUnitObj?.price ?? 0));

  const list: ProductUnitRowOption[] = [
    {
      key: baseUnitObj?.unitId || baseRawName,
      unitId: baseUnitObj?.unitId,
      rawUnitName: baseRawName,
      displayUnitName: cleanUnitDisplayName(baseRawName),
      isBaseUnit: true,
      conversionRate: 1,
      costPrice: baseCost,
      lastImportPrice: baseLastImport,
      sellingPrice: baseSelling,
    },
  ];

  const seen = new Set<string>([baseRawName.toLowerCase()]);
  const extraUnits = (item.unitPrices ?? [])
    .filter((u) => !u.isBaseUnit && Boolean(u.unitName && u.unitName.trim()))
    .sort((a, b) => (a.conversionRate || 1) - (b.conversionRate || 1));

  for (const u of extraUnits) {
    const rawName = u.unitName.trim();
    const lower = rawName.toLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);
    const rate = Number(u.conversionRate) > 0 ? Number(u.conversionRate) : 1;
    list.push({
      key: u.unitId || rawName,
      unitId: u.unitId,
      rawUnitName: rawName,
      displayUnitName: cleanUnitDisplayName(rawName),
      isBaseUnit: false,
      conversionRate: rate,
      costPrice: Math.round(baseCost * rate),
      lastImportPrice: Math.round(baseLastImport * rate),
      sellingPrice: Math.round(Number(u.price ?? 0)),
    });
  }

  return list;
}

export function ProductSellingPricePage() {
  const { scopedBranchIdOrAll, topbarBranch } = useBranchScope();

  return (
    <section className="flex min-h-0 flex-1 flex-col gap-3">
      <header className="so-list-header">
        <h1 className="so-list-title">
          <Tags size={22} className="text-teal-700" aria-hidden="true" />
          Cấu hình giá bán
        </h1>
        <span className="text-sm text-slate-600">{topbarBranch.name}</span>
      </header>
      <SellingPriceList key={scopedBranchIdOrAll} storeId={scopedBranchIdOrAll} />
    </section>
  );
}

function SellingPriceList({ storeId }: { storeId: string }) {
  const queryClient = useQueryClient();
  const [keyword, setKeyword] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [pageIndex, setPageIndex] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [editTarget, setEditTarget] = useState<SellingPriceEditTarget | null>(null);
  const [editAnchorRect, setEditAnchorRect] = useState<DOMRect | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  const showToast = (message: string, type: ToastState['type'] = 'success') => {
    setToast({ id: Date.now().toString(), message, type });
    setTimeout(() => setToast(null), 3200);
  };

  const products = useQuery({
    queryKey: ['product-selling-prices', storeId, searchTerm, pageIndex, pageSize],
    queryFn: () =>
      storeProductApi.getStoreProducts({
        storeId,
        searchTerm,
        statusFilter: 'ALL',
        pageIndex,
        pageSize,
      }),
  });

  const updatePriceMutation = useMutation({
    mutationFn: async ({
      target,
      nextPrice,
      applyToAllUnits,
      formula,
    }: {
      target: SellingPriceEditTarget;
      nextPrice: number;
      applyToAllUnits: boolean;
      formula: PriceFormulaSpec;
    }) => {
      const item = (products.data?.items ?? []).find(
        (sp) => sp.productId === target.productId && sp.storeId === target.storeId
      );
      if (!item) {
        throw new Error('Không tìm thấy sản phẩm để cập nhật giá bán.');
      }

      const existingUnits = item.unitPrices ?? [];

      if (applyToAllUnits) {
        const allRows = getStoreProductUnits(item);
        const computedByUnit = allRows.map((row) => ({
          row,
          price: computeFormulaPrice(
            {
              costPrice: row.costPrice,
              lastImportPrice: row.lastImportPrice,
              currentSellingPrice: row.sellingPrice,
            },
            formula
          ),
        }));

        const baseComputed = computedByUnit.find((entry) => entry.row.isBaseUnit);
        const nextUnitPrices = computedByUnit.map(({ row, price }) => {
          const existing = existingUnits.find(
            (u) =>
              (row.unitId && u.unitId === row.unitId) ||
              cleanUnitDisplayName(u.unitName).toLowerCase() === row.displayUnitName.toLowerCase()
          );
          if (existing) {
            return { ...existing, price };
          }
          return {
            unitId: row.unitId,
            unitName: row.rawUnitName,
            conversionRate: row.conversionRate,
            price,
            isBaseUnit: row.isBaseUnit,
          };
        });

        await storeProductApi.updateProduct(item.storeId, item.productId, {
          retailPrice: baseComputed ? baseComputed.price : item.retailPrice,
          unitPrices: nextUnitPrices,
          status: item.status,
          shelfLocation: item.shelfLocation,
        });
        return;
      }

      const hasMatchingUnit = existingUnits.some(
        (u) =>
          (target.unitId && u.unitId === target.unitId) ||
          cleanUnitDisplayName(u.unitName).toLowerCase() ===
            cleanUnitDisplayName(target.unitName).toLowerCase()
      );

      const nextUnitPrices = hasMatchingUnit
        ? existingUnits.map((u) => {
            const matched =
              (target.unitId && u.unitId === target.unitId) ||
              cleanUnitDisplayName(u.unitName).toLowerCase() ===
                cleanUnitDisplayName(target.unitName).toLowerCase();
            return matched ? { ...u, price: nextPrice } : u;
          })
        : [
            ...existingUnits,
            {
              unitId: target.unitId,
              unitName: target.unitName,
              conversionRate: target.conversionRate,
              price: nextPrice,
              isBaseUnit: target.isBaseUnit,
            },
          ];

      await storeProductApi.updateProduct(item.storeId, item.productId, {
        retailPrice: target.isBaseUnit ? nextPrice : item.retailPrice,
        unitPrices: nextUnitPrices,
        status: item.status,
        shelfLocation: item.shelfLocation,
      });
    },
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: ['product-selling-prices'] });
      showToast(
        variables.applyToAllUnits
          ? `Đã cập nhật giá bán cho tất cả đơn vị của "${variables.target.productName}".`
          : `Đã cập nhật giá bán "${variables.target.productName} (${variables.target.unitName})" thành ${formatVND(variables.nextPrice)}.`,
        'success'
      );
      setEditTarget(null);
      setEditAnchorRect(null);
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : 'Không thể cập nhật giá bán.';
      showToast(msg, 'error');
    },
  });

  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSearchTerm(keyword.trim());
    setPageIndex(1);
  };

  const colCount = storeId === 'ALL' ? 8 : 7;

  return (
    <>
      <form
        className="so-list-filter so-list-filter-row psp-filter-form"
        onSubmit={handleSearch}
      >
        <input
          type="search"
          aria-label="Tìm sản phẩm"
          placeholder="Nhập mã hoặc tên sản phẩm"
          className="so-list-filter-input psp-filter-input focus-visible:outline-2 focus-visible:outline-teal-700"
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
        />
        <button
          type="submit"
          className="po-btn po-btn-primary psp-filter-submit"
        >
          <Search size={14} aria-hidden="true" />
          Tìm kiếm
        </button>
      </form>

      <div className="so-list-table-card">
        <div className="so-list-table-body">
          <table
            className="so-list-table so-list-table--readable psp-table"
            aria-label="Bảng giá bán sản phẩm"
          >
            <thead className="sticky top-0">
              <tr>
                <th scope="col" className="psp-th psp-th--image">
                  Ảnh
                </th>
                <th scope="col" className="psp-th psp-th--sku">
                  Mã hàng
                </th>
                <th scope="col" className="psp-th">
                  Tên sản phẩm
                </th>
                {storeId === 'ALL' && (
                  <th scope="col" className="psp-th psp-th--branch">
                    Chi nhánh
                  </th>
                )}
                <th scope="col" className="psp-th psp-th--unit">
                  Đơn vị
                </th>
                <th scope="col" className="psp-th psp-th--cost">
                  Giá vốn
                </th>
                <th scope="col" className="psp-th psp-th--last-import">
                  Giá nhập gần nhất
                </th>
                <th scope="col" className="psp-th psp-th--selling-price">
                  Giá bán hiện tại
                </th>
              </tr>
            </thead>
            <tbody>
              {(products.data?.items ?? []).map((item) => {
                const units = getStoreProductUnits(item);
                const span = units.length;

                return (
                  <Fragment key={item.id}>
                    {units.map((u, uIdx) => {
                      const isFirst = uIdx === 0;
                      const isLast = uIdx === span - 1;
                      const unitRowClass = isLast
                        ? 'psp-td-unit-row psp-td-unit-row--last'
                        : 'psp-td-unit-row';

                      return (
                        <tr key={`${item.id}::${u.key}`}>
                          {isFirst && (
                            <>
                              {/* 1. Hình sản phẩm (gộp theo mã hàng) */}
                              <td rowSpan={span} className="psp-td-group psp-td-image">
                                {item.imageUrl ? (
                                  <img
                                    src={item.imageUrl}
                                    alt={item.name}
                                    className="psp-product-img"
                                  />
                                ) : (
                                  <div
                                    aria-hidden="true"
                                    className="psp-product-img-placeholder"
                                  >
                                    <Package size={16} strokeWidth={1.8} />
                                  </div>
                                )}
                              </td>

                              {/* 2. Mã hàng (gộp theo mã hàng) */}
                              <td
                                rowSpan={span}
                                className="so-list-code psp-td-group psp-td-sku"
                              >
                                {item.sku}
                              </td>

                              {/* 3. Tên sản phẩm (gộp theo mã hàng) */}
                              <td rowSpan={span} className="psp-td-group psp-td-name">
                                {item.name}
                              </td>

                              {/* Optional Chi nhánh */}
                              {storeId === 'ALL' && (
                                <td rowSpan={span} className="psp-td-group psp-td-branch">
                                  {item.storeName}
                                </td>
                              )}
                            </>
                          )}

                          {/* 4. Đơn vị (mỗi đơn vị 1 dòng con trong cùng mã hàng) */}
                          <td className={`${unitRowClass} psp-td-unit`}>
                            <span className="psp-unit-label">
                              {u.displayUnitName}
                            </span>
                          </td>

                          {/* 5. Giá vốn */}
                          <td className={`${unitRowClass} psp-td-money`}>
                            {formatVND(u.costPrice)}
                          </td>

                          {/* 6. Giá nhập gần nhất */}
                          <td className={`${unitRowClass} psp-td-money`}>
                            {formatVND(u.lastImportPrice)}
                          </td>

                          {/* 7. Giá bán hiện tại */}
                          <td className={`${unitRowClass} psp-td-price-action`}>
                            <button
                              type="button"
                              className="psp-price-btn"
                              onClick={(e) => {
                                setEditAnchorRect(e.currentTarget.getBoundingClientRect());
                                setEditTarget({
                                  storeId: item.storeId,
                                  productId: item.productId,
                                  sku: item.sku,
                                  productName: item.name,
                                  unitId: u.unitId,
                                  unitName: u.displayUnitName,
                                  isBaseUnit: u.isBaseUnit,
                                  conversionRate: u.conversionRate,
                                  costPrice: u.costPrice,
                                  lastImportPrice: u.lastImportPrice,
                                  currentSellingPrice: u.sellingPrice,
                                  otherUnitsCount: Math.max(0, units.length - 1),
                                });
                              }}
                              title="Bấm để sửa giá bán hoặc tính theo công thức"
                              aria-label={`Sửa giá bán ${item.name} (${u.displayUnitName})`}
                            >
                              <span>{formatVND(u.sellingPrice)}</span>
                              <Pencil size={12.5} strokeWidth={2} color="#0066FF" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </Fragment>
                );
              })}
              {(products.isPending || products.isError || products.data?.total === 0) && (
                <tr>
                  <td colSpan={colCount} className="text-center">
                    {products.isPending ? (
                      <span role="status">Đang tải giá bán…</span>
                    ) : products.isError ? (
                      <div role="alert" className="flex flex-wrap items-center justify-center gap-2">
                        Không thể tải giá bán.
                        <button
                          type="button"
                          className="po-btn po-btn-secondary"
                          onClick={() => void products.refetch()}
                        >
                          Thử lại
                        </button>
                      </div>
                    ) : (
                      <span>Không tìm thấy sản phẩm.</span>
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {products.isSuccess && (
          <TablePagination
            currentPage={pageIndex}
            pageSize={pageSize}
            totalItems={products.data.total}
            onPageChange={setPageIndex}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setPageIndex(1);
            }}
            itemLabel="sản phẩm"
          />
        )}
      </div>

      <SellingPriceFormulaModal
        target={editTarget}
        anchorRect={editAnchorRect}
        isSaving={updatePriceMutation.isPending}
        onClose={() => {
          setEditTarget(null);
          setEditAnchorRect(null);
        }}
        onSave={(target, nextPrice, options) =>
          updatePriceMutation.mutate({
            target,
            nextPrice,
            applyToAllUnits: options.applyToAllUnits,
            formula: options.formula,
          })
        }
      />

      <AdminToast toast={toast} onClose={() => setToast(null)} />
    </>
  );
}
