import { ProductItem, productsData } from '../data/products';
import { getAssetPath } from '../utils/paths';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'https://sssa-website.onrender.com';

// Resolve image URL ensuring GitHub Pages subpaths, external URLs, and Base64 strings all render properly
export const resolveProductImageUrl = (url?: string): string => {
  if (!url || typeof url !== 'string') {
    return getAssetPath('/images/furniture.jpg');
  }
  // 1. Base64 data URLs - render directly
  if (url.startsWith('data:image/')) {
    return url;
  }
  // 2. Absolute external URLs - render directly
  if (url.startsWith('http://') || url.startsWith('https://')) {
    return url;
  }
  // 3. Local relative paths (e.g. /images/sub_cabinets.jpg) - resolve via getAssetPath for GitHub Pages
  return getAssetPath(url);
};

export const storefrontApiService = {
  // Fetch published products from Neon DB with fallback to base catalog only if backend is unreachable
  async getPublishedProducts(params?: {
    category?: string;
    subcategory?: string;
    search?: string;
  }): Promise<ProductItem[]> {
    try {
      const fetchPage = async (page: number) => {
        const query = new URLSearchParams();
        query.set('limit', '500');
        query.set('page', String(page));
        if (params?.category && params.category !== 'all') query.set('category', params.category);
        if (params?.subcategory) query.set('subcategory', params.subcategory);
        if (params?.search) query.set('search', params.search);

        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 10000);

        try {
          const res = await fetch(`${API_BASE_URL}/api/public/products?${query.toString()}`, {
            signal: controller.signal,
            cache: 'no-store',
          });
          return res;
        } finally {
          clearTimeout(timeoutId);
        }
      };

      const firstRes = await fetchPage(1);

      if (firstRes.ok) {
        const firstData = await firstRes.json();
        const rawProducts: any[] = [...(firstData.products || [])];
        const totalPages = firstData.pagination?.totalPages || 1;

        for (let page = 2; page <= totalPages; page++) {
          const nextRes = await fetchPage(page);
          if (!nextRes.ok) break;
          const nextData = await nextRes.json();
          if (Array.isArray(nextData.products)) {
            rawProducts.push(...nextData.products);
          }
        }

        // Neon DB is the single source of truth: do NOT re-inject deleted/draft items from static productsData
        return rawProducts.map((p: any) => ({
          ...p,
          tags: Array.isArray(p.tags) ? p.tags : [],
          image: resolveProductImageUrl(p.image),
          gallery: Array.isArray(p.gallery) ? p.gallery.map((g: string) => resolveProductImageUrl(g)) : [],
        }));
      }
    } catch (err) {
      console.warn('[Storefront API] Live backend offline or delayed, rendering offline fallback catalog.', err);
    }

    // Offline fallback only when backend could not be reached
    return productsData.filter((p) => {
      if (params?.category && params.category !== 'all' && p.categorySlug.toLowerCase() !== params.category.toLowerCase()) {
        return false;
      }
      if (params?.subcategory && p.subcategorySlug.toLowerCase() !== params.subcategory.toLowerCase()) {
        return false;
      }
      return true;
    });
  },
};
