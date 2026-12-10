import React, { useState } from 'react';
import { Product, Category } from '../types';
import {
  Search,
  Filter,
  Plus,
  Edit2,
  Trash2,
  Copy,
  CheckCircle,
  XCircle,
  Loader2,
  RefreshCw,
  AlertTriangle
} from 'lucide-react';

interface ProductListProps {
  products: Product[];
  categories: Category[];
  loading?: boolean;
  pendingActions?: Record<string, string>;
  onRefresh?: () => void;
  onAddNew: () => void;
  onEdit: (product: Product) => void;
  onDelete: (productId: string) => Promise<boolean> | void;
  onDuplicate: (product: Product) => Promise<void> | void;
  onToggleStatus: (productId: string) => Promise<void> | void;
}

export const ProductList: React.FC<ProductListProps> = ({
  products,
  categories,
  loading = false,
  pendingActions = {},
  onRefresh,
  onAddNew,
  onEdit,
  onDelete,
  onDuplicate,
  onToggleStatus,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [selectedStatus, setSelectedStatus] = useState('ALL');
  const [productToDelete, setProductToDelete] = useState<Product | null>(null);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);

  const safeProducts = Array.isArray(products) ? products : [];
  const safeCategories = Array.isArray(categories) ? categories : [];

  const filtered = safeProducts.filter((p) => {
    const term = searchTerm.toLowerCase();
    const matchesSearch =
      (p.name || '').toLowerCase().includes(term) ||
      (p.sku || '').toLowerCase().includes(term) ||
      (p.material || '').toLowerCase().includes(term);

    const matchesCategory =
      selectedCategory === 'ALL' || p.categoryId === selectedCategory;

    const matchesStatus =
      selectedStatus === 'ALL' || p.status === selectedStatus;

    return matchesSearch && matchesCategory && matchesStatus;
  });

  const handleConfirmDelete = async () => {
    if (!productToDelete || isConfirmingDelete) return;
    setIsConfirmingDelete(true);
    try {
      await onDelete(productToDelete.id);
      setProductToDelete(null);
    } finally {
      setIsConfirmingDelete(false);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-serif font-bold text-slate-800">Products</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage your furniture listings, search by name or SKU, edit specifications, and toggle status.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-white text-slate-700 border border-slate-200 rounded-lg text-xs font-semibold hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-50"
              title="Refresh from database"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Sync</span>
            </button>
          )}
          <button
            type="button"
            onClick={onAddNew}
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#A77B42] text-white rounded-lg text-xs font-semibold hover:bg-[#8f6633] transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Create Product</span>
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col md:flex-row gap-3 items-center justify-between">
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search products by name, SKU..."
            className="w-full pl-9 pr-4 py-2 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-[#A77B42]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <Filter className="w-3.5 h-3.5" />
            <span>Category:</span>
          </div>

          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs bg-white focus:outline-none focus:border-[#A77B42]"
          >
            <option value="ALL">All Categories</option>
            {safeCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>

          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs bg-white focus:outline-none focus:border-[#A77B42]"
          >
            <option value="ALL">All Statuses</option>
            <option value="PUBLISHED">Published Only</option>
            <option value="DRAFT">Drafts Only</option>
          </select>
        </div>
      </div>

      {/* Products Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                <th className="py-3.5 px-4">Product</th>
                <th className="py-3.5 px-4">Category / Subcategory</th>
                <th className="py-3.5 px-4">SKU</th>
                <th className="py-3.5 px-4">Material &amp; Finish</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
              {loading && safeProducts.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin text-[#A77B42]" />
                      Loading products from database...
                    </span>
                  </td>
                </tr>
              ) : filtered.length > 0 ? (
                filtered.map((product) => {
                  const cat = safeCategories.find((c) => c.id === product.categoryId);
                  const sub = cat?.subcategories?.find((s) => s.id === product.subcategoryId);
                  const pendingAction = pendingActions[product.id];
                  const isBusy = Boolean(pendingAction);

                  return (
                    <tr key={product.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <img
                            src={product.mainImage || '/images/furniture.jpg'}
                            alt={product.name || 'Product'}
                            onError={(e) => {
                              const target = e.currentTarget;
                              if (!target.src.includes('/images/furniture.jpg')) {
                                target.src = '/images/furniture.jpg';
                              }
                            }}
                            className="w-12 h-12 rounded-lg object-cover border border-slate-200 shrink-0 bg-slate-100"
                          />
                          <div>
                            <p className="font-bold text-slate-800 line-clamp-1">{product.name}</p>
                            <p className="text-[11px] text-slate-400 line-clamp-1">{product.dimensions || 'Custom'}</p>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <span className="font-medium text-slate-800">
                          {product.category?.title || cat?.title || '—'}
                        </span>
                        <p className="text-[11px] text-slate-500">
                          {product.subcategory?.name || sub?.name || '—'}
                        </p>
                      </td>

                      <td className="py-3 px-4 font-mono text-slate-600">
                        {product.sku || '—'}
                      </td>

                      <td className="py-3 px-4">
                        <p className="line-clamp-1 font-medium text-slate-800">{product.material || 'Solid Wood'}</p>
                        <p className="text-[11px] text-slate-500 line-clamp-1">{product.finish || 'Natural'}</p>
                      </td>

                      <td className="py-3 px-4">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => onToggleStatus(product.id)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-wait ${
                            product.status === 'PUBLISHED'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                              : 'bg-slate-100 text-slate-600 border border-slate-200 hover:bg-slate-200'
                          }`}
                          title="Click to toggle publish status"
                        >
                          {pendingAction === 'toggling' ? (
                            <>
                              <Loader2 className="w-3 h-3 animate-spin" />
                              <span>Updating</span>
                            </>
                          ) : product.status === 'PUBLISHED' ? (
                            <>
                              <CheckCircle className="w-3 h-3 text-emerald-600" />
                              <span>Live</span>
                            </>
                          ) : (
                            <>
                              <XCircle className="w-3 h-3 text-slate-400" />
                              <span>Draft</span>
                            </>
                          )}
                        </button>
                      </td>

                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => onEdit(product)}
                            className="p-1.5 text-slate-500 hover:text-[#A77B42] hover:bg-amber-50 rounded-md transition-colors cursor-pointer disabled:opacity-40"
                            title="Edit Product"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => onDuplicate(product)}
                            className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-md transition-colors cursor-pointer disabled:opacity-40"
                            title="Duplicate Product"
                          >
                            {pendingAction === 'duplicating' ? (
                              <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                            ) : (
                              <Copy className="w-4 h-4" />
                            )}
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setProductToDelete(product)}
                            className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors cursor-pointer disabled:opacity-40"
                            title="Delete Product"
                          >
                            {pendingAction === 'deleting' ? (
                              <Loader2 className="w-4 h-4 animate-spin text-red-600" />
                            ) : (
                              <Trash2 className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    No products found matching your current filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* In-App Delete Confirmation Modal */}
      {productToDelete && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-modal-title"
        >
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-red-50 border border-red-200 text-red-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 id="delete-modal-title" className="text-base font-bold text-slate-800">
                  Delete Product
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Are you sure you want to permanently delete{' '}
                  <strong className="text-slate-800">"{productToDelete.name}"</strong>
                  {productToDelete.sku ? (
                    <span className="font-mono text-slate-500"> ({productToDelete.sku})</span>
                  ) : null}
                  ? This will remove it from the database and public storefront.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={isConfirmingDelete}
                onClick={() => setProductToDelete(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isConfirmingDelete}
                onClick={handleConfirmDelete}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
              >
                {isConfirmingDelete ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Deleting...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Permanently</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
