import { PRODUCT_CATEGORIES as CATEGORIES, DEFAULT_PRODUCT_CATEGORY } from '../../lib/productCategories';
import AuthedImage from '../ui/AuthedImage';
import { useState, useEffect, type ChangeEvent } from 'react';
import { Link } from 'react-router-dom';
import { isDeskOnly } from '../../lib/roles';
import { listProducts, createProduct, updateProduct, deleteProduct } from '../../api/products';
import { KeepPriceButton, MarkupBadge, PriceOptionsEditor } from './ProductPricingCells';
import { useAction } from '../../hooks/useAction';
import { uploadFile } from '../../api/uploads';
import type { Product, CreateProductRequest } from '../../types/product';
import Spinner from '../ui/Spinner';
import SearchBox from '../ui/SearchBox';
import { matchesSearch } from '../../lib/search';
import { formatMoney } from '../../lib/money';


interface Props {
  portalId: string;
  onProductsChange?: (products: Product[]) => void;
}

interface EditingCell {
  productId: string;
  field: 'name' | 'category' | 'base_price' | 'base_cost' | 'markup_multiplier' | 'floor_multiplier' | 'pack_size' | 'status' | 'previous_dm_order_number' | 'max_order_quantity' | 'lead_time_band' | 'outsourced';
  value: string | number;
}

/** What the region calls each editable column when a cell is saved ("Max packs saved"). */
const FIELD_LABELS: Record<EditingCell['field'], string> = {
  name: 'Name',
  category: 'Category',
  base_price: 'Price',
  base_cost: 'Cost',
  markup_multiplier: 'Markup',
  floor_multiplier: 'Floor',
  pack_size: 'Pack size',
  status: 'Status',
  previous_dm_order_number: 'DocketManager order #',
  max_order_quantity: 'Max packs',
  lead_time_band: 'Lead time',
  outsourced: 'Outsourced',
};

export default function ProductManagementGrid({ portalId, onProductsChange }: Props) {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [editingCell, setEditingCell] = useState<EditingCell | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'name' | 'category' | 'base_price' | 'status'>('name');
  const [sortAsc, setSortAsc] = useState(true);
  const [groupByCategory, setGroupByCategory] = useState(false);
  // The missing-number view (ruling 2026-10-20): products whose exact-reorder
  // note cannot name a DocketManager order yet.
  const [onlyMissingNumber, setOnlyMissingNumber] = useState(false);
  const [optionsFor, setOptionsFor] = useState<Product | null>(null);
  const replaceProduct = (updated: Product) => {
    setProducts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    setOptionsFor((current) => (current && current.id === updated.id ? updated : current));
  };

  // Load products
  useEffect(() => {
    loadProducts();
  }, [portalId]);

  const loadProducts = async () => {
    setLoading(true);
    try {
      const prods = await listProducts(portalId);
      setProducts(prods);
      onProductsChange?.(prods);
    } catch {
      // silently fail
    } finally {
      setLoading(false);
    }
  };

  // Every mutation on this grid reports through the status region (30 Oct 2026).
  const saveCell = useAction(
    'Product',
    async (productId: string, data: Partial<CreateProductRequest>, label: string) => ({
      updated: await updateProduct(portalId, productId, data),
      label,
    }),
    { success: ({ label }) => `${label} saved` },
  );
  const bulkDeleteAction = useAction(
    'Delete products',
    async (ids: string[]) => {
      await Promise.all(ids.map((id) => deleteProduct(portalId, id)));
      return ids.length;
    },
    { success: (count) => `${count} product${count === 1 ? '' : 's'} deleted` },
  );
  const bulkUpdate = useAction(
    'Update products',
    (ids: string[], data: Partial<CreateProductRequest>) =>
      Promise.all(ids.map((id) => updateProduct(portalId, id, data))),
    { success: (updated) => `${updated.length} product${updated.length === 1 ? '' : 's'} updated` },
  );
  const fileUpload = useAction('Upload', (file: File) => uploadFile(file), {
    success: 'File uploaded. Processing will be implemented soon.',
  });
  const addProduct = useAction(
    'New product',
    () =>
      createProduct(portalId, {
        name: 'New Product',
        category: DEFAULT_PRODUCT_CATEGORY,
        description: '',
        sizes: [],
        colors: [],
        pricing_tiers: [],
        mockup_urls: [],
        min_order_qty: 1,
      }),
    { success: 'New product added' },
  );
  const uploadingFile = fileUpload.pending;

  // Bulk select handlers
  const toggleSelect = (id: string) => {
    const newSet = new Set(selectedIds);
    if (newSet.has(id)) {
      newSet.delete(id);
    } else {
      newSet.add(id);
    }
    setSelectedIds(newSet);
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === filteredProducts.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredProducts.map((p) => p.id)));
    }
  };

  // Inline editing handlers
  const startEdit = (productId: string, field: EditingCell['field'], currentValue: string | number) => {
    setEditingCell({ productId, field, value: currentValue });
  };

  const saveEdit = async () => {
    if (!editingCell) return;
    const product = products.find((p) => p.id === editingCell.productId);
    if (!product) return;

    const updateData: Partial<CreateProductRequest> = {
      [editingCell.field]:
        editingCell.field === 'base_price' ||
        editingCell.field === 'base_cost' ||
        editingCell.field === 'markup_multiplier'
          ? parseFloat(editingCell.value as string)
          : editingCell.field === 'floor_multiplier'
            ? editingCell.value === '' || editingCell.value == null
              ? null
              : parseFloat(editingCell.value as string)
            : editingCell.field === 'pack_size'
              ? Math.max(1, Math.trunc(Number(editingCell.value)) || 1)
              : editingCell.field === 'previous_dm_order_number'
                ? String(editingCell.value).trim() || null
                : editingCell.field === 'max_order_quantity'
                  ? (String(editingCell.value).trim() === '' ? null : Math.max(1, Math.trunc(Number(editingCell.value)) || 1))
                  : editingCell.field === 'lead_time_band'
                    ? (String(editingCell.value).trim() === '' ? null : String(editingCell.value))
                    : editingCell.field === 'outsourced'
                      ? editingCell.value === 'yes'
                      : editingCell.value,
    };

    // A refusal — a draft cannot be activated without a price (13 Oct 2026) —
    // reaches the region with the server's reason; a save says which column.
    const result = await saveCell.run(product.id, updateData, FIELD_LABELS[editingCell.field]);
    setEditingCell(null);
    if (!result) return;
    const { updated } = result;
    setProducts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    onProductsChange?.(products.map((p) => (p.id === updated.id ? updated : p)));
  };

  const cancelEdit = () => {
    setEditingCell(null);
  };

  // Bulk actions
  const bulkDelete = async () => {
    if (selectedIds.size === 0) return;
    if (!confirm(`Delete ${selectedIds.size} product(s)?`)) return;

    const deleted = await bulkDeleteAction.run(Array.from(selectedIds));
    if (deleted === undefined) return;
    setProducts((prev) => prev.filter((p) => !selectedIds.has(p.id)));
    setSelectedIds(new Set());
    onProductsChange?.(products.filter((p) => !selectedIds.has(p.id)));
  };

  const bulkChangeCategory = async () => {
    if (selectedIds.size === 0) return;
    const newCategory = prompt('Enter new category:', DEFAULT_PRODUCT_CATEGORY);
    if (!newCategory) return;

    const updated = await bulkUpdate.run(Array.from(selectedIds), { category: newCategory });
    if (!updated) return;
    setProducts((prev) =>
      prev.map((p) => {
        const match = updated.find((u) => u.id === p.id);
        return match || p;
      })
    );
    setSelectedIds(new Set());
    onProductsChange?.(products);
  };

  const bulkChangePrice = async () => {
    if (selectedIds.size === 0) return;
    const priceStr = prompt('Enter new base price:');
    if (!priceStr) return;
    const newPrice = parseFloat(priceStr);
    if (isNaN(newPrice)) return;

    const updated = await bulkUpdate.run(Array.from(selectedIds), { base_price: newPrice });
    if (!updated) return;
    setProducts((prev) =>
      prev.map((p) => {
        const match = updated.find((u) => u.id === p.id);
        return match || p;
      })
    );
    setSelectedIds(new Set());
    onProductsChange?.(products);
  };

  // AI product creation
  // File upload handler
  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // For now, just upload the file - backend will handle processing
    // In future, we'll have endpoints for CSV/PDF/image processing
    await fileUpload.run(file);
    e.target.value = ''; // Reset input
  };

  // Add new blank row
  const addBlankRow = async () => {
    const newProduct = await addProduct.run();
    if (!newProduct) return;
    setProducts((prev) => [newProduct, ...prev]);
    onProductsChange?.([newProduct, ...products]);
  };

  // Sorting
  const handleSort = (field: typeof sortBy) => {
    if (sortBy === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortBy(field);
      setSortAsc(true);
    }
  };

  // Filter and sort
  const filteredProducts = products
    .filter((p) => !onlyMissingNumber || !p.previous_dm_order_number)
    .filter((p) => matchesSearch(searchQuery, [p.name, p.category, p.sku]))
    .sort((a, b) => {
      let aVal: string | number | null = a[sortBy] ?? '';
      let bVal: string | number | null = b[sortBy] ?? '';

      if (typeof aVal === 'number' && typeof bVal === 'number') {
        return sortAsc ? aVal - bVal : bVal - aVal;
      }

      const aStr = String(aVal).toLowerCase();
      const bStr = String(bVal).toLowerCase();
      if (aStr < bStr) return sortAsc ? -1 : 1;
      if (aStr > bStr) return sortAsc ? 1 : -1;
      return 0;
    });

  // Group by category if enabled
  const groupedProducts: Record<string, Product[]> = {};
  if (groupByCategory) {
    filteredProducts.forEach((p) => {
      const cat = p.category || 'Uncategorized';
      if (!groupedProducts[cat]) groupedProducts[cat] = [];
      groupedProducts[cat].push(p);
    });
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Spinner className="h-8 w-8 text-teak-dark" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header Actions */}
      <div className="flex items-center justify-between gap-4">
        {/* Search */}
        <SearchBox
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search products..."
          aria-label="Search products"
        />
        <label className="flex items-center gap-2 text-sm text-gray-700" title="Products whose exact-reorder note cannot name a DocketManager order yet">
          <input
            type="checkbox"
            checked={onlyMissingNumber}
            onChange={(e) => setOnlyMissingNumber(e.target.checked)}
            className="rounded border-gray-300 text-teak focus:ring-teak"
          />
          Missing DocketManager order #
          {onlyMissingNumber && (
            <span className="text-xs text-gray-500">({filteredProducts.length})</span>
          )}
        </label>

        {/* Action Buttons */}
        <div className="flex items-center gap-2">
          <button
            onClick={addBlankRow}
            className="rounded-md bg-teak-dark px-4 py-2 text-sm font-medium text-white hover:bg-teak"
          >
            + Add Product
          </button>

          <label className="cursor-pointer rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">
            {uploadingFile ? 'Uploading...' : 'Import from File'}
            <input
              type="file"
              accept=".csv,.xlsx,.pdf,image/*"
              onChange={handleFileUpload}
              disabled={uploadingFile}
              className="hidden"
            />
          </label>

          {/* S2 F2: bulk reprice is Admin's, hidden for Desk. */}
          {!isDeskOnly() && (
          <Link
            to={`/portals/${portalId}/products/reprice`}
            className="rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            Bulk reprice
          </Link>
          )}

          <label className="flex items-center gap-2 text-sm text-gray-600">
            <input
              type="checkbox"
              checked={groupByCategory}
              onChange={(e) => setGroupByCategory(e.target.checked)}
              className="rounded border-gray-300 text-teak focus:ring-teak"
            />
            Group by category
          </label>
        </div>
      </div>

      {/* Bulk Actions Bar */}
      {selectedIds.size > 0 && (
        <div className="flex items-center justify-between rounded-lg bg-blue-50 px-4 py-3 border border-blue-200">
          <span className="text-sm font-medium text-blue-900">
            {selectedIds.size} product(s) selected
          </span>
          <div className="flex gap-2">
            <button
              onClick={bulkChangeCategory}
              className="rounded-md bg-white px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 border border-gray-300"
            >
              Change Category
            </button>
            <button
              onClick={bulkChangePrice}
              className="rounded-md bg-white px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 border border-gray-300"
            >
              Change Price
            </button>
            <button
              onClick={bulkDelete}
              className="rounded-md bg-red-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-700"
            >
              Delete Selected
            </button>
          </div>
        </div>
      )}

      {/* Product Grid */}
      {filteredProducts.length === 0 ? (
        <div className="rounded-lg border-2 border-dashed border-gray-300 p-12 text-center">
          <p className="text-sm text-gray-500">No products yet. Add your first product.</p>
        </div>
      ) : groupByCategory ? (
        // Grouped view
        <div className="space-y-6">
          {Object.entries(groupedProducts).map(([category, prods]) => (
            <div key={category}>
              <h3 className="mb-2 text-sm font-semibold text-gray-700 uppercase tracking-wide">
                {CATEGORIES.find((c) => c.value === category)?.label || category} ({prods.length})
              </h3>
              <ProductTable
                products={prods}
                selectedIds={selectedIds}
                editingCell={editingCell}
                onToggleSelect={toggleSelect}
                onToggleSelectAll={toggleSelectAll}
                onStartEdit={startEdit}
                onSaveEdit={saveEdit}
                onCancelEdit={cancelEdit}
                onEditChange={(value) => setEditingCell(editingCell ? { ...editingCell, value } : null)}
                onSort={handleSort}
                sortBy={sortBy}
                sortAsc={sortAsc}
                portalId={portalId}
                onProductUpdated={replaceProduct}
                onEditOptions={setOptionsFor}
                onDelete={async (id) => {
                  await deleteProduct(portalId, id);
                  setProducts((prev) => prev.filter((p) => p.id !== id));
                  onProductsChange?.(products.filter((p) => p.id !== id));
                }}
              />
            </div>
          ))}
        </div>
      ) : (
        // Flat view
        <ProductTable
          products={filteredProducts}
          selectedIds={selectedIds}
          editingCell={editingCell}
          onToggleSelect={toggleSelect}
          onToggleSelectAll={toggleSelectAll}
          onStartEdit={startEdit}
          onSaveEdit={saveEdit}
          onCancelEdit={cancelEdit}
          onEditChange={(value) => setEditingCell(editingCell ? { ...editingCell, value } : null)}
          onSort={handleSort}
          sortBy={sortBy}
          sortAsc={sortAsc}
          portalId={portalId}
          onProductUpdated={replaceProduct}
          onEditOptions={setOptionsFor}
          onDelete={async (id) => {
            await deleteProduct(portalId, id);
            setProducts((prev) => prev.filter((p) => p.id !== id));
            onProductsChange?.(products.filter((p) => p.id !== id));
          }}
        />
      )}
      {optionsFor && (
        <PriceOptionsEditor
          portalId={portalId}
          product={optionsFor}
          onClose={() => setOptionsFor(null)}
          onUpdated={replaceProduct}
        />
      )}
    </div>
  );
}

/* ---- Product Table Component ---- */

interface ProductTableProps {
  products: Product[];
  selectedIds: Set<string>;
  editingCell: EditingCell | null;
  onToggleSelect: (id: string) => void;
  onToggleSelectAll: () => void;
  onStartEdit: (productId: string, field: EditingCell['field'], currentValue: string | number) => void;
  onSaveEdit: () => void;
  onCancelEdit: () => void;
  onEditChange: (value: string | number) => void;
  onSort: (field: 'name' | 'category' | 'base_price' | 'status') => void;
  sortBy: string;
  sortAsc: boolean;
  portalId: string;
  onProductUpdated: (product: Product) => void;
  onEditOptions: (product: Product) => void;
  onDelete: (id: string) => Promise<void>;
}

function ProductTable({
  products,
  selectedIds,
  editingCell,
  onToggleSelect,
  onToggleSelectAll,
  onStartEdit,
  onSaveEdit,
  onCancelEdit,
  onEditChange,
  onSort,
  sortBy,
  sortAsc,
  portalId,
  onProductUpdated,
  onEditOptions,
  onDelete,
}: ProductTableProps) {
  return (
    <div className="overflow-x-auto rounded-lg border border-gray-200">
      <table className="min-w-full divide-y divide-gray-200">
        <thead className="bg-gray-50">
          <tr>
            <th className="w-12 px-4 py-3">
              <input
                type="checkbox"
                checked={selectedIds.size === products.length && products.length > 0}
                onChange={onToggleSelectAll}
                className="rounded border-gray-300 text-teak focus:ring-teak"
              />
            </th>
            <th className="w-16 px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
              Image
            </th>
            <th
              onClick={() => onSort('name')}
              className="cursor-pointer px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase hover:text-gray-700"
            >
              Name {sortBy === 'name' && (sortAsc ? '↑' : '↓')}
            </th>
            <th
              onClick={() => onSort('category')}
              className="cursor-pointer px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase hover:text-gray-700"
            >
              Category {sortBy === 'category' && (sortAsc ? '↑' : '↓')}
            </th>
            <th
              onClick={() => onSort('base_price')}
              className="cursor-pointer px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase hover:text-gray-700"
            >
              Price / pack {sortBy === 'base_price' && (sortAsc ? '↑' : '↓')}
            </th>
            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase" title="Vendor cost per pack (never shown to buyers)">
              Cost
            </th>
            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase" title="The markup the published price gives today; click to re-price from cost at a multiplier">
              Markup
            </th>
            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase" title="Lowest acceptable markup; below it you are alerted to decide">
              Floor
            </th>
            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
              Pack size
            </th>
            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase" title="The most packs a buyer may order per order (ruling 2026-10-21). Blank = no cap. Above it the storefront refuses and names the support contact. The price never changes.">
              Max packs
            </th>
            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase" title="RGI's production lead time for this product. Orders are grouped by it: items with the same lead time ship and are invoiced together. A product with no lead time holds its group until someone sets it (H v3).">
              Lead time
            </th>
            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase" title="An outsourced product is always its own group: it never shares a shipment with other items.">
              Outsourced
            </th>
            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase" title="The DocketManager order number of this product's last job; an exact reorder's note says “Print as DocketManager order #…”. Filled in by every push Teaky makes; enter it by hand for history.">
              Prev. DM order #
            </th>
            <th
              onClick={() => onSort('status')}
              className="cursor-pointer px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase hover:text-gray-700"
            >
              Status {sortBy === 'status' && (sortAsc ? '↑' : '↓')}
            </th>
            <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">
              Actions
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-200 bg-white">
          {products.map((product) => (
            <tr key={product.id} className={selectedIds.has(product.id) ? 'bg-blue-50' : ''}>
              <td className="px-4 py-3">
                <input
                  type="checkbox"
                  checked={selectedIds.has(product.id)}
                  onChange={() => onToggleSelect(product.id)}
                  className="rounded border-gray-300 text-teak focus:ring-teak"
                />
              </td>
              <td className="px-4 py-3">
                {product.mockup_urls && product.mockup_urls.length > 0 ? (
                  <AuthedImage
                    src={product.mockup_urls[0]}
                    alt=""
                    className="h-10 w-10 rounded border object-cover"
                  />
                ) : (
                  <div className="h-10 w-10 rounded border bg-gray-100 flex items-center justify-center text-xs text-gray-400">
                    No img
                  </div>
                )}
              </td>
              <td
                className="px-4 py-3 text-sm text-gray-900 cursor-pointer hover:bg-gray-50"
                onClick={() => onStartEdit(product.id, 'name', product.name)}
              >
                {editingCell?.productId === product.id && editingCell.field === 'name' ? (
                  <input
                    type="text"
                    value={editingCell.value as string}
                    onChange={(e) => onEditChange(e.target.value)}
                    onBlur={onSaveEdit}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') onSaveEdit();
                      if (e.key === 'Escape') onCancelEdit();
                    }}
                    autoFocus
                    className="w-full rounded border border-blue-300 px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                ) : (
                  <span className="font-medium">{product.name}</span>
                )}
              </td>
              <td
                className="px-4 py-3 text-sm text-gray-600 cursor-pointer hover:bg-gray-50"
                onClick={() => onStartEdit(product.id, 'category', product.category || '')}
              >
                {editingCell?.productId === product.id && editingCell.field === 'category' ? (
                  <select
                    value={editingCell.value as string}
                    onChange={(e) => onEditChange(e.target.value)}
                    onBlur={onSaveEdit}
                    autoFocus
                    className="w-full rounded border border-blue-300 px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                ) : (
                  CATEGORIES.find((c) => c.value === product.category)?.label || product.category
                )}
              </td>
              <td
                className="px-4 py-3 text-sm text-gray-900 cursor-pointer hover:bg-gray-50"
                onClick={() => onStartEdit(product.id, 'base_price', product.base_price || 0)}
              >
                {editingCell?.productId === product.id && editingCell.field === 'base_price' ? (
                  <input
                    type="number"
                    step="0.01"
                    value={editingCell.value as number}
                    onChange={(e) => onEditChange(parseFloat(e.target.value) || 0)}
                    onBlur={onSaveEdit}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') onSaveEdit();
                      if (e.key === 'Escape') onCancelEdit();
                    }}
                    autoFocus
                    className="w-24 rounded border border-blue-300 px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                ) : (
                  <span className="inline-flex items-center gap-1">
                    {formatMoney(product.base_price)}
                    {product.price_locked && (
                      <span
                        title="Price set by hand; bulk reprice skips it"
                        aria-label="Price locked"
                        className="text-xs text-gray-400"
                      >
                        🔒
                      </span>
                    )}
                  </span>
                )}
              </td>
              <td
                className="px-4 py-3 text-sm text-gray-900 cursor-pointer hover:bg-gray-50"
                onClick={() => onStartEdit(product.id, 'base_cost', product.base_cost ?? '')}
                title="Vendor cost per pack"
              >
                {editingCell?.productId === product.id && editingCell.field === 'base_cost' ? (
                  <input
                    type="number"
                    step="0.01"
                    value={editingCell.value as number | string}
                    onChange={(e) => onEditChange(e.target.value)}
                    onBlur={onSaveEdit}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') onSaveEdit();
                      if (e.key === 'Escape') onCancelEdit();
                    }}
                    autoFocus
                    className="w-24 rounded border border-blue-300 px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                ) : product.cost_unknown ?? product.base_cost == null ? (
                  <span className="text-amber-700">cost not recorded</span>
                ) : (
                  formatMoney(product.base_cost)
                )}
              </td>
              <td
                className="px-4 py-3 text-sm text-gray-900 cursor-pointer hover:bg-gray-50"
                onClick={() => onStartEdit(product.id, 'markup_multiplier', product.markup_multiplier ?? '')}
                title="Enter a multiplier to re-price from cost"
              >
                {editingCell?.productId === product.id && editingCell.field === 'markup_multiplier' ? (
                  <input
                    type="number"
                    step="0.01"
                    value={editingCell.value as number | string}
                    onChange={(e) => onEditChange(e.target.value)}
                    onBlur={onSaveEdit}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') onSaveEdit();
                      if (e.key === 'Escape') onCancelEdit();
                    }}
                    autoFocus
                    className="w-20 rounded border border-blue-300 px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                ) : (
                  <MarkupBadge effective={product.effective_multiplier} floor={product.floor_multiplier} belowFloor={product.below_floor} pending={product.floor_alert_pending} />
                )}
              </td>
              <td
                className="px-4 py-3 text-sm text-gray-900 cursor-pointer hover:bg-gray-50"
                onClick={() => onStartEdit(product.id, 'floor_multiplier', product.floor_multiplier ?? '')}
                title="Lowest acceptable markup (e.g. 1.40)"
              >
                {editingCell?.productId === product.id && editingCell.field === 'floor_multiplier' ? (
                  <input
                    type="number"
                    step="0.01"
                    value={editingCell.value as number | string}
                    onChange={(e) => onEditChange(e.target.value)}
                    onBlur={onSaveEdit}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') onSaveEdit();
                      if (e.key === 'Escape') onCancelEdit();
                    }}
                    autoFocus
                    className="w-20 rounded border border-blue-300 px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                ) : (
                  product.floor_multiplier ? `${Number(product.floor_multiplier).toFixed(2)}×` : '—'
                )}
              </td>
              <td
                className="px-4 py-3 text-sm text-gray-900 cursor-pointer hover:bg-gray-50"
                onClick={() => onStartEdit(product.id, 'pack_size', product.pack_size ?? 1)}
                title="Pieces per pack: buyers order packs, the price is per pack"
              >
                {editingCell?.productId === product.id && editingCell.field === 'pack_size' ? (
                  <input
                    type="number"
                    min={1}
                    step={1}
                    value={editingCell.value as number}
                    onChange={(e) => onEditChange(parseInt(e.target.value, 10) || 1)}
                    onBlur={onSaveEdit}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') onSaveEdit();
                      if (e.key === 'Escape') onCancelEdit();
                    }}
                    autoFocus
                    className="w-20 rounded border border-blue-300 px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                ) : (
                  (product.pack_size ?? 1).toLocaleString('en-US')
                )}
              </td>
              <td
                className="px-4 py-3 text-sm text-gray-700 cursor-pointer hover:bg-gray-50"
                onClick={() => onStartEdit(product.id, 'max_order_quantity', product.max_order_quantity ?? '')}
              >
                {editingCell?.productId === product.id && editingCell.field === 'max_order_quantity' ? (
                  <input
                    type="number"
                    min={1}
                    step={1}
                    value={editingCell.value as number | string}
                    onChange={(e) => onEditChange(e.target.value)}
                    onBlur={onSaveEdit}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') onSaveEdit();
                      if (e.key === 'Escape') onCancelEdit();
                    }}
                    autoFocus
                    placeholder="no cap"
                    className="w-20 rounded border border-blue-300 px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                ) : product.max_order_quantity != null ? (
                  product.max_order_quantity.toLocaleString('en-US')
                ) : (
                  <span className="text-gray-400">no cap</span>
                )}
              </td>
              <td
                className="px-4 py-3 text-sm text-gray-700 cursor-pointer hover:bg-gray-50"
                onClick={() => onStartEdit(product.id, 'lead_time_band', product.lead_time_band ?? '')}
              >
                {editingCell?.productId === product.id && editingCell.field === 'lead_time_band' ? (
                  <select
                    value={editingCell.value as string}
                    onChange={(e) => onEditChange(e.target.value)}
                    onBlur={onSaveEdit}
                    autoFocus
                    className="rounded border border-blue-300 px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">not set</option>
                    <option value="days_2_5">2–5 days</option>
                    <option value="days_7_10">7–10 days</option>
                  </select>
                ) : product.lead_time_band === 'days_2_5' ? (
                  '2–5 days'
                ) : product.lead_time_band === 'days_7_10' ? (
                  '7–10 days'
                ) : (
                  <span className="text-amber-700">not set</span>
                )}
              </td>
              <td
                className="px-4 py-3 text-sm text-gray-700 cursor-pointer hover:bg-gray-50"
                onClick={() => onStartEdit(product.id, 'outsourced', product.outsourced ? 'yes' : 'no')}
              >
                {editingCell?.productId === product.id && editingCell.field === 'outsourced' ? (
                  <select
                    value={editingCell.value as string}
                    onChange={(e) => onEditChange(e.target.value)}
                    onBlur={onSaveEdit}
                    autoFocus
                    className="rounded border border-blue-300 px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="no">no</option>
                    <option value="yes">yes — its own group</option>
                  </select>
                ) : product.outsourced ? (
                  'yes'
                ) : (
                  <span className="text-gray-400">no</span>
                )}
              </td>
              <td
                className="px-4 py-3 text-sm text-gray-700 cursor-pointer hover:bg-gray-50"
                onClick={() => onStartEdit(product.id, 'previous_dm_order_number', product.previous_dm_order_number ?? '')}
              >
                {editingCell?.productId === product.id && editingCell.field === 'previous_dm_order_number' ? (
                  <input
                    type="text"
                    value={editingCell.value as string}
                    onChange={(e) => onEditChange(e.target.value)}
                    onBlur={onSaveEdit}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') onSaveEdit();
                      if (e.key === 'Escape') onCancelEdit();
                    }}
                    autoFocus
                    maxLength={100}
                    className="w-24 rounded border border-blue-300 px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                ) : product.previous_dm_order_number ? (
                  <span className="font-mono">#{product.previous_dm_order_number}</span>
                ) : (
                  <span className="text-amber-700">none on file</span>
                )}
              </td>
              <td
                className="px-4 py-3 cursor-pointer hover:bg-gray-50"
                onClick={() => onStartEdit(product.id, 'status', product.status || 'draft')}
              >
                {editingCell?.productId === product.id && editingCell.field === 'status' ? (
                  <select
                    value={editingCell.value as string}
                    onChange={(e) => onEditChange(e.target.value)}
                    onBlur={onSaveEdit}
                    autoFocus
                    className="rounded border border-blue-300 px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="draft">Draft (not for sale)</option>
                    <option value="active">Active (on the storefront)</option>
                    <option value="archived">Archived</option>
                  </select>
                ) : (
                  <span
                    className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                      product.status === 'active'
                        ? 'bg-green-100 text-green-800'
                        : product.status === 'draft'
                          ? 'bg-gray-100 text-gray-800'
                          : 'bg-red-100 text-red-800'
                    }`}
                  >
                    {product.status}
                  </span>
                )}
              </td>
              <td className="px-4 py-3 text-right space-x-3 whitespace-nowrap">
                {product.floor_alert_pending && (
                  <KeepPriceButton portalId={portalId} product={product} onUpdated={onProductUpdated} />
                )}
                <button
                  onClick={() => onEditOptions(product)}
                  className="text-sm text-gray-700 hover:text-gray-900"
                >
                  Options{product.price_options && product.price_options.length > 0 ? ` (${product.price_options.length})` : ''}
                  {product.price_options?.some((o) => o.floor_alert_pending) ? ' •' : ''}
                </button>
                <button
                  onClick={() => onDelete(product.id)}
                  className="text-sm text-red-600 hover:text-red-800"
                >
                  Delete
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
