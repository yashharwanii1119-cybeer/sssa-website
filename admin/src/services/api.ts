import { Category, Product, DashboardStats } from '../types';
import { ADMIN_TOKEN_KEY } from '../utils/storage';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'https://sssa-website.onrender.com';
const REQUEST_TIMEOUT_MS = 25_000;

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

function getAuthHeaders(): HeadersInit {
  let token: string | null = null;
  try {
    token = localStorage.getItem(ADMIN_TOKEN_KEY);
  } catch {
    token = null;
  }
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

async function requestJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const res = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      signal: init.signal || controller.signal,
      headers: {
        ...getAuthHeaders(),
        ...(init.headers || {}),
      },
    });

    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      const message =
        typeof errBody?.message === 'string' && errBody.message
          ? errBody.message
          : `Request failed (${res.status} ${res.statusText})`;
      throw new ApiError(message, res.status);
    }

    try {
      return (await res.json()) as T;
    } catch {
      throw new ApiError('Server returned an unexpected non-JSON response.', res.status);
    }
  } catch (err: any) {
    if (err instanceof ApiError) throw err;
    if (err?.name === 'AbortError') {
      throw new ApiError('Server request timed out. Please try again.', 408);
    }
    throw new ApiError(err?.message || 'Network error while contacting server.', 0);
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export const adminApiService = {
  // Fetch categories from Neon DB
  async getCategories(): Promise<Category[]> {
    return requestJson<Category[]>('/api/categories', { cache: 'no-store' });
  },

  // Fetch all products with search & filters
  async getProducts(params?: {
    page?: number;
    limit?: number;
    search?: string;
    category?: string;
    status?: string;
  }): Promise<{ products: Product[]; pagination: any }> {
    const query = new URLSearchParams();
    if (params?.page) query.set('page', params.page.toString());
    if (params?.limit) query.set('limit', params.limit.toString());
    if (params?.search) query.set('search', params.search);
    if (params?.category) query.set('category', params.category);
    if (params?.status) query.set('status', params.status);

    return requestJson<{ products: Product[]; pagination: any }>(
      `/api/products?${query.toString()}`,
      { cache: 'no-store' }
    );
  },

  // Fetch Dashboard Stats
  async getStats(): Promise<DashboardStats> {
    return requestJson<DashboardStats>('/api/products/stats', { cache: 'no-store' });
  },

  // Create Product in Neon DB
  async createProduct(productData: Partial<Product>): Promise<Product> {
    return requestJson<Product>('/api/products', {
      method: 'POST',
      body: JSON.stringify(productData),
    });
  },

  // Update Product in Neon DB
  async updateProduct(id: string, productData: Partial<Product>): Promise<Product> {
    return requestJson<Product>(`/api/products/${id}`, {
      method: 'PUT',
      body: JSON.stringify(productData),
    });
  },

  // Quick Toggle Status (PUBLISHED / DRAFT)
  async toggleStatus(
    id: string,
    status: 'PUBLISHED' | 'DRAFT'
  ): Promise<{ id: string; name: string; status: string }> {
    return requestJson<{ id: string; name: string; status: string }>(
      `/api/products/${id}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }
    );
  },

  // Duplicate Product
  async duplicateProduct(id: string): Promise<Product> {
    return requestJson<Product>(`/api/products/${id}/duplicate`, {
      method: 'POST',
    });
  },

  // Delete Product
  async deleteProduct(id: string): Promise<{ deleted?: boolean; id?: string; message?: string }> {
    return requestJson<{ deleted?: boolean; id?: string; message?: string }>(
      `/api/products/${id}`,
      {
        method: 'DELETE',
      }
    );
  },
};
