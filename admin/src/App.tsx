import React, { useState, useEffect, useCallback, useRef } from 'react';
import { AlertCircle, CheckCircle2, RefreshCw, X } from 'lucide-react';
import { Sidebar } from './components/Sidebar';
import { Navbar } from './components/Navbar';
import { Dashboard } from './components/Dashboard';
import { ProductList } from './components/ProductList';
import { ProductForm } from './components/ProductForm';
import { Login } from './components/Login';
import { Product, Category, User } from './types';
import { initialCategories } from './data/mockData';
import { adminApiService, ApiError } from './services/api';
import {
  clearAdminAuthStorage,
  readStoredProducts,
  readStoredUser,
  sanitizeCategories,
  sanitizeProducts,
  writeStoredProducts,
} from './utils/storage';

export function App() {
  const initialSessionRef = useRef(readStoredUser());

  const [currentUser, setCurrentUser] = useState<User | null>(initialSessionRef.current.user);
  const [sessionNotice, setSessionNotice] = useState<string | null>(
    initialSessionRef.current.expired
      ? 'Your previous session expired. Please sign in again.'
      : null
  );

  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [pendingActions, setPendingActions] = useState<Record<string, string>>({});
  const hasLoadedFromApiRef = useRef<boolean>(false);

  const [categories, setCategories] = useState<Category[]>(() => sanitizeCategories(initialCategories));
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);

  const handleSessionExpired = useCallback((notice = 'Your session expired. Please sign in again.') => {
    clearAdminAuthStorage();
    hasLoadedFromApiRef.current = false;
    setProducts([]);
    setEditingProduct(null);
    setActiveTab('dashboard');
    setCurrentUser(null);
    setApiError(null);
    setFeedback(null);
    setSessionNotice(notice);
  }, []);

  const isAuthError = (err: unknown): boolean => {
    if (err instanceof ApiError) {
      return err.status === 401 || err.status === 403;
    }
    const msg = String((err as any)?.message || '');
    return (
      msg.includes('401') ||
      msg.includes('403') ||
      msg.includes('Unauthorized') ||
      msg.includes('Invalid or expired token')
    );
  };

  const fetchAllCatalogData = useCallback(async () => {
    if (!currentUser) return;
    setLoading(true);
    setApiError(null);

    try {
      const [catsResult, firstPage] = await Promise.all([
        adminApiService.getCategories().catch((err) => {
          if (isAuthError(err)) throw err;
          console.warn('Could not fetch categories from API:', err);
          return null;
        }),
        adminApiService.getProducts({ page: 1, limit: 500 }),
      ]);

      const safeCats = sanitizeCategories(catsResult);
      if (safeCats.length > 0) {
        setCategories(safeCats);
      }

      const rawProducts: unknown[] = Array.isArray(firstPage?.products) ? [...firstPage.products] : [];
      const totalPages = Number(firstPage?.pagination?.totalPages) || 1;
      for (let page = 2; page <= totalPages; page++) {
        const nextPage = await adminApiService.getProducts({ page, limit: 500 });
        if (Array.isArray(nextPage?.products)) {
          rawProducts.push(...nextPage.products);
        }
      }

      const safeProducts = sanitizeProducts(rawProducts);
      hasLoadedFromApiRef.current = true;
      setProducts(safeProducts);
      writeStoredProducts(safeProducts);
    } catch (err: any) {
      if (isAuthError(err)) {
        handleSessionExpired();
        return;
      }
      console.warn('Could not fetch products from API:', err);
      setApiError(err?.message || 'Unable to connect to live database. Please check your connection.');
      if (!hasLoadedFromApiRef.current) {
        setProducts(readStoredProducts());
      }
    } finally {
      setLoading(false);
    }
  }, [currentUser, handleSessionExpired]);

  // Load live categories and products whenever an admin is authenticated
  useEffect(() => {
    if (currentUser) {
      fetchAllCatalogData();
    }
  }, [currentUser, fetchAllCatalogData]);

  // Keep local backup synced only after initial live load succeeds
  useEffect(() => {
    if (hasLoadedFromApiRef.current) {
      writeStoredProducts(products);
    }
  }, [products]);

  const handleLogout = () => {
    clearAdminAuthStorage();
    hasLoadedFromApiRef.current = false;
    setProducts([]);
    setEditingProduct(null);
    setActiveTab('dashboard');
    setSessionNotice(null);
    setCurrentUser(null);
  };

  const handleOpenPublicSite = () => {
    window.open('https://shreeshivshaktiart.com/#collections', '_blank');
  };

  // Product CRUD Handlers with Neon DB persistence
  const handleCreateOrUpdateProduct = async (data: Partial<Product>) => {
    setFeedback(null);
    let savedProduct: Product;

    try {
      if (editingProduct) {
        savedProduct = await adminApiService.updateProduct(editingProduct.id, data);
      } else {
        savedProduct = await adminApiService.createProduct(data);
      }
    } catch (apiErr: any) {
      if (isAuthError(apiErr)) {
        handleSessionExpired();
        return;
      }
      console.error('Backend API save error:', apiErr);
      throw apiErr;
    }

    const [normalized] = sanitizeProducts([savedProduct]);
    if (!normalized) {
      throw new Error('Server returned an unexpected product payload.');
    }

    if (editingProduct) {
      setProducts((prev) =>
        prev.map((p) => (p.id === editingProduct.id ? normalized : p))
      );
      setFeedback({
        type: 'success',
        message: `"${normalized.name}" updated (${normalized.status === 'PUBLISHED' ? 'Live' : 'Draft'}).`,
      });
    } else {
      setProducts((prev) => [normalized, ...prev.filter((p) => p.id !== normalized.id)]);
      setFeedback({
        type: 'success',
        message: `"${normalized.name}" created (${normalized.status === 'PUBLISHED' ? 'Live' : 'Draft'}).`,
      });
    }

    setEditingProduct(null);
    setActiveTab('products');
  };

  const handleDeleteProduct = async (id: string): Promise<boolean> => {
    const targetProduct = products.find((p) => p.id === id);
    setFeedback(null);
    setPendingActions((prev) => ({ ...prev, [id]: 'deleting' }));

    try {
      await adminApiService.deleteProduct(id);
      setProducts((prev) => prev.filter((p) => p.id !== id));
      setFeedback({
        type: 'success',
        message: `"${targetProduct?.name || 'Product'}" permanently deleted from database.`,
      });
      return true;
    } catch (apiErr: any) {
      if (isAuthError(apiErr)) {
        handleSessionExpired();
        return false;
      }
      if (apiErr instanceof ApiError && apiErr.status === 404) {
        setProducts((prev) => prev.filter((p) => p.id !== id));
        setFeedback({
          type: 'success',
          message: `"${targetProduct?.name || 'Product'}" was already removed; catalog synchronized.`,
        });
        return true;
      }
      console.error('Backend API delete error:', apiErr);
      setFeedback({
        type: 'error',
        message: apiErr?.message || 'Failed to delete product from database. Please try again.',
      });
      return false;
    } finally {
      setPendingActions((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    }
  };

  const handleDuplicateProduct = async (product: Product) => {
    setFeedback(null);
    setPendingActions((prev) => ({ ...prev, [product.id]: 'duplicating' }));

    try {
      const duplicated = await adminApiService.duplicateProduct(product.id);
      const [normalized] = sanitizeProducts([duplicated]);
      if (normalized) {
        setProducts((prev) => [normalized, ...prev]);
      }
      setFeedback({
        type: 'success',
        message: `Duplicated "${product.name}" as Draft.`,
      });
    } catch (apiErr: any) {
      if (isAuthError(apiErr)) {
        handleSessionExpired();
        return;
      }
      console.error('Backend duplicate API error:', apiErr);
      setFeedback({
        type: 'error',
        message: apiErr?.message || 'Failed to duplicate product in database.',
      });
    } finally {
      setPendingActions((prev) => {
        const next = { ...prev };
        delete next[product.id];
        return next;
      });
    }
  };

  const handleToggleProductStatus = async (id: string) => {
    const current = products.find((p) => p.id === id);
    if (!current) return;
    const nextStatus = current.status === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED';

    setFeedback(null);
    setPendingActions((prev) => ({ ...prev, [id]: 'toggling' }));

    try {
      const updated = await adminApiService.toggleStatus(id, nextStatus);
      setProducts((prev) =>
        prev.map((p) =>
          p.id === id
            ? {
                ...p,
                status: updated.status as Product['status'],
                updatedAt: new Date().toISOString(),
              }
            : p
        )
      );
      setFeedback({
        type: 'success',
        message: `"${current.name}" is now ${updated.status === 'PUBLISHED' ? 'Live on storefront' : 'Draft (hidden from storefront)'}.`,
      });
    } catch (apiErr: any) {
      if (isAuthError(apiErr)) {
        handleSessionExpired();
        return;
      }
      console.error('Backend toggle status error:', apiErr);
      setFeedback({
        type: 'error',
        message: apiErr?.message || 'Failed to update product status on server.',
      });
    } finally {
      setPendingActions((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    }
  };

  const handleStartEdit = (product: Product) => {
    setFeedback(null);
    setEditingProduct(product);
    setActiveTab('create-product');
  };

  if (!currentUser) {
    return (
      <Login
        sessionNotice={sessionNotice}
        onLoginSuccess={(user) => {
          setSessionNotice(null);
          setActiveTab('dashboard');
          setCurrentUser(user);
        }}
      />
    );
  }

  return (
    <div className="flex h-screen bg-slate-50 overflow-hidden font-sans">
      <Sidebar
        activeTab={activeTab}
        setActiveTab={(tab) => {
          setFeedback(null);
          if (tab === 'create-product') {
            setEditingProduct(null);
          }
          setActiveTab(tab);
        }}
        onLogout={handleLogout}
        productCount={products.length}
      />

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <Navbar user={currentUser} onOpenPublicSite={handleOpenPublicSite} />

        <main className="flex-1 overflow-y-auto p-6 md:p-8 space-y-4">
          {apiError && (
            <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800 flex items-center justify-between gap-3 shadow-xs">
              <div className="flex items-center gap-2.5">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                <span className="font-medium">{apiError}</span>
              </div>
              <button
                type="button"
                onClick={fetchAllCatalogData}
                className="inline-flex items-center gap-1.5 px-3 py-1 bg-red-600 text-white rounded-md font-semibold hover:bg-red-700 transition-colors cursor-pointer shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry</span>
              </button>
            </div>
          )}

          {feedback && (
            <div
              className={`p-3.5 rounded-xl border text-xs flex items-center justify-between gap-3 shadow-xs ${
                feedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              <div className="flex items-center gap-2.5">
                {feedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                )}
                <span className="font-medium">{feedback.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                className="p-1 opacity-70 hover:opacity-100 cursor-pointer"
                aria-label="Dismiss notification"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {activeTab === 'dashboard' && (
            <Dashboard
              products={products}
              categories={categories}
              onNavigate={(tab) => {
                setFeedback(null);
                if (tab === 'create-product') setEditingProduct(null);
                setActiveTab(tab);
              }}
              onEditProduct={handleStartEdit}
            />
          )}

          {activeTab === 'products' && (
            <ProductList
              products={products}
              categories={categories}
              loading={loading}
              pendingActions={pendingActions}
              onRefresh={fetchAllCatalogData}
              onAddNew={() => {
                setFeedback(null);
                setEditingProduct(null);
                setActiveTab('create-product');
              }}
              onEdit={handleStartEdit}
              onDelete={handleDeleteProduct}
              onDuplicate={handleDuplicateProduct}
              onToggleStatus={handleToggleProductStatus}
            />
          )}

          {activeTab === 'create-product' && (
            <ProductForm
              initialProduct={editingProduct}
              categories={categories}
              onSave={handleCreateOrUpdateProduct}
              onCancel={() => {
                setEditingProduct(null);
                setActiveTab('products');
              }}
            />
          )}
        </main>
      </div>
    </div>
  );
}

export default App;
