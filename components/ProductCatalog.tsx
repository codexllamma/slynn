'use client';

import { useState, useMemo } from 'react';
import {
  updateProductStock,
  updateProduct,
  addProductImageRecord,
  deleteProductImageRecord,
  uploadProductMediaAction,
  triggerMarketplaceSyncAction,
  syncProductSkuAction,
  downloadCsvTemplateAction,
} from '@/app/actions';
import type { HealthResponse } from '@/lib/api';
import { getProductImage } from '@/lib/productImages';
import { CsvIngestModal } from './CsvIngestModal';

const CHANNEL_TABS: Array<{ key: 'ALL' | 'ONLINE_RETAIL' | 'OFFLINE_RETAIL' | 'WHOLESALE'; label: string }> = [
  { key: 'ALL', label: 'All' },
  { key: 'ONLINE_RETAIL', label: 'Online Retail' },
  { key: 'OFFLINE_RETAIL', label: 'Offline Retail' },
  { key: 'WHOLESALE', label: 'Wholesale' },
];

export function ProductCatalog({
  products,
  health = null,
  showToast,
  onApiError,
}: {
  products: any[];
  health?: HealthResponse | null;
  showToast?: (msg: string, type: 'info' | 'success' | 'error') => void;
  onApiError?: (code?: string, message?: string) => void;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [newStock, setNewStock] = useState<number>(0);
  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState<'ALL' | 'ONLINE_RETAIL' | 'OFFLINE_RETAIL' | 'WHOLESALE'>('ALL');

  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [editData, setEditData] = useState<any>({});
  const [isUploading, setIsUploading] = useState(false);
  const [syncingAll, setSyncingAll] = useState(false);
  const [syncingSku, setSyncingSku] = useState<string | null>(null);
  const [downloadingTemplate, setDownloadingTemplate] = useState(false);
  const [isCsvModalOpen, setIsCsvModalOpen] = useState(false);

  const meeshoEnabled = health?.meesho?.enabled !== false;
  const syncChannelLabel = meeshoEnabled ? 'Flipkart & Meesho' : 'Flipkart';

  const handleEditProduct = (product: any) => {
    setEditingProductId(product.id);
    setEditData({
      name: product.name || '',
      sku: product.sku || '',
      description: product.description || '',
      category: product.category || '',
      salesCategory: product.salesCategory || 'OFFLINE_RETAIL',
      color: product.color || '',
      printName: product.printName || '',
      basePrice: product.basePrice || 0,
    });
  };

  const handleSaveProduct = async (id: string) => {
    const res = await updateProduct(id, {
      name: editData.name,
      sku: editData.sku,
      description: editData.description,
      category: editData.category,
      salesCategory: editData.salesCategory,
      color: editData.color,
      printName: editData.printName,
      basePrice: Number(editData.basePrice),
    });
    if (res.success) {
      setEditingProductId(null);
      showToast?.('Product updated successfully.', 'success');
    } else {
      onApiError?.(res.code, res.error);
      showToast?.(res.error || 'Error updating product', 'error');
    }
  };

  const handleDeleteImage = async (imageId: string) => {
    if (confirm('Are you sure you want to delete this photo?')) {
      const res = await deleteProductImageRecord(imageId);
      if (res.success) {
        showToast?.('Photo deleted.', 'success');
      } else {
        onApiError?.(res.code, res.error);
        showToast?.(res.error || 'Error deleting photo', 'error');
      }
    }
  };

  const handleAddImage = async (productId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const uploadRes = await uploadProductMediaAction(formData);
      if (!uploadRes.success || !uploadRes.url) {
        onApiError?.(uploadRes.code, uploadRes.error);
        showToast?.(uploadRes.error || 'Error uploading photo', 'error');
        return;
      }
      const addRes = await addProductImageRecord(productId, uploadRes.url);
      if (addRes.success) {
        showToast?.('Photo added.', 'success');
      } else {
        onApiError?.(addRes.code, addRes.error);
        showToast?.(addRes.error || 'Error saving photo record', 'error');
      }
    } finally {
      setIsUploading(false);
      e.target.value = '';
    }
  };

  const handleSave = async (variantId: string) => {
    const res = await updateProductStock(variantId, newStock);
    if (res.success) {
      setEditingId(null);
      showToast?.('Stock updated successfully.', 'success');
    } else {
      onApiError?.(res.code, res.error);
      showToast?.(res.error || 'Error updating stock', 'error');
    }
  };

  const handleSync = async (product: any) => {
    if (!product.sku) {
      showToast?.('Add a SKU to this product before syncing to marketplaces.', 'error');
      return;
    }
    setSyncingSku(product.sku);
    try {
      const res = await syncProductSkuAction(product.sku);
      if (res.success && res.data) {
        const shadow = res.data.shadow_mode ?? health?.shadow_mode;
        if (shadow) {
          showToast?.(`${product.name} (${product.sku}) — Logged in Shadow Mode`, 'info');
        } else {
          showToast?.(`${product.name} synced to ${syncChannelLabel}!`, 'success');
        }
      } else {
        onApiError?.(res.code, res.error);
        showToast?.(res.error || `Sync failed for ${product.sku}`, 'error');
      }
    } finally {
      setSyncingSku(null);
    }
  };

  const handleSyncAll = async () => {
    setSyncingAll(true);
    try {
      const res = await triggerMarketplaceSyncAction();
      if (res.success && res.data) {
        const shadow = res.data.shadow_mode ?? health?.shadow_mode;
        const count = res.data.synced_count;
        if (shadow) {
          showToast?.(
            `Sync triggered — Logged in Shadow Mode${typeof count === 'number' ? ` (${count} SKUs)` : ''}`,
            'info'
          );
        } else {
          showToast?.(
            `Synced ${typeof count === 'number' ? `${count} SKUs` : 'catalog'} to ${syncChannelLabel}!`,
            'success'
          );
        }
      } else {
        onApiError?.(res.code, res.error);
        showToast?.(res.error || 'Marketplace sync failed', 'error');
      }
    } finally {
      setSyncingAll(false);
    }
  };

  const handleDownloadTemplate = async () => {
    setDownloadingTemplate(true);
    try {
      const res = await downloadCsvTemplateAction();
      if (res.success && res.csv !== undefined) {
        const blob = new Blob([res.csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'master_inventory_template.csv';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        showToast?.('Downloaded master_inventory_template.csv', 'info');
      } else {
        onApiError?.(res.code, res.error);
        showToast?.(res.error || 'Failed to download CSV template', 'error');
      }
    } finally {
      setDownloadingTemplate(false);
    }
  };

  const tabCounts = useMemo(() => {
    const counts: Record<string, number> = {
      ALL: products.length,
      ONLINE_RETAIL: 0,
      OFFLINE_RETAIL: 0,
      WHOLESALE: 0,
    };
    for (const p of products) {
      if (p.salesCategory && counts[p.salesCategory] !== undefined) {
        counts[p.salesCategory] += 1;
      }
    }
    return counts;
  }, [products]);

  const filteredProducts = useMemo(() => {
    let filtered = products;

    if (activeTab !== 'ALL') {
      filtered = filtered.filter((p) => p.salesCategory === activeTab);
    }

    if (search.trim()) {
      const lowerSearch = search.toLowerCase();
      filtered = filtered.filter(
        (p) =>
          p.name?.toLowerCase().includes(lowerSearch) ||
          p.description?.toLowerCase().includes(lowerSearch) ||
          p.color?.toLowerCase().includes(lowerSearch) ||
          p.printName?.toLowerCase().includes(lowerSearch) ||
          p.category?.toLowerCase().includes(lowerSearch) ||
          p.sku?.toLowerCase().includes(lowerSearch)
      );
    }

    return filtered;
  }, [products, search, activeTab]);

  return (
    <div className="bg-white/85 backdrop-blur-xl rounded-2xl shadow-[0_6px_24px_rgb(0,0,0,0.04)] p-5 border border-slate-200/70 font-sans">
      {/* Compact Header & Controls */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 mb-4">
        <div className="flex items-center gap-2.5">
          <h2 className="text-xl font-semibold text-slate-800 tracking-tight">Product Catalog</h2>
          <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-600">
            {filteredProducts.length}
          </span>
        </div>

        <div className="w-full md:w-auto flex flex-wrap items-center gap-2">
          <div className="relative flex-1 md:w-64">
            <input
              type="text"
              placeholder="Search name, SKU, color, print..."
              className="w-full border border-slate-200 bg-white rounded-xl py-2 pl-3 pr-8 text-sm text-slate-700 placeholder:text-slate-400 focus:outline-none focus:border-slate-400 transition-colors"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <span className="absolute right-2.5 top-2 text-slate-400 text-xs pointer-events-none">🔍</span>
          </div>
          <button
            type="button"
            onClick={handleDownloadTemplate}
            disabled={downloadingTemplate}
            className="bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 font-medium text-xs py-2 px-3 rounded-xl transition-all whitespace-nowrap disabled:opacity-60"
          >
            {downloadingTemplate ? 'Downloading...' : 'Download CSV Template'}
          </button>
          <button
            type="button"
            onClick={() => setIsCsvModalOpen(true)}
            className="bg-sky-600 hover:bg-sky-700 text-white font-medium text-xs py-2 px-3.5 rounded-xl transition-all shadow-sm whitespace-nowrap"
          >
            Ingest CSV
          </button>
          <button
            type="button"
            onClick={handleSyncAll}
            disabled={syncingAll}
            title={`Sync inventory to ${syncChannelLabel}`}
            className="bg-slate-800 hover:bg-slate-700 text-white font-medium text-xs py-2 px-3.5 rounded-xl transition-all shadow-sm flex items-center gap-1.5 whitespace-nowrap disabled:opacity-60"
          >
            {syncingAll ? (
              <>
                <span className="inline-block animate-spin">⟳</span> Syncing...
              </>
            ) : (
              <>
                Sync All <span>⟳</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Compact Channel Filter Tabs */}
      <div className="flex gap-1.5 mb-4 overflow-x-auto pb-1">
        {CHANNEL_TABS.map(({ key, label }) => {
          const isActive = activeTab === key;
          return (
            <button
              key={key}
              onClick={() => setActiveTab(key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors flex items-center gap-1.5 ${
                isActive
                  ? 'bg-slate-800 text-white shadow-sm'
                  : 'bg-slate-50 text-slate-600 border border-slate-200/80 hover:bg-slate-100'
              }`}
            >
              <span>{label}</span>
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                  isActive ? 'bg-white/20 text-white' : 'bg-slate-200/70 text-slate-500'
                }`}
              >
                {tabCounts[key] ?? 0}
              </span>
            </button>
          );
        })}
      </div>

      {/* Compact Multi-Column Product Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {filteredProducts.map((product) => {
          const resolvedImg = getProductImage(product.name, product.imageUrl);
          const displayImg = product.images?.[0]?.url || resolvedImg;
          const totalStock = (product.variants || []).reduce((sum: number, v: any) => sum + (v.stock || 0), 0);

          if (editingProductId === product.id) {
            return (
              <div
                key={product.id}
                className="md:col-span-2 xl:col-span-3 bg-slate-50 rounded-xl p-4 border border-sky-200 shadow-sm"
              >
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-semibold text-slate-800 text-sm">Edit: {product.name}</h3>
                  <button
                    onClick={() => setEditingProductId(null)}
                    className="text-xs text-slate-500 hover:text-slate-700"
                  >
                    ✕ Close
                  </button>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 mb-3">
                  <input
                    type="text"
                    className="col-span-2 border border-slate-200 bg-white rounded-lg px-2.5 py-1.5 text-xs"
                    placeholder="Product Name"
                    value={editData.name}
                    onChange={(e) => setEditData({ ...editData, name: e.target.value })}
                  />
                  <input
                    type="text"
                    className="border border-slate-200 bg-white rounded-lg px-2.5 py-1.5 text-xs"
                    placeholder="SKU"
                    value={editData.sku}
                    onChange={(e) => setEditData({ ...editData, sku: e.target.value })}
                  />
                  <input
                    type="number"
                    className="border border-slate-200 bg-white rounded-lg px-2.5 py-1.5 text-xs"
                    placeholder="Base Price (₹)"
                    value={editData.basePrice}
                    onChange={(e) => setEditData({ ...editData, basePrice: e.target.value })}
                  />
                  <input
                    type="text"
                    className="col-span-2 border border-slate-200 bg-white rounded-lg px-2.5 py-1.5 text-xs"
                    placeholder="Description"
                    value={editData.description}
                    onChange={(e) => setEditData({ ...editData, description: e.target.value })}
                  />
                  <input
                    type="text"
                    className="border border-slate-200 bg-white rounded-lg px-2.5 py-1.5 text-xs"
                    placeholder="Category (e.g. T-Shirts)"
                    value={editData.category}
                    onChange={(e) => setEditData({ ...editData, category: e.target.value })}
                  />
                  <select
                    className="border border-slate-200 bg-white rounded-lg px-2.5 py-1.5 text-xs"
                    value={editData.salesCategory}
                    onChange={(e) => setEditData({ ...editData, salesCategory: e.target.value })}
                  >
                    <option value="ONLINE_RETAIL">Online Retail</option>
                    <option value="OFFLINE_RETAIL">Offline Retail</option>
                    <option value="WHOLESALE">Wholesale</option>
                  </select>
                  <input
                    type="text"
                    className="border border-slate-200 bg-white rounded-lg px-2.5 py-1.5 text-xs"
                    placeholder="Color"
                    value={editData.color}
                    onChange={(e) => setEditData({ ...editData, color: e.target.value })}
                  />
                  <input
                    type="text"
                    className="border border-slate-200 bg-white rounded-lg px-2.5 py-1.5 text-xs"
                    placeholder="Print Name"
                    value={editData.printName}
                    onChange={(e) => setEditData({ ...editData, printName: e.target.value })}
                  />
                </div>

                <div className="mb-3">
                  <div className="flex items-center gap-3 overflow-x-auto pb-1">
                    {product.images?.map((img: any) => (
                      <div key={img.id} className="relative group shrink-0">
                        <img
                          src={img.url}
                          className="w-16 h-16 object-cover rounded-lg border border-slate-200"
                          alt="product"
                        />
                        <button
                          onClick={() => handleDeleteImage(img.id)}
                          className="absolute -top-1.5 -right-1.5 bg-rose-500 hover:bg-rose-600 text-white rounded-full w-5 h-5 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity text-[10px] font-bold"
                          title="Delete photo"
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                    <div className="w-16 h-16 border-2 border-dashed border-slate-300 rounded-lg flex flex-col items-center justify-center relative hover:bg-slate-100 transition-colors shrink-0 overflow-hidden cursor-pointer">
                      <span className="text-lg text-slate-400 leading-none">+</span>
                      <span className="text-[9px] text-slate-500 font-medium mt-0.5">Photo</span>
                      <input
                        type="file"
                        accept="image/*"
                        disabled={isUploading}
                        onChange={(e) => handleAddImage(product.id, e)}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed z-10"
                        title="Upload new photo"
                      />
                      {isUploading && (
                        <div className="absolute inset-0 bg-white/80 flex items-center justify-center z-20">
                          <span className="animate-spin text-sky-600 text-xs">⟳</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex gap-2 justify-end">
                  <button
                    onClick={() => setEditingProductId(null)}
                    className="px-3 py-1.5 text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 text-xs font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={() => handleSaveProduct(product.id)}
                    className="px-3 py-1.5 text-white bg-sky-600 rounded-lg hover:bg-sky-700 text-xs font-semibold"
                  >
                    Save Changes
                  </button>
                </div>
              </div>
            );
          }

          return (
            <div
              key={product.id}
              className="group bg-white rounded-xl p-3.5 border border-slate-200/80 hover:border-slate-300 hover:shadow-sm transition-all flex flex-col justify-between gap-2.5"
            >
              {/* Top Section: Thumbnail + Info + Price/Actions */}
              <div className="flex items-start gap-3">
                <div className="w-16 h-16 rounded-lg overflow-hidden bg-slate-100 border border-slate-200/70 shrink-0">
                  <img
                    src={displayImg}
                    alt={product.name}
                    loading="lazy"
                    onError={(e) => {
                      const target = e.currentTarget;
                      if (target.src !== resolvedImg) {
                        target.src = resolvedImg;
                      }
                    }}
                    className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-300"
                  />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <h3
                      className="font-semibold text-sm text-slate-800 truncate leading-snug"
                      title={product.name}
                    >
                      {product.name}
                    </h3>
                    <span className="font-bold text-sm text-slate-900 whitespace-nowrap">
                      ₹{product.basePrice ? product.basePrice.toLocaleString('en-IN') : '-'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 mt-0.5">
                    <span className="text-[11px] text-slate-400 font-mono truncate">
                      {product.sku || 'NO-SKU'}
                    </span>
                    <span className="text-[11px] font-medium text-slate-500 whitespace-nowrap">
                      {totalStock} in stock
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1 mt-1.5">
                    {product.category && (
                      <span className="bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded text-[10px] font-medium">
                        {product.category}
                      </span>
                    )}
                    {product.color && (
                      <span className="bg-stone-100 text-stone-600 px-1.5 py-0.5 rounded text-[10px] font-medium">
                        {product.color}
                      </span>
                    )}
                    {product.printName && (
                      <span className="bg-sky-50 text-sky-700 px-1.5 py-0.5 rounded text-[10px] font-medium">
                        {product.printName}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Bottom Section: Compact Size-Stock Chips + Action Buttons */}
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                <div className="flex flex-wrap items-center gap-1 min-w-0">
                  {product.variants?.length > 0 ? (
                    product.variants.map((variant: any) =>
                      editingId === variant.id ? (
                        <div
                          key={variant.id}
                          className="inline-flex items-center gap-1 bg-sky-50 border border-sky-300 rounded-md px-1.5 py-0.5"
                        >
                          <span className="text-[11px] font-semibold text-slate-700">{variant.size}</span>
                          <input
                            type="number"
                            autoFocus
                            className="w-11 bg-white border border-sky-200 rounded px-1 py-0.5 text-[11px] text-right focus:outline-none"
                            value={newStock}
                            onChange={(e) => setNewStock(Number(e.target.value))}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleSave(variant.id);
                              if (e.key === 'Escape') setEditingId(null);
                            }}
                          />
                          <button
                            onClick={() => handleSave(variant.id)}
                            className="text-emerald-600 hover:text-emerald-700 text-xs font-bold px-0.5"
                            title="Save stock"
                          >
                            ✓
                          </button>
                          <button
                            onClick={() => setEditingId(null)}
                            className="text-slate-400 hover:text-slate-600 text-[10px] font-bold"
                            title="Cancel"
                          >
                            ✕
                          </button>
                        </div>
                      ) : (
                        <button
                          key={variant.id}
                          type="button"
                          onClick={() => {
                            setEditingId(variant.id);
                            setNewStock(variant.stock);
                          }}
                          title={`Click to edit ${variant.size} stock (₹${variant.price || product.basePrice || '-'})`}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-slate-200/80 bg-slate-50/70 hover:bg-slate-100 hover:border-slate-300 transition-colors text-[11px]"
                        >
                          <span className="font-semibold text-slate-700">{variant.size}</span>
                          <span className="text-slate-300">·</span>
                          <span
                            className={`font-semibold ${
                              variant.stock > 10
                                ? 'text-emerald-600'
                                : variant.stock > 0
                                  ? 'text-amber-600'
                                  : 'text-rose-500'
                            }`}
                          >
                            {variant.stock}
                          </span>
                        </button>
                      )
                    )
                  ) : (
                    <span className="text-[11px] text-slate-400 italic">No variants</span>
                  )}
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => handleEditProduct(product)}
                    className="px-2 py-1 rounded-md text-[11px] font-semibold text-sky-600 hover:bg-sky-50 border border-transparent hover:border-sky-200 transition-colors"
                    title="Edit product"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => handleSync(product)}
                    disabled={syncingSku === product.sku}
                    className="px-2 py-1 rounded-md text-[11px] font-semibold text-slate-600 hover:bg-slate-100 border border-transparent hover:border-slate-200 transition-colors disabled:opacity-50"
                    title={`Sync to ${syncChannelLabel}`}
                  >
                    {syncingSku === product.sku ? 'Syncing...' : 'Sync'}
                  </button>
                </div>
              </div>
            </div>
          );
        })}

        {filteredProducts.length === 0 && (
          <div className="md:col-span-2 xl:col-span-3 p-8 text-center text-slate-500 font-medium text-sm border border-dashed border-slate-200 rounded-xl bg-slate-50/60">
            No products found matching your filter.
          </div>
        )}
      </div>

      <CsvIngestModal
        isOpen={isCsvModalOpen}
        onClose={() => setIsCsvModalOpen(false)}
        showToast={showToast}
        onApiError={onApiError}
      />
    </div>
  );
}
