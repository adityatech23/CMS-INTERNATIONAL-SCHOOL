export function sanitizeExternalUrl(url: string | undefined | null): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  // Allow clean site-relative paths (e.g. /uploads/...), disallow protocol-relative //
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

export function sanitizeInternalPath(pathOrUrl: string | undefined | null, fallback = '/'): string {
  if (!pathOrUrl) return fallback;
  const trimmed = pathOrUrl.trim();
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }
  return fallback;
}

export function sanitizeEmbedMapUrl(url: string | undefined | null): string | null {
  const safe = sanitizeExternalUrl(url);
  if (!safe || safe.startsWith('/')) return null;
  try {
    const parsed = new URL(safe);
    if (parsed.protocol !== 'https:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}
