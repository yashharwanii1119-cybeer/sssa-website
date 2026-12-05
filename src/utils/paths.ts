export const getAssetPath = (path: string): string => {
  if (!path) return '';
  // 1. Preserve Base64 data URLs as-is
  if (path.startsWith('data:')) return path;
  // 2. Preserve absolute HTTP / HTTPS URLs as-is
  if (path.startsWith('http://') || path.startsWith('https://')) return path;

  // 3. Resolve relative asset paths under the current Vite base URL (e.g. /)
  const base = import.meta.env.BASE_URL || '/';
  // Normalize any legacy /sssa-website/ subpath prefix
  const normalizedPath = path.replace(/^\/sssa-website\//, '/');
  // Avoid double prefixing if path already starts with base
  if (base !== '/' && normalizedPath.startsWith(base)) {
    return normalizedPath;
  }
  const cleanPath = normalizedPath.startsWith('/') ? normalizedPath.slice(1) : normalizedPath;
  return `${base}${cleanPath}`;
};
