import { Category, Product, User } from '../types';

export const ADMIN_TOKEN_KEY = 'sssa_admin_token';
export const ADMIN_USER_KEY = 'sssa_admin_user';
export const ADMIN_PRODUCTS_KEY = 'sssa_admin_products';

export function clearAdminAuthStorage(): void {
  try {
    localStorage.removeItem(ADMIN_TOKEN_KEY);
    localStorage.removeItem(ADMIN_USER_KEY);
  } catch {
    // Ignore storage access errors in restricted browsing contexts
  }
}

export function clearAllAdminStorage(): void {
  clearAdminAuthStorage();
  try {
    localStorage.removeItem(ADMIN_PRODUCTS_KEY);
  } catch {
    // Ignore storage access errors
  }
}

export function isJwtValid(token: string | null): boolean {
  if (!token || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 3) return false;

  try {
    // Decode base64url JWT payload
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const payload = JSON.parse(atob(padded));
    if (!payload || typeof payload !== 'object') return false;
    if (typeof payload.exp === 'number') {
      // Treat token as expired 30s early to avoid mid-render 401 races
      return payload.exp * 1000 > Date.now() + 30_000;
    }
    return true;
  } catch {
    return false;
  }
}

export function sanitizeUser(raw: unknown): User | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const email = typeof obj.email === 'string' ? obj.email.trim() : '';
  if (!email) return null;

  return {
    id: typeof obj.id === 'string' && obj.id ? obj.id : 'admin-user',
    email,
    name: typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : email,
    role: typeof obj.role === 'string' && obj.role.trim() ? obj.role.trim() : 'ADMIN',
  };
}

export function readStoredUser(): { user: User | null; expired: boolean } {
  try {
    const savedToken = localStorage.getItem(ADMIN_TOKEN_KEY);
    const savedUser = localStorage.getItem(ADMIN_USER_KEY);

    if (!savedToken && !savedUser) {
      return { user: null, expired: false };
    }

    if (!isJwtValid(savedToken)) {
      clearAdminAuthStorage();
      return { user: null, expired: Boolean(savedToken) };
    }

    if (!savedUser) {
      clearAdminAuthStorage();
      return { user: null, expired: false };
    }

    const parsed = JSON.parse(savedUser);
    const user = sanitizeUser(parsed);
    if (!user) {
      clearAdminAuthStorage();
      return { user: null, expired: false };
    }

    return { user, expired: false };
  } catch {
    clearAdminAuthStorage();
    return { user: null, expired: false };
  }
}

export function sanitizeProducts(raw: unknown): Product[] {
  if (!Array.isArray(raw)) return [];
  const valid: Product[] = [];

  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const p = item as Record<string, unknown>;
    if (typeof p.id !== 'string' || !p.id) continue;

    const status: Product['status'] =
      p.status === 'PUBLISHED' || p.status === 'DRAFT' || p.status === 'ARCHIVED'
        ? p.status
        : 'DRAFT';

    const images = Array.isArray(p.images)
      ? p.images
          .filter((img): img is Record<string, unknown> => Boolean(img && typeof img === 'object'))
          .map((img, idx) => ({
            id: typeof img.id === 'string' && img.id ? img.id : `img-${idx}`,
            url: typeof img.url === 'string' ? img.url : '',
            publicId: typeof img.publicId === 'string' ? img.publicId : undefined,
            altText: typeof img.altText === 'string' ? img.altText : undefined,
            order: typeof img.order === 'number' ? img.order : idx,
          }))
          .filter((img) => Boolean(img.url))
      : [];

    const tags = Array.isArray(p.tags)
      ? p.tags.filter((t): t is string => typeof t === 'string')
      : [];

    valid.push({
      ...(p as unknown as Product),
      id: p.id,
      name: typeof p.name === 'string' && p.name ? p.name : 'Untitled Product',
      slug: typeof p.slug === 'string' ? p.slug : p.id,
      status,
      isFeatured: Boolean(p.isFeatured),
      categoryId: typeof p.categoryId === 'string' ? p.categoryId : '',
      subcategoryId: typeof p.subcategoryId === 'string' ? p.subcategoryId : '',
      customizationAvailable: p.customizationAvailable !== false,
      mainImage: typeof p.mainImage === 'string' ? p.mainImage : '',
      images,
      tags,
      createdAt: typeof p.createdAt === 'string' ? p.createdAt : new Date(0).toISOString(),
      updatedAt: typeof p.updatedAt === 'string' ? p.updatedAt : new Date(0).toISOString(),
    });
  }

  return valid;
}

export function sanitizeCategories(raw: unknown): Category[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object' && !Array.isArray(c)))
    .filter((c) => typeof c.id === 'string' && typeof c.title === 'string')
    .map((c) => ({
      ...(c as unknown as Category),
      subcategories: Array.isArray(c.subcategories) ? (c.subcategories as Category['subcategories']) : [],
    }));
}

export function readStoredProducts(): Product[] {
  try {
    const raw = localStorage.getItem(ADMIN_PRODUCTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return sanitizeProducts(parsed);
  } catch {
    try {
      localStorage.removeItem(ADMIN_PRODUCTS_KEY);
    } catch {
      // Ignore
    }
    return [];
  }
}

export function writeStoredProducts(products: Product[]): void {
  try {
    localStorage.setItem(ADMIN_PRODUCTS_KEY, JSON.stringify(products));
  } catch {
    // Ignore quota/storage errors (e.g., large base64 images exceeding 5MB localStorage limit)
  }
}
