import { ProductItem } from '../data/products';
import { getAssetPath } from '../utils/paths';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'https://sssa-website.onrender.com';
const REQUEST_TIMEOUT_MS = 25_000;
const RETRY_DELAY_MS = 1_500;

export interface PublishedCatalogResult {
  products: ProductItem[];
  source: 'live' | 'error';
  error?: string;
}

// Resolve image URL ensuring root/subpath assets, external URLs, and Base64 strings all render properly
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
  // 3. Local relative paths (e.g. /images/sub_cabinets.jpg) - resolve via getAssetPath
  return getAssetPath(url);
};

async function fetchPublicPage(
  page: number,
  params?: { category?: string; subcategory?: string; search?: string }
): Promise<Response> {
  const query = new URLSearchParams();
  query.set('limit', '500');
  query.set('page', String(page));
  if (params?.category && params.category !== 'all') query.set('category', params.category);
  if (params?.subcategory) query.set('subcategory', params.subcategory);
  if (params?.search) query.set('search', params.search);

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    return await fetch(`${API_BASE_URL}/api/public/products?${query.toString()}`, {
      signal: controller.signal,
      cache: 'no-store',
    });
  } finally {
    clearTimeout(timeoutId);
  }
}

export const storefrontApiService = {
  // Fetch strictly from live Neon DB (/api/public/products).
  // Retries once on cold-start/transient failure and never silently injects stale static products.
  async getPublishedCatalog(params?: {
    category?: string;
    subcategory?: string;
    search?: string;
  }): Promise<PublishedCatalogResult> {
    let lastError = 'Unable to reach catalog server.';

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const firstRes = await fetchPublicPage(1, params);

        if (firstRes.ok) {
          const firstData = await firstRes.json();
          const rawProducts: any[] = Array.isArray(firstData?.products) ? [...firstData.products] : [];
          const totalPages = Number(firstData?.pagination?.totalPages) || 1;

          for (let page = 2; page <= totalPages; page++) {
            const nextRes = await fetchPublicPage(page, params);
            if (!nextRes.ok) {
              throw new Error(`Pagination fetch failed (${nextRes.status})`);
            }
            const nextData = await nextRes.json();
            if (Array.isArray(nextData?.products)) {
              rawProducts.push(...nextData.products);
            }
          }

          return {
            source: 'live',
            products: rawProducts.map((p: any) => ({
              ...p,
              tags: Array.isArray(p.tags) ? p.tags : [],
              image: resolveProductImageUrl(p.image),
              gallery: Array.isArray(p.gallery)
                ? p.gallery.map((g: string) => resolveProductImageUrl(g))
                : [],
            })),
          };
        }

        lastError = `Catalog server returned HTTP ${firstRes.status}`;
      } catch (err: any) {
        lastError =
          err?.name === 'AbortError'
            ? 'Catalog server timed out while waking up.'
            : err?.message || 'Network error while loading catalog.';
      }

      if (attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
      }
    }

    console.warn('[Storefront API] Live catalog unavailable:', lastError);
    return {
      source: 'error',
      products: [],
      error: lastError,
    };
  },

  async getPublishedProducts(params?: {
    category?: string;
    subcategory?: string;
    search?: string;
  }): Promise<ProductItem[]> {
    const result = await this.getPublishedCatalog(params);
    return result.products;
  },
};
